# Hosted Live

## Current setup: Supabase Auth + Supabase Edge API

The Pages build reads `apps/web/.env.production`, which points the web app at the
`sabha-api` Supabase Edge Function and Supabase Auth (public values only). Sign-in
and registration use Supabase email/password. A confirmed email that matches a
`sabha.users` row signs in as that user; any other new account lands as PENDING
until an admin approves it under Residents.

Redeploy the API after changing `apps/api` or `packages/db`:

```sh
pnpm --filter @sabha/shared build && pnpm --filter @sabha/db build
cd apps/api && node build-edge.mjs   # writes dist/edge/index.js
supabase functions deploy sabha-api --no-verify-jwt   # or the Supabase MCP deploy tool
```

The function connects with `SUPABASE_DB_URL` and `search_path=sabha`; the `postgres`
role is a member of `sabha_app` so it can write those tables. Uploads go to the
private Supabase Storage bucket `sabha-uploads`.

Monthly billing (the Workers `0 0 1 * *` cron) runs from Supabase `pg_cron`, which
posts to `/cron/monthly-billing` with a token kept in Vault. It generates bills only
once bill settings are saved under Billing. Set up once with:

```sql
create extension if not exists pg_cron;
select vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'sabha_cron_token');
select cron.schedule('sabha-monthly-billing', '0 0 1 * *', $$select net.http_post(
  url := 'https://<project-ref>.supabase.co/functions/v1/sabha-api/cron/monthly-billing',
  headers := jsonb_build_object('x-cron-token', (select decrypted_secret from vault.decrypted_secrets where name = 'sabha_cron_token')),
  timeout_milliseconds := 60000)$$);
```

## Alternative: Clerk + Cloudflare Worker

Goal: `https://cursor-sabha-product-deliver.societyos.pages.dev` signs in with Clerk and talks to a live `sabha-api` Worker backed by Postgres.

## Already done in this repo / account

- Supabase schema **`sabha`** on the existing project (MNR Community: Heights + Majesty, 40 flats)
- R2 bucket **`sabha-uploads`**
- Worker config `apps/api/wrangler.jsonc` (R2 + CORS origins for the Pages host)
- GitHub workflow **Deploy sabha-api** (`.github/workflows/deploy-api.yml`)

## What you add (secure form / dashboards — do not paste into chat)

To reach **Clerk** and **Cloudflare Workers**, the app needs values in the secure form:

1. `CLERK_SECRET_KEY`
2. `CLERK_PUBLISHABLE_KEY`
3. `CLERK_WEBHOOK_SECRET`
4. `CLOUDFLARE_API_TOKEN` (Workers Scripts Edit + Account read)
5. `CLOUDFLARE_ACCOUNT_ID`

Also set these **GitHub Actions secrets** on `gopikrishna6001-bit/societyos` (Settings → Secrets):

| Secret | Purpose |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Deploy Worker |
| `CLOUDFLARE_ACCOUNT_ID` | Deploy Worker |
| `DATABASE_URL` | Worker runtime Postgres (see format below) |
| `CLERK_SECRET_KEY` | Worker auth |
| `CLERK_PUBLISHABLE_KEY` | Worker + optional webhook setup |
| `CLERK_WEBHOOK_SECRET` | `/webhooks/clerk` |

### DATABASE_URL format (Supabase pooler + sabha search_path)

```
postgresql://sabha_app.wzchqxwwezklxsxmjvyt:PASSWORD@aws-1-ap-southeast-1.pooler.supabase.com:6543/postgres?sslmode=require&options=-csearch_path%3Dsabha
```

Password for role `sabha_app` was provisioned during setup. Reset it in the Supabase SQL editor if needed (`ALTER ROLE sabha_app …`), then update the GitHub secret.

## Cloudflare Pages build variables

On the **societyos** Pages project → Settings → Environment variables (Production **and** Preview):

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | `https://sabha-api.<your-subdomain>.workers.dev` (after first deploy) |
| `VITE_CLERK_PUBLISHABLE_KEY` | same publishable key as Clerk |

Then **Retry deployment** so the SPA rebuilds with Live mode (no `/admin` → `/demo` redirect).

## Clerk application checklist

1. Create a Clerk application (email/password is enough).
2. Add allowed origins / redirect URLs for the Pages host.
3. Create a webhook to `https://sabha-api…/webhooks/clerk` for `user.created` / `user.updated` (maps `clerk_id` → `sabha.users`).
4. After first sign-in, an admin must approve the user **or** set your user row’s `clerk_id` to your Clerk user id and `role=ADMIN` / `status=APPROVED` (MNR admin row already exists for `gopikrishna6001@gmail.com`).

## Deploy API

```sh
# After GitHub secrets exist:
gh workflow run deploy-api.yml
# or merge to main (paths under apps/api|packages/db|packages/shared)
```

Smoke:

```sh
curl -s https://sabha-api.<subdomain>.workers.dev/health
```

## Local vs hosted

| Surface | Auth | Data |
| --- | --- | --- |
| Local `pnpm dev` | `VITE_DEV_USER_ID` (no Clerk) | Local Postgres / MNR seed |
| Pages without vars | none → **/demo** | In-browser demo |
| Pages + vars above | **Clerk** | Supabase `sabha` schema via Worker |
