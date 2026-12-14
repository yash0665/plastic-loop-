-- ===========================================================================
-- PlasticLoop — schema
-- Run this first in the Supabase SQL editor, or with `supabase db push`.
-- ===========================================================================

create extension if not exists "pgcrypto";

-- Enums ---------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('citizen', 'volunteer', 'centre_manager', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_status as enum
    ('submitted', 'under_review', 'approved', 'assigned', 'in_progress', 'collected', 'resolved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.urgency_level as enum ('low', 'medium', 'high');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.assignment_status as enum ('pending', 'accepted', 'in_progress', 'completed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.volunteer_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.campaign_status as enum ('upcoming', 'completed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.registration_status as enum ('registered', 'attended', 'no_show');
exception when duplicate_object then null; end $$;

-- Profiles ------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text,
  city text,
  avatar_url text,
  role public.user_role not null default 'citizen',
  points integer not null default 0 check (points >= 0),
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Keep the profile row in sync with auth.users on sign-up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(coalesce(new.email, 'member'), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Reports -------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  user_id uuid not null references public.profiles (id) on delete cascade,
  category text not null check (category in (
    'PET bottles', 'HDPE containers', 'LDPE packaging', 'Plastic wrappers',
    'PP packaging', 'Mixed plastic', 'Other / unidentified')),
  quantity_kg numeric(10, 2) not null check (quantity_kg > 0 and quantity_kg <= 5000),
  address text not null check (char_length(address) between 5 and 300),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  description text check (char_length(description) <= 800),
  urgency public.urgency_level not null default 'medium',
  status public.report_status not null default 'submitted',
  centre_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reports_user_idx on public.reports (user_id, created_at desc);
create index if not exists reports_status_idx on public.reports (status, created_at desc);
create index if not exists reports_centre_idx on public.reports (centre_id);

create table if not exists public.report_images (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  url text not null,
  created_at timestamptz not null default now()
);
create index if not exists report_images_report_idx on public.report_images (report_id);

-- Recycling centres ---------------------------------------------------------
create table if not exists public.recycling_centres (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  address text not null,
  city text not null default '',
  pincode text not null default '',
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  phone text,
  email text,
  opening_hours text,
  capacity_kg numeric(10, 2) check (capacity_kg is null or capacity_kg >= 0),
  verified boolean not null default false,
  available boolean not null default true,
  manager_id uuid references public.profiles (id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists centres_verified_idx on public.recycling_centres (verified);
create index if not exists centres_manager_idx on public.recycling_centres (manager_id);

alter table public.reports
  drop constraint if exists reports_centre_fk;
alter table public.reports
  add constraint reports_centre_fk foreign key (centre_id) references public.recycling_centres (id) on delete set null;

create table if not exists public.centre_materials (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.recycling_centres (id) on delete cascade,
  material text not null,
  unique (centre_id, material)
);

create table if not exists public.collection_assignments (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  centre_id uuid not null references public.recycling_centres (id) on delete cascade,
  status public.assignment_status not null default 'pending',
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists assignments_centre_idx on public.collection_assignments (centre_id, status);

-- Volunteers ----------------------------------------------------------------
create table if not exists public.volunteers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  activities text[] not null default '{}',
  area text not null default '',
  availability text not null default 'Flexible',
  status public.volunteer_status not null default 'pending',
  created_at timestamptz not null default now()
);

-- Campaigns -----------------------------------------------------------------
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 4 and 140),
  description text not null default '',
  starts_at timestamptz not null,
  meeting_point text not null default '',
  latitude double precision,
  longitude double precision,
  max_participants integer not null default 30 check (max_participants > 0),
  points integer not null default 25 check (points between 0 and 100),
  status public.campaign_status not null default 'upcoming',
  collected_kg numeric(10, 2) not null default 0 check (collected_kg >= 0),
  before_image text,
  after_image text,
  created_at timestamptz not null default now()
);

create table if not exists public.campaign_registrations (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.registration_status not null default 'registered',
  created_at timestamptz not null default now(),
  unique (campaign_id, user_id)
);

-- Collections ---------------------------------------------------------------
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports (id) on delete set null,
  centre_id uuid references public.recycling_centres (id) on delete set null,
  campaign_id uuid references public.campaigns (id) on delete set null,
  quantity_kg numeric(10, 2) not null check (quantity_kg > 0),
  category text,
  recorded_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists collections_created_idx on public.collections (created_at desc);
create index if not exists collections_centre_idx on public.collections (centre_id);

-- Points and achievements ----------------------------------------------------
create table if not exists public.point_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount integer not null check (amount between -1000 and 1000),
  reason text not null,
  ref_id text,
  created_at timestamptz not null default now(),
  unique (user_id, reason, ref_id)
);
create index if not exists points_user_idx on public.point_transactions (user_id, created_at desc);

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  title text not null,
  description text not null,
  icon text not null default 'award',
  points_required integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  earned_at timestamptz not null default now(),
  unique (user_id, achievement_id)
);

-- Notifications --------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text not null default '',
  tone text not null default 'mint',
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, read, created_at desc);

-- Audit trail ----------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_name text not null default 'system',
  action text not null,
  entity text not null,
  entity_id text,
  details text,
  created_at timestamptz not null default now()
);
create index if not exists audit_created_idx on public.audit_logs (created_at desc);

