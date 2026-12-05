# Hussainy Unified Portfolio

Merged Next.js portfolio + admin dashboard. Single Supabase database (bilingual schema).

## Stack

- Next.js 15 (App Router)
- Supabase (PostgreSQL + Auth + Storage)
- TanStack Query
- Tailwind (dashboard theme: obsidian / cobalt)

## Setup

```bash
cd hussainy-unified
npm install
cp .env.example .env.local
# Fill NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
```

## Database

Run migrations in order in Supabase SQL Editor:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_seed_data.sql` (optional baseline)
3. `supabase/migrations/003_real_seed_data.sql` (canonical data from Hussainy-next)

Regenerate seed from TypeScript data:

```bash
npx tsx src/data/generate_seed.ts
```

## Admin access

The dashboard lives at `/admin` and writes through Supabase. Two things gate it:

1. **Row level security.** Only accounts listed in `public.admin_users` can write
   content or upload media. Run `supabase/migrations/021_admin_users.sql`, insert
   your `user_id` into `public.admin_users`, run `022_admin_lockdown_policies.sql`,
   then turn off sign-ups in Authentication → Sign In / Providers. See
   `supabase/MIGRATIONS.md`.
2. **The Cloudflare Pages Function** (`functions/_middleware.ts`) redirects
   `/admin/*` to the login page unless the session cookie is a live Supabase
   session. Set these runtime variables on the Pages project to enable that check:
   `SUPABASE_URL`, `SUPABASE_ANON_KEY` (both are public values, the same ones the
   browser uses), and optionally `ADMIN_USER_IDS` (comma-separated user ids) to
   limit the dashboard to specific accounts. Without them the middleware falls
   back to checking that a session cookie exists.

## Dev

```bash
npm run dev
```

- Public site: `/` (en), `/ar` (ar)
- Admin: `/admin` (requires Supabase Auth user)

## Source projects

| Folder | Role |
|--------|------|
| `elhussainy-next-extracted` | Content source of truth |
| Root `dashboard for hussainy` | UI theme + admin patterns |
| `hussainy-unified` | **Final merged app** |
