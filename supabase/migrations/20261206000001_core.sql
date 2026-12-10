-- BroomUp core schema: profiles, authorities, crews, routing rules, reports, report events.
-- Geo: plain lat/lng + geohash (no PostGIS dependency, so it also runs on vanilla Postgres for CI).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.report_status as enum ('reported', 'verified', 'assigned', 'cleared', 'rejected');
create type public.report_source as enum ('app', 'whatsapp');
create type public.pollution_category as enum ('oil_sheen', 'tar_balls', 'plastic_bottles', 'general_litter', 'dumped_waste', 'fishing_gear', 'other', 'none');
create type public.region as enum ('dubai', 'abu_dhabi_city', 'al_dhafra', 'northern_emirates', 'other');
create type public.user_role as enum ('citizen', 'crew', 'authority', 'admin');

-- ---------------------------------------------------------------------------
-- Geo helpers (mirror packages/shared/src/geo.ts)
-- ---------------------------------------------------------------------------
create or replace function public.geohash_encode(lat double precision, lng double precision, prec int default 7)
returns text language plpgsql immutable as $$
declare
  base32 constant text := '0123456789bcdefghjkmnpqrstuvwxyz';
  lat_min double precision := -90; lat_max double precision := 90;
  lng_min double precision := -180; lng_max double precision := 180;
  mid double precision; hash text := ''; bit int := 0; ch int := 0; even boolean := true;
begin
  while length(hash) < prec loop
    if even then
      mid := (lng_min + lng_max) / 2;
      if lng >= mid then ch := (ch << 1) | 1; lng_min := mid; else ch := ch << 1; lng_max := mid; end if;
    else
      mid := (lat_min + lat_max) / 2;
      if lat >= mid then ch := (ch << 1) | 1; lat_min := mid; else ch := ch << 1; lat_max := mid; end if;
    end if;
    even := not even;
    bit := bit + 1;
    if bit = 5 then hash := hash || substr(base32, ch + 1, 1); bit := 0; ch := 0; end if;
  end loop;
  return hash;
end $$;

create or replace function public.region_for(lat double precision, lng double precision)
returns public.region language sql immutable as $$
  select case
    when lat between 25.28 and 26.2 and lng between 55.33 and 56.2 then 'northern_emirates'
    when lat between 24.79 and 25.33 and lng between 54.89 and 55.65 then 'dubai'
    when lat between 24.2 and 24.79 and lng between 54.2 and 54.95 then 'abu_dhabi_city'
    when lat between 22.6 and 24.8 and lng >= 51.5 and lng < 54.2 then 'al_dhafra'
    else 'other' end::public.region
$$;

create or replace function public.haversine_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))
$$;

-- ---------------------------------------------------------------------------
-- Reference tables
-- ---------------------------------------------------------------------------
create table public.authorities (
  code text primary key,
  name_en text not null,
  name_ar text not null,
  scope text not null default '',
  contact_phone text,
  contact_url text
);

create table public.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  authority_code text not null references public.authorities(code),
  region public.region not null,
  whatsapp_phone text, -- E.164 without '+', must be allowlisted on the Meta test number
  base_lat double precision not null,
  base_lng double precision not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.routing_rules (
  id uuid primary key default gen_random_uuid(),
  category public.pollution_category, -- null = any
  region public.region,               -- null = any
  min_severity int not null default 1 check (min_severity between 1 and 5),
  authority_code text not null references public.authorities(code),
  priority int not null default 10,
  escalation boolean not null default false
);

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  phone text,
  role public.user_role not null default 'citizen',
  crew_id uuid references public.crews(id),
  authority_code text references public.authorities(code),
  locale text not null default 'en' check (locale in ('en', 'ar')),
  expo_push_token text,
  created_at timestamptz not null default now()
);

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('crew', 'authority', 'admin'))
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(coalesce(new.email, ''), '@', 1)), new.phone)
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Citizens may edit their name/locale but never promote themselves.
-- SECURITY INVOKER on purpose: current_user must be the caller's role (authenticated / service_role / postgres).
create or replace function public.guard_profile_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.crew_id is distinct from old.crew_id or new.authority_code is distinct from old.authority_code)
     and coalesce(auth.role(), '') <> 'service_role'
     and current_user not in ('postgres', 'supabase_admin', 'service_role')
     and not public.is_admin() then
    raise exception 'Only admins can change roles';
  end if;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