-- Seed the badge catalogue (reference data, not sample activity) --------------
insert into public.achievements (key, title, description, icon, points_required) values
  ('first_report', 'First Step', 'Submit your first plastic waste report.', 'sprout', 0),
  ('reporter_10', 'Loop Reporter', 'Get 10 reports approved.', 'file', 0),
  ('points_100', 'Green Starter', 'Earn 100 green points.', 'leaf', 100),
  ('points_500', 'Loop Builder', 'Earn 500 green points.', 'layers', 500),
  ('points_1000', 'Community Champion', 'Earn 1,000 green points.', 'award', 1000),
  ('volunteer', 'Helping Hand', 'Join the volunteer network.', 'hand', 0),
  ('campaign', 'Clean-up Crew', 'Attend a community clean-up campaign.', 'users', 0),
  ('collector_50', 'Half a Quintal', 'Help collect 50 kg of plastic.', 'recycle', 0)
on conflict (key) do nothing;

-- Unique report code ---------------------------------------------------------
create or replace function public.set_report_code()
returns trigger
language plpgsql
as $$
begin
  if new.code is null or new.code = '' then
    new.code := 'PL-' || to_char(now(), 'YYYYMM') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists reports_set_code on public.reports;
create trigger reports_set_code before insert on public.reports
  for each row execute function public.set_report_code();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists assignments_touch on public.collection_assignments;
create trigger assignments_touch before update on public.collection_assignments
  for each row execute function public.touch_updated_at();

-- Award points: one row per (user, reason, ref) thanks to the unique index ----
create or replace function public.award_points(p_user uuid, p_amount integer, p_reason text, p_ref text default null)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if p_amount = 0 or p_amount > 1000 then
    raise exception 'Invalid point amount';
  end if;
  insert into public.point_transactions (user_id, amount, reason, ref_id)
  values (p_user, p_amount, p_reason, p_ref)
  on conflict (user_id, reason, ref_id) do nothing;

  if found then
    update public.profiles set points = points + p_amount where id = p_user;
  end if;
end;
$$;

-- Delete own account data (auth user is removed by an admin or by the dashboard)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from public.profiles where id = auth.uid();
end;
$$;

-- Notify on report status change --------------------------------------------
create or replace function public.notify_report_status()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    insert into public.notifications (user_id, title, body, tone, link)
    values (
      new.user_id,
      'Report ' || new.code || ': ' || replace(new.status::text, '_', ' '),
      'The status of your plastic report changed.',
      case new.status::text
        when 'approved' then 'mint'
        when 'rejected' then 'coral'
        when 'collected' then 'sage'
        when 'resolved' then 'sage'
        else 'ocean'
      end,
      '/app/reports'
    );
  end if;
  return new;
end;
$$;

drop trigger if exists reports_notify on public.reports;
create trigger reports_notify after update on public.reports
  for each row execute function public.notify_report_status();

-- Award 10 points when a report is approved for the first time --------------
create or replace function public.award_report_points()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    perform public.award_points(new.user_id, 10, 'report_approved', new.id::text);
  end if;
  return new;
end;
$$;

drop trigger if exists reports_award_points on public.reports;
create trigger reports_award_points after update on public.reports
  for each row execute function public.award_report_points();
