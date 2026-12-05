-- 022_admin_lockdown_policies.sql
-- Switches every admin policy from "any signed-in user" to "allowlisted user".
--
-- Run 021_admin_users.sql first and add your own account to public.admin_users.
-- This file refuses to run while the allowlist is empty, so you cannot lock
-- yourself out by accident.
--
-- Re-runnable: yes.

do $$
begin
  if not exists (select 1 from public.admin_users) then
    raise exception
      'public.admin_users is empty. Add your account first: insert into public.admin_users (user_id) values (''<your-auth-user-id>'') on conflict do nothing;';
  end if;
end $$;

-- ── Content tables: full access for allowlisted accounts only ───────────────

drop policy if exists "admin_all_site_settings" on public.site_settings;
create policy "admin_all_site_settings"
  on public.site_settings for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin_all_projects" on public.projects;
create policy "admin_all_projects"
  on public.projects for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin_all_blog_posts" on public.blog_posts;
create policy "admin_all_blog_posts"
  on public.blog_posts for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin_all_services" on public.services;
create policy "admin_all_services"
  on public.services for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin_all_skills" on public.skills;
create policy "admin_all_skills"
  on public.skills for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "admin_all_reviews" on public.reviews;
create policy "admin_all_reviews"
  on public.reviews for all
  using (public.is_admin())
  with check (public.is_admin());

-- Contact messages keep their public INSERT (the contact form needs it) but only
-- allowlisted accounts can read, update or delete what visitors send.
drop policy if exists "admin_all_contact_messages" on public.contact_messages;
create policy "admin_all_contact_messages"
  on public.contact_messages for all
  using (public.is_admin())
  with check (public.is_admin());

-- Legacy profiles table (if present): prevent self-role escalation and recursive policies.
do $$
begin
  if to_regclass('public.profiles') is not null then
    execute 'drop policy if exists "public update own profile" on public.profiles';
    execute 'drop policy if exists "admins read profiles" on public.profiles';
    execute 'drop policy if exists "admins manage profiles" on public.profiles';
    execute 'create policy "admins manage profiles" on public.profiles for all using (public.is_admin()) with check (public.is_admin())';
  end if;
end $$;

-- ── Storage: media bucket uploads for allowlisted accounts only ─────────────

drop policy if exists "admin_upload_media" on storage.objects;
create policy "admin_upload_media"
  on storage.objects for insert
  with check (bucket_id = 'media' and public.is_admin());

drop policy if exists "admin_manage_media" on storage.objects;
create policy "admin_manage_media"
  on storage.objects for all
  using (bucket_id = 'media' and public.is_admin())
  with check (bucket_id = 'media' and public.is_admin());

-- public_read_media is intentionally left as is: the site serves these files
-- publicly and the bucket is public.

-- ── Verify ─────────────────────────────────────────────────────────────────
-- Every policy on these tables that mentions "authenticated" should now be gone.
select schemaname, tablename, policyname, cmd, qual
from pg_policies
where (schemaname = 'public' and tablename in (
        'site_settings', 'projects', 'blog_posts', 'services',
        'skills', 'reviews', 'contact_messages', 'admin_users', 'profiles'))
   or (schemaname = 'storage' and tablename = 'objects')
order by schemaname, tablename, policyname;
