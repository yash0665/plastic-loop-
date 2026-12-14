-- ===========================================================================
-- PlasticLoop — Row Level Security
-- Only a signed-in member sees community data. Only admins moderate.
-- ===========================================================================

alter table public.profiles enable row level security;
alter table public.reports enable row level security;
alter table public.report_images enable row level security;
alter table public.recycling_centres enable row level security;
alter table public.centre_materials enable row level security;
alter table public.collection_assignments enable row level security;
alter table public.volunteers enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_registrations enable row level security;
alter table public.collections enable row level security;
alter table public.point_transactions enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Helper: is the caller an admin? Uses a security definer function to avoid
-- recursive policy checks on public.profiles.
create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = uid and p.role = 'admin' and p.suspended = false);
$$;

create or replace function public.is_centre_manager(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = uid and p.role = 'centre_manager' and p.suspended = false)
      or exists (select 1 from public.recycling_centres c where c.manager_id = uid);
$$;

-- Profiles -------------------------------------------------------------------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated using (true);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- A member may only restore their own missing profile row, never with a role,
-- points or suspension status of their choice.
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (
    id = auth.uid()
    and role = 'citizen'
    and points = 0
    and suspended = false
  );

-- Nobody can give themselves a new role or points through a normal update.
create or replace function public.guard_profile_columns()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    new.role := old.role;
    new.points := old.points;
    new.suspended := old.suspended;
    new.email := old.email;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_columns();

-- Reports --------------------------------------------------------------------
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports
  for select to authenticated using (true);

drop policy if exists reports_insert_own on public.reports;
create policy reports_insert_own on public.reports
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'submitted');

drop policy if exists reports_update on public.reports;
create policy reports_update on public.reports
  for update to authenticated
  using (
    public.is_admin()
    or (user_id = auth.uid() and status in ('submitted', 'under_review'))
  )
  with check (
    public.is_admin()
    or (user_id = auth.uid() and status in ('submitted', 'under_review'))
  );

drop policy if exists reports_delete on public.reports;
create policy reports_delete on public.reports
  for delete to authenticated
  using (public.is_admin() or (user_id = auth.uid() and status in ('submitted', 'under_review', 'rejected')));

drop policy if exists report_images_select on public.report_images;
create policy report_images_select on public.report_images
  for select to authenticated using (true);

drop policy if exists report_images_insert on public.report_images;
create policy report_images_insert on public.report_images
  for insert to authenticated
  with check (
    exists (select 1 from public.reports r where r.id = report_id and (r.user_id = auth.uid() or public.is_admin()))
  );

drop policy if exists report_images_delete on public.report_images;
create policy report_images_delete on public.report_images
  for delete to authenticated
  using (exists (select 1 from public.reports r where r.id = report_id and (r.user_id = auth.uid() or public.is_admin())));

-- Centres ---------------------------------------------------------------------
drop policy if exists centres_select on public.recycling_centres;
create policy centres_select on public.recycling_centres
  for select to authenticated using (true);

drop policy if exists centres_insert on public.recycling_centres;
create policy centres_insert on public.recycling_centres
  for insert to authenticated with check (public.is_admin());

drop policy if exists centres_update on public.recycling_centres;
create policy centres_update on public.recycling_centres
  for update to authenticated
  using (public.is_admin() or manager_id = auth.uid())
  with check (public.is_admin() or manager_id = auth.uid());

drop policy if exists centres_delete on public.recycling_centres;
create policy centres_delete on public.recycling_centres
  for delete to authenticated using (public.is_admin());

drop policy if exists materials_select on public.centre_materials;
create policy materials_select on public.centre_materials
  for select to authenticated using (true);

drop policy if exists materials_write on public.centre_materials;
create policy materials_write on public.centre_materials
  for all to authenticated
  using (public.is_admin() or exists (select 1 from public.recycling_centres c where c.id = centre_id and c.manager_id = auth.uid()))
  with check (public.is_admin() or exists (select 1 from public.recycling_centres c where c.id = centre_id and c.manager_id = auth.uid()));

-- A manager cannot verify their own centre.
create or replace function public.guard_centre_verified()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    new.verified := old.verified;
  end if;
  return new;
end;
$$;

drop trigger if exists centres_guard_verified on public.recycling_centres;
create trigger centres_guard_verified before update on public.recycling_centres
  for each row execute function public.guard_centre_verified();