create sequence public.report_ref_seq start 3000; -- seed uses BU-2101.. ; live reports start at BU-3000

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  ref_code text not null unique default ('BU-' || lpad(nextval('public.report_ref_seq')::text, 4, '0')),
  source public.report_source not null default 'app',
  status public.report_status not null default 'reported',
  reporter_id uuid references auth.users(id) on delete set null,
  reporter_phone text, -- WhatsApp sender (E.164 without '+'); never exposed publicly
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  location_accuracy_m double precision,
  geohash text,
  region public.region,
  location_label text,
  photo_before_url text,
  photo_before_path text, -- storage object path, used by analyze-report
  photo_after_url text,
  note text check (char_length(note) <= 500),
  category public.pollution_category,
  severity int check (severity between 1 and 5),
  bottle_count int not null default 0 check (bottle_count >= 0),
  estimated_volume text,
  ai_confidence double precision check (ai_confidence between 0 and 1),
  ai_description text,
  ai_recommended_authority text,
  ai_model text,
  ai_raw jsonb,
  needs_review boolean not null default false,
  reporter_confirmed boolean not null default false,
  authority_code text references public.authorities(code),
  escalated_to text[] not null default '{}',
  assigned_crew_id uuid references public.crews(id),
  kg_removed numeric(8,1) check (kg_removed >= 0),       -- crew input on Mark cleared
  crew_bottle_count int check (crew_bottle_count >= 0),  -- crew-confirmed bottles (+10 points)
  crew_note text check (char_length(crew_note) <= 500),
  status_note text, -- optional note copied into the status_change event
  status_reason text check (status_reason in ('duplicate', 'not_pollution', 'outside_area', 'unsafe_photo')), -- why not actionable
  created_at timestamptz not null default now(),
  reported_at timestamptz not null default now(),
  verified_at timestamptz,
  assigned_at timestamptz,
  cleared_at timestamptz,
  rejected_at timestamptz,
  updated_at timestamptz not null default now()
);

create index reports_status_idx on public.reports (status);
create index reports_geohash_idx on public.reports (geohash text_pattern_ops);
create index reports_reporter_idx on public.reports (reporter_id);
create index reports_created_idx on public.reports (created_at desc);

create type public.report_event_type as enum ('status_change', 'ai_classified', 'routed', 'reporter_confirmed', 'note', 'whatsapp_sent', 'crew_dispatched');

create table public.report_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  event_type public.report_event_type not null,
  status public.report_status,
  note text,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index report_events_report_idx on public.report_events (report_id, created_at);

-- Fill derived columns and per-status timestamps.
create or replace function public.reports_before_write() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.lat is distinct from old.lat or new.lng is distinct from old.lng then
    new.geohash := public.geohash_encode(new.lat, new.lng, 7);
    new.region := public.region_for(new.lat, new.lng);
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    -- a stale note from the previous transition must not be copied into this event
    if new.status_note is not distinct from old.status_note then new.status_note := null; end if;
    case new.status
      when 'verified' then new.verified_at := coalesce(new.verified_at, now());
      when 'assigned' then new.assigned_at := coalesce(new.assigned_at, now()); new.verified_at := coalesce(new.verified_at, now());
      when 'cleared'  then new.cleared_at  := coalesce(new.cleared_at, now());
      when 'rejected' then new.rejected_at := coalesce(new.rejected_at, now());
      when 'reported' then null;
    end case;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger reports_before_write before insert or update on public.reports
  for each row execute function public.reports_before_write();

