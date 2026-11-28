import { useState } from 'react'
import { useRouter } from 'expo-router'
import { supabase } from '../lib/auth'

import { useT } from '../lib/i18n'
import { SignInForm } from '../components/sign-in-form'
import { DemoEntry } from '../components/demo-entry'
import { Button } from '../components/ui/button'
import { Text } from '../components/ui/text'

export default function SignInScreen() {
  const isLoaded = !!supabase
  const router = useRouter()
  const { t } = useT()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  async function onSubmit() {
    if (!isLoaded || pending) return
    setPending(true)
    setError(null)
    const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password })
    setPending(false)
    if (error) setError(error.message || t('signIn.failed'))
    else router.replace('/')
  }

  async function onRegister() {
    if (!isLoaded || pending) return
    setPending(true)
    setError(null)
    setNotice(null)
    const redirect = (globalThis as { location?: Location }).location
    const { data, error } = await supabase!.auth.signUp({
      email: email.trim(),
      password,
      options: redirect ? { emailRedirectTo: `${redirect.origin}/app` } : undefined,
    })
    setPending(false)
    if (error) setError(error.message)
    else if (data.session) router.replace('/')
    else setNotice('Check your email to confirm your account, then sign in. Your society admin approves new accounts.')
  }

  return (
    <SignInForm
      email={email}
      password={password}
      onEmailChange={setEmail}
      onPasswordChange={setPassword}
      onSubmit={onSubmit}
      disabled={!isLoaded || pending || !email.trim() || !password}
      pending={pending}
      error={error}
    >
      <Button variant="ghost" onPress={onRegister} disabled={!isLoaded || pending || !email.trim() || password.length < 8}>
        <Text>Create a new account with this email</Text>
      </Button>
      {notice && <Text className="text-sm leading-6 text-muted-foreground">{notice}</Text>}
      <DemoEntry />
    </SignInForm>
  )
}
