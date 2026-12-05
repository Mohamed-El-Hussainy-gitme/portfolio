-- 021_admin_users.sql
-- Adds an explicit allowlist of accounts that may edit site content.
--
-- Why this exists
-- ---------------
-- Every "admin" policy in 001_initial_schema.sql is written as
--   using (auth.role() = 'authenticated')
-- which grants full write access on projects, blog_posts, services, skills,
-- reviews, contact_messages and the `media` storage bucket to ANY account that
-- can sign in. While Supabase sign-ups are enabled, that means anyone with an
-- email address can register and then edit or delete the portfolio content.
--
-- This file only creates the allowlist table and the public.is_admin() helper.
-- It changes no policy, so it is safe to run on its own. The policies are
-- switched over in 022_admin_lockdown_policies.sql, which refuses to run while
-- the allowlist is empty (so you cannot lock yourself out by accident).
--
-- Note on public.profiles
-- -----------------------
-- This migration intentionally does NOT auto-promote rows from public.profiles
-- because 0000_profiles_schema.sql allowed any user to update their own row
-- (including `role`). Add trusted admin user_ids explicitly below.
--
-- Run order
-- ---------
--   1. Run this file.
--   2. Find your own account id:
--        select id, email, created_at from auth.users order by created_at;
--   3. Add yourself:
--        insert into public.admin_users (user_id, note)
--        values ('<your-user-id>', 'owner')
--        on conflict (user_id) do nothing;
--   4. Run 022_admin_lockdown_policies.sql.
--   5. In the Supabase dashboard, Authentication -> Sign In / Providers, turn
--      "Allow new users to sign up" off.
--
-- Re-runnable: yes.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);

comment on table public.admin_users is
  'Accounts allowed to edit site content. Managed from the SQL editor only; the API has no write policy on this table.';

alter table public.admin_users enable row level security;

-- True only for an allowlisted account. security definer so the policy check can
-- read the table even though the caller has no direct read policy on it.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Allowlisted accounts can read the list; nobody can write it through the API.
drop policy if exists "admins read admin_users" on public.admin_users;
create policy "admins read admin_users"
  on public.admin_users for select
  using (public.is_admin());