-- Assignments -----------------------------------------------------------------
drop policy if exists assignments_select on public.collection_assignments;
create policy assignments_select on public.collection_assignments
  for select to authenticated using (
    public.is_admin()
    or exists (select 1 from public.recycling_centres c where c.id = centre_id and c.manager_id = auth.uid())
    or exists (select 1 from public.reports r where r.id = report_id and r.user_id = auth.uid())
  );

drop policy if exists assignments_admin on public.collection_assignments;
create policy assignments_admin on public.collection_assignments
  for insert to authenticated with check (public.is_admin());

drop policy if exists assignments_update on public.collection_assignments;
create policy assignments_update on public.collection_assignments
  for update to authenticated
  using (public.is_admin() or exists (select 1 from public.recycling_centres c where c.id = centre_id and c.manager_id = auth.uid()))
  with check (public.is_admin() or exists (select 1 from public.recycling_centres c where c.id = centre_id and c.manager_id = auth.uid()));

-- Volunteers -------------------------------------------------------------------
drop policy if exists volunteers_select on public.volunteers;
create policy volunteers_select on public.volunteers
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists volunteers_insert on public.volunteers;
create policy volunteers_insert on public.volunteers
  for insert to authenticated with check (user_id = auth.uid() and status = 'pending');

drop policy if exists volunteers_update on public.volunteers;
create policy volunteers_update on public.volunteers
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- Campaigns -------------------------------------------------------------------
drop policy if exists campaigns_select on public.campaigns;
create policy campaigns_select on public.campaigns
  for select to authenticated using (true);

drop policy if exists campaigns_write on public.campaigns;
create policy campaigns_write on public.campaigns
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists regs_select on public.campaign_registrations;
create policy regs_select on public.campaign_registrations
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists regs_insert on public.campaign_registrations;
create policy regs_insert on public.campaign_registrations
  for insert to authenticated with check (user_id = auth.uid() and status = 'registered');

drop policy if exists regs_delete on public.campaign_registrations;
create policy regs_delete on public.campaign_registrations
  for delete to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists regs_update on public.campaign_registrations;
create policy regs_update on public.campaign_registrations
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Collections ------------------------------------------------------------------
drop policy if exists collections_select on public.collections;
create policy collections_select on public.collections
  for select to authenticated using (true);

drop policy if exists collections_insert on public.collections;
create policy collections_insert on public.collections
  for insert to authenticated
  with check (
    public.is_admin()
    or (recorded_by = auth.uid() and (centre_id is null or exists (select 1 from public.recycling_centres c where c.id = centre_id and c.manager_id = auth.uid())))
  );

-- Points -----------------------------------------------------------------------
drop policy if exists points_select on public.point_transactions;
create policy points_select on public.point_transactions
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- No insert policy: points are written only by the security definer functions.

drop policy if exists achievements_select on public.achievements;
create policy achievements_select on public.achievements
  for select to authenticated using (true);

drop policy if exists user_achievements_select on public.user_achievements;
create policy user_achievements_select on public.user_achievements
  for select to authenticated using (true);

drop policy if exists user_achievements_insert on public.user_achievements;
create policy user_achievements_insert on public.user_achievements
  for insert to authenticated with check (user_id = auth.uid());

-- Notifications -----------------------------------------------------------------
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists notifications_insert on public.notifications;
create policy notifications_insert on public.notifications
  for insert to authenticated with check (public.is_admin() or user_id = auth.uid());

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Audit -------------------------------------------------------------------------
drop policy if exists audit_select on public.audit_logs;
create policy audit_select on public.audit_logs
  for select to authenticated using (public.is_admin());

drop policy if exists audit_insert on public.audit_logs;
create policy audit_insert on public.audit_logs
  for insert to authenticated with check (actor_id = auth.uid() or actor_id is null);

-- Storage buckets ----------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('reports', 'reports', true), ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists storage_read on storage.objects;
create policy storage_read on storage.objects
  for select to authenticated using (bucket_id in ('reports', 'avatars'));

drop policy if exists storage_write on storage.objects;
create policy storage_write on storage.objects
  for insert to authenticated with check (bucket_id in ('reports', 'avatars') and owner = auth.uid());

-- Make the first administrator ---------------------------------------------------
-- After you create your own account, run this once in the SQL editor:
--   update public.profiles set role = 'admin' where email = 'you@example.com';
