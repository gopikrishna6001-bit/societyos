import { useState } from 'react'
import { useRouter } from 'expo-router'
import { supabase } from '../lib/auth'

import { useT } from '../lib/i18n'
import { SignInForm } from '../components/sign-in-form'
import { DemoEntry } from '../components/demo-entry'

export default function SignInScreen() {
  const isLoaded = !!supabase
  const router = useRouter()
  const { t } = useT()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit() {
    if (!isLoaded || pending) return
    setPending(true)
    setError(null)
    const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password })
    setPending(false)
    if (error) setError(error.message || t('signIn.failed'))
    else router.replace('/')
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
      <DemoEntry />
    </SignInForm>
  )
}
