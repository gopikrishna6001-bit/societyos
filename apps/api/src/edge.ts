// Supabase Edge Function entry (Deno). Supabase routes /functions/v1/sabha-api/*
// here with the function name as the first path segment.
import { app } from './index'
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
  UPLOADS: {
    put: () => Promise.reject(new Error('uploads are not configured on this host')),
    get: () => Promise.resolve(null),
  },
}

Deno.serve((req) => {
  const url = new URL(req.url)
  url.pathname = url.pathname.replace(/^\/sabha-api/, '') || '/'
  return app.fetch(new Request(url, req), env)
})
