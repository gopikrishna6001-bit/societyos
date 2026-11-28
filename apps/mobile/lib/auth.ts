import { useCallback, useEffect, useState } from 'react'
import { Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient, type Session } from '@supabase/supabase-js'

const url = process.env.EXPO_PUBLIC_SUPABASE_URL
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY

export const supabase = url && key
  ? createClient(url, key, {
      auth: { storage: Platform.OS === 'web' ? undefined : AsyncStorage, detectSessionInUrl: false },
    })
  : null

export const AUTH_ENABLED = !!supabase

// Same shape as Clerk's useAuth, so screens don't care which provider signs in.
export function useAuth() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])
  const getToken = useCallback(async () => (await supabase!.auth.getSession()).data.session?.access_token ?? null, [])
  return { isLoaded: session !== undefined, isSignedIn: !!session, userId: session?.user.id ?? null, getToken }
}

export const signOut = () => supabase!.auth.signOut({ scope: 'local' })

// Web keeps the Supabase session in localStorage; reloads should resume live mode.
export function hasStoredSession() {
  try {
    const store = (globalThis as { localStorage?: Storage }).localStorage
    return !!store && Object.keys(store).some((k) => /^sb-.*-auth-token$/.test(k))
  } catch {
    return false
  }
}
