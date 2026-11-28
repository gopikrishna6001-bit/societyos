// Supabase Edge Function entry (Deno). Supabase routes /functions/v1/sabha-api/*
// here with the function name as the first path segment.
import { sql } from 'drizzle-orm'
import { createDb } from '@sabha/db'
import { app, runMonthlyBilling } from './index'
import type { Bindings } from './types'

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Response | Promise<Response>): void }

const dbUrl = new URL(Deno.env.get('SUPABASE_DB_URL')!)
dbUrl.searchParams.set('options', '-c search_path=sabha')

const env: Bindings = {
  DATABASE_URL: dbUrl.toString(),
  SUPABASE_URL: Deno.env.get('SUPABASE_URL'),
  SUPABASE_ANON_KEY: Deno.env.get('SUPABASE_ANON_KEY'),
  WEB_ORIGINS:
    Deno.env.get('WEB_ORIGINS') ??
    'https://cursor-sabha-product-deliver.societyos.pages.dev,https://societyos.pages.dev,http://localhost:3000,http://localhost:8081',
  PUSH_ENABLED: 'false',
  SOCIETY_TIME_ZONE: 'Asia/Kolkata',
  UPLOADS: storageBucket('sabha-uploads'),
}

// Private Supabase Storage bucket, reached with the function's service role key.
function storageBucket(bucket: string): Bindings['UPLOADS'] {
  const base = `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/${bucket}`
  const auth = { authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` }
  return {
    async put(key, body, options) {
      const res = await fetch(`${base}/${key}`, {
        method: 'POST',
        headers: { ...auth, 'content-type': options.httpMetadata.contentType },
        body,
      })
      if (!res.ok) throw new Error(`storage upload failed: ${res.status}`)
    },
    async get(key) {
      const res = await fetch(`${base}/${key}`, { headers: auth })
      if (!res.ok || !res.body) return null
      return {
        body: res.body,
        httpEtag: res.headers.get('etag') ?? '',
        writeHttpMetadata(headers) {
          headers.set('content-type', res.headers.get('content-type') ?? 'application/octet-stream')
        },
      }
    },
  }
}

// Stands in for the Workers monthly cron: Supabase pg_cron posts here on the 1st
// with the token it reads from Vault (see docs/HOSTED-LIVE.md).
async function monthlyBilling(req: Request) {
  const { rows } = await createDb(env.DATABASE_URL)
    .execute(sql`select decrypted_secret as token from vault.decrypted_secrets where name = 'sabha_cron_token'`)
  const token = (rows[0] as { token?: string } | undefined)?.token
  if (!token || req.headers.get('x-cron-token') !== token) return new Response('forbidden', { status: 403 })
  await runMonthlyBilling(env, Date.now())
  return new Response('ok')
}

Deno.serve((req) => {
  const url = new URL(req.url)
  url.pathname = url.pathname.replace(/^\/sabha-api/, '') || '/'
  if (url.pathname === '/cron/monthly-billing' && req.method === 'POST') return monthlyBilling(req)
  return app.fetch(new Request(url, req), env)
})
