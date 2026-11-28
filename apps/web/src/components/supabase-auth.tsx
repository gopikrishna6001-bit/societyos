import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQuery } from '@tanstack/react-query'
import { getMe } from '@/lib/api'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export const SUPABASE_ENABLED = !!supabase

function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [recovery, setRecovery] = useState(false)
  useEffect(() => {
    supabase!.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase!.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(next)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  return { session, recovery, endRecovery: () => setRecovery(false) }
}

function Centered({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <img src="/brand/sabha-mark-navy.png" alt="" width={36} height={36} className="mb-2 size-9 rounded-md" />
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">{children}</CardContent>
      </Card>
    </div>
  )
}

function SignInForm() {
  const [register, setRegister] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    const { data, error } = register
      ? await supabase!.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/admin` } })
      : await supabase!.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setMessage(error.message)
    else if (register && !data.session) setMessage('Check your email to confirm your account, then sign in.')
  }

  async function forgot() {
    if (!email) return setMessage('Enter your email first.')
    const { error } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/admin` })
    setMessage(error ? error.message : 'Check your email for a link to set a new password.')
  }

  return (
    <Centered title={register ? 'Create your SABHA account' : 'Sign in to SABHA'}>
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete={register ? 'new-password' : 'current-password'}
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {message && <p className="text-muted-foreground text-sm">{message}</p>}
        <Button type="submit" className="w-full" disabled={busy}>
          {register ? 'Create account' : 'Sign in'}
        </Button>
      </form>
      <CardDescription>
        {register
          ? 'New accounts wait for the society admin to approve them and assign a flat and role.'
          : 'Use the email your society admin knows you by.'}
      </CardDescription>
      <button type="button" className="text-sm font-medium underline" onClick={() => setRegister(!register)}>
        {register ? 'Already have an account? Sign in' : 'New here? Create an account'}
      </button>
      {!register && (
        <button type="button" className="text-muted-foreground block text-sm underline" onClick={forgot}>
          Forgot password?
        </button>
      )}
    </Centered>
  )
}

function NewPasswordForm({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const { error } = await supabase!.auth.updateUser({ password })
    if (error) setMessage(error.message)
    else onDone()
  }
  return (
    <Centered title="Set a new password">
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="new-password">New password</Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {message && <p className="text-muted-foreground text-sm">{message}</p>}
        <Button type="submit" className="w-full">
          Save password
        </Button>
      </form>
    </Centered>
  )
}

const signOut = () => supabase!.auth.signOut({ scope: 'local' })

export function SignOutButton() {
  return (
    <Button variant="outline" size="sm" onClick={signOut}>
      Sign out
    </Button>
  )
}

export function SignOutMenuItem() {
  return (
    <button type="button" className="hover:bg-accent w-full rounded-md px-3 py-2 text-left text-sm" onClick={signOut}>
      Sign out
    </button>
  )
}

// Only approved admins reach the console; other approved roles go to the app.
export function SupabaseGate({ children }: { children: React.ReactNode }) {
  const { session, recovery, endRecovery } = useSession()
  const me = useQuery({ queryKey: ['me', session?.user.id], queryFn: getMe, enabled: !!session, retry: false })
  const toApp = me.data?.status === 'APPROVED' && me.data.role !== 'ADMIN'
  useEffect(() => {
    if (toApp) window.location.replace('/app/')
  }, [toApp])

  if (session === undefined) return null
  if (!session) return <SignInForm />
  if (recovery) return <NewPasswordForm onDone={endRecovery} />
  if (me.isLoading) return <Centered title="Loading your account…">{null}</Centered>
  const user = me.data
  if (toApp) return null
  if (!user || user.status !== 'APPROVED' || user.role !== 'ADMIN') {
    return (
      <Centered title={session.user.email ?? 'Signed in'}>
        <p className="text-sm">
          {!user
            ? 'We could not load your account. Confirm your email, then try again.'
            : 'Your account is waiting for the society admin to approve it.'}
        </p>
        <SignOutButton />
      </Centered>
    )
  }
  return children
}
