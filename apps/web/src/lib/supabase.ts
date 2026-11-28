import { createClient } from '@supabase/supabase-js'
import { setAuthTokenGetter } from './api'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase = url && key ? createClient(url, key) : null

if (supabase) {
  setAuthTokenGetter(async () => (await supabase.auth.getSession()).data.session?.access_token ?? null)
}