-- Every status change lands in the timeline, whoever made it (app, dashboard, edge function, SQL).
create or replace function public.reports_log_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.report_events (report_id, event_type, status, note, actor_id)
    values (new.id, 'status_change', new.status, coalesce(new.status_note, case when new.source = 'whatsapp' then 'Received via WhatsApp' else 'Submitted in app' end), auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.report_events (report_id, event_type, status, note, actor_id)
    values (new.id, 'status_change', new.status, new.status_note, auth.uid());
  end if;
  return null;
end $$;

create trigger reports_log_status after insert or update of status on public.reports
  for each row execute function public.reports_log_status();

-- Only staff or the service role (edge functions) may change workflow fields.
create or replace function public.guard_report_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(auth.role(), '') = 'service_role' or current_user in ('postgres', 'supabase_admin', 'service_role') or public.is_staff() then
    return new;
  end if;
  raise exception 'Reports can only be updated by staff or the analyze-report function';
end $$;

create trigger reports_guard before update on public.reports
  for each row execute function public.guard_report_update();

-- Public hotspot map: limited columns, no reporter identity, no photos, no phone numbers.
create or replace function public.nearby_reports(p_lat double precision, p_lng double precision, p_radius_km double precision default 25)
returns table (
  id uuid, ref_code text, lat double precision, lng double precision, category public.pollution_category,
  severity int, status public.report_status, source public.report_source, reported_at timestamptz, cleared_at timestamptz, distance_km double precision
) language sql stable security definer set search_path = public as $$
  select r.id, r.ref_code, r.lat, r.lng, r.category, r.severity, r.status, r.source, r.reported_at, r.cleared_at,
         public.haversine_km(p_lat, p_lng, r.lat, r.lng) as distance_km
  from public.reports r
  where r.status <> 'rejected'
    and r.lat between p_lat - p_radius_km / 111.0 and p_lat + p_radius_km / 111.0
    and public.haversine_km(p_lat, p_lng, r.lat, r.lng) <= least(p_radius_km, 200)
  order by r.reported_at desc
  limit 300
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.authorities enable row level security;
alter table public.crews enable row level security;
alter table public.routing_rules enable row level security;
alter table public.reports enable row level security;
alter table public.report_events enable row level security;

create policy profiles_select_own_or_staff on public.profiles for select to authenticated using (id = auth.uid() or public.is_staff());
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_all on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy authorities_read on public.authorities for select to authenticated using (true);
create policy authorities_admin on public.authorities for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy crews_read on public.crews for select to authenticated using (true);
create policy crews_admin on public.crews for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy routing_read on public.routing_rules for select to authenticated using (true);
create policy routing_admin on public.routing_rules for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy reports_select_own_or_staff on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_staff());
create policy reports_insert_own on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and source = 'app' and status = 'reported' and authority_code is null and assigned_crew_id is null);
create policy reports_update_staff on public.reports for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy events_select on public.report_events for select to authenticated
  using (public.is_staff() or exists (select 1 from public.reports r where r.id = report_id and r.reporter_id = auth.uid()));
create policy events_insert_staff on public.report_events for insert to authenticated with check (public.is_staff());

grant execute on function public.nearby_reports(double precision, double precision, double precision) to anon, authenticated;

-- Public status page (design D): /r/BU-1234. No reporter identity, no phone, status timeline only.
create or replace function public.public_report_status(p_ref text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'ref_code', r.ref_code, 'category', r.category, 'severity', r.severity, 'status', r.status,
    'location_label', r.location_label, 'photo_before_url', r.photo_before_url, 'photo_after_url', r.photo_after_url,
    'reported_at', r.reported_at, 'verified_at', r.verified_at, 'assigned_at', r.assigned_at, 'cleared_at', r.cleared_at,
    'rejected_at', r.rejected_at, 'status_reason', r.status_reason, 'kg_removed', r.kg_removed)
  from public.reports r where r.ref_code = upper(p_ref)
$$;
grant execute on function public.public_report_status(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: dashboard live feed + reporter status updates (RLS still applies)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.reports, public.report_events;
  end if;
end $$;
