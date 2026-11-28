import { createMiddleware } from 'hono/factory'
import type { Context } from 'hono'
import { verifyToken } from '@clerk/backend'
import { eq } from 'drizzle-orm'
import { createDb, users } from '@sabha/db'
import type { UserRole } from '@sabha/shared'
import type { AppEnv } from './types'

// Workers can't share sockets across requests, so they get a per-request
// client; the Supabase Edge (Deno) isolate reuses one pool.
let sharedDb: ReturnType<typeof createDb> | undefined
export const withDb = createMiddleware<AppEnv>(async (c, next) => {
  c.set('db', 'Deno' in globalThis ? (sharedDb ??= createDb(c.env.DATABASE_URL)) : createDb(c.env.DATABASE_URL))
  await next()
})

// Loads the acting user (id + role + status) into the context by either their
// clerk_id or their users.id, so downstream guards can authorize by role.
async function loadActingUser(c: Context<AppEnv>, by: 'clerkId' | 'id', value: string) {
  const column = by === 'clerkId' ? users.clerkId : users.id
  const [u] = await c
    .get('db')
    .select({ id: users.id, role: users.role, status: users.status })
    .from(users)
    .where(eq(column, value))
    .limit(1)
  if (u) {
    c.set('userId', u.id)
    c.set('userRole', u.role)
    c.set('userStatus', u.status)
  }
}

type SupabaseUser = { id: string; email?: string; email_confirmed_at?: string | null; user_metadata?: { name?: string } }

// Supabase Auth identities are stored in users.clerk_id. A confirmed email
// claims a pre-seeded row with the same email; anyone else lands as PENDING.
async function loadSupabaseUser(c: Context<AppEnv>, token: string) {
  const res = await fetch(`${c.env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: c.env.SUPABASE_ANON_KEY ?? '', authorization: `Bearer ${token}` },
  })
  if (!res.ok) return
  const u = (await res.json()) as SupabaseUser
  await loadActingUser(c, 'clerkId', u.id)
  if (c.get('userId') || !u.email || !u.email_confirmed_at) return
  const email = u.email.toLowerCase()
  const db = c.get('db')
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1)
  if (existing) await db.update(users).set({ clerkId: u.id, updatedAt: new Date() }).where(eq(users.id, existing.id))
  else await db.insert(users).values({ clerkId: u.id, email, name: u.user_metadata?.name || email })
  await loadActingUser(c, 'clerkId', u.id)
}

// Resolves the acting user. Prefers a verified Supabase or Clerk session
// (Bearer token); falls back to the `x-user-id` dev header when neither is
// configured. Must run AFTER withDb (uses the request db to map identity -> users row).
export const withAuth = createMiddleware<AppEnv>(async (c, next) => {
  const secret = c.env.CLERK_SECRET_KEY
  const authz = c.req.header('authorization')
  if (c.env.SUPABASE_URL) {
    if (authz?.startsWith('Bearer ')) await loadSupabaseUser(c, authz.slice('Bearer '.length))
  } else if (secret && authz?.startsWith('Bearer ')) {
    try {
      const claims = await verifyToken(authz.slice('Bearer '.length), { secretKey: secret })
      await loadActingUser(c, 'clerkId', claims.sub)
    } catch {
      // invalid/expired token -> remain unauthenticated; guards enforce as needed.
    }
  } else if (!secret) {
    const devUser = c.req.header('x-user-id')
    if (devUser) await loadActingUser(c, 'id', devUser)
  }
  await next()
})

export function actingUserId(c: Context<AppEnv>): string | undefined {
  return c.get('userId')
}

// Rejects unauthenticated requests. Use for endpoints any signed-in user may hit.
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.get('userId')) return c.json({ error: 'authentication required' }, 401)
  if (c.get('userStatus') !== 'APPROVED') return c.json({ error: 'awaiting approval' }, 403)
  await next()
})

// Rejects requests whose acting user is not one of `roles`.
// 401 when unauthenticated, 403 when authenticated but under-privileged.
export function requireRole(...roles: UserRole[]) {
  return createMiddleware<AppEnv>(async (c, next) => {
    if (!c.get('userId')) return c.json({ error: 'authentication required' }, 401)
    if (c.get('userStatus') !== 'APPROVED') return c.json({ error: 'awaiting approval' }, 403)
    const role = c.get('userRole')
    if (!role || !roles.includes(role)) return c.json({ error: 'forbidden' }, 403)
    await next()
  })
}
