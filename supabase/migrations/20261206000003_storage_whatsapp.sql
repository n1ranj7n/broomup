-- Storage bucket for report photos + WhatsApp conversation state + status notification trigger.

-- ---------------------------------------------------------------------------
-- Storage. Bucket is public-read with unguessable paths so the dashboard, app and WhatsApp
-- can show photos without signed URLs. PDPL TODO: blur faces/plates before going beyond the pilot,
-- or switch to a private bucket + signed URLs.
-- Paths: {auth.uid()}/{uuid}.jpg (app), whatsapp/{uuid}.jpg (webhook), after/{report_id}/{uuid}.jpg (crews)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('report-photos', 'report-photos', true)
on conflict (id) do nothing;

create policy "report photos: users upload into own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'report-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "report photos: staff upload after photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'report-photos' and (storage.foldername(name))[1] = 'after' and public.is_staff());

-- ---------------------------------------------------------------------------
-- WhatsApp conversation state, keyed by phone number (service role only, no RLS policies)
-- ---------------------------------------------------------------------------
create table public.whatsapp_sessions (
  phone text primary key, -- E.164 digits without '+', as Meta sends it
  state text not null default 'idle' check (state in ('idle', 'awaiting_location', 'awaiting_confirm', 'awaiting_type', 'awaiting_size')),
  lang text not null default 'en' check (lang in ('en', 'ar')),
  opted_out boolean not null default false, -- user replied STOP: no status updates
  pending_photo_path text,
  pending_photo_url text,
  pending_caption text,
  draft_lat double precision,
  draft_lng double precision,
  draft_location_label text,
  draft_ai jsonb, -- AI result shown to the user (A3) before they confirm with 1 / change with 2
  draft_model text,
  last_report_id uuid references public.reports(id) on delete set null,
  last_inbound_at timestamptz, -- start of Meta's 24h customer service window
  updated_at timestamptz not null default now()
);

-- Meta retries webhooks; remember processed message ids so a retry never creates a duplicate report.
create table public.whatsapp_processed_messages (
  message_id text primary key,
  received_at timestamptz not null default now()
);

alter table public.whatsapp_sessions enable row level security;
alter table public.whatsapp_processed_messages enable row level security;

-- ---------------------------------------------------------------------------
-- Server-side settings used by triggers (service role / postgres only)
--   functions_url  e.g. https://<project-ref>.supabase.co/functions/v1
--   notify_secret  random string, same value as the NOTIFY_SECRET function secret
-- ---------------------------------------------------------------------------
create table public.app_settings (
  key text primary key,
  value text not null
);
alter table public.app_settings enable row level security;

do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net not available (%), WhatsApp status notifications must be sent from the dashboard instead', sqlerrm;
end $$;

-- Calls notify-whatsapp when a WhatsApp report changes status, or when a crew with a WhatsApp number is assigned.
-- Never blocks the status update: any failure is swallowed and logged as a NOTICE.
create or replace function public.notify_whatsapp_on_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  fn_url text;
  secret text;
  crew_phone text;
begin
  select value into fn_url from public.app_settings where key = 'functions_url';
  select value into secret from public.app_settings where key = 'notify_secret';
  if fn_url is null or secret is null then return null; end if;

  begin
    if new.source = 'whatsapp' and new.reporter_phone is not null and new.status is distinct from old.status then
      perform net.http_post(
        url := fn_url || '/notify-whatsapp',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', secret),
        body := jsonb_build_object('type', 'status', 'report_id', new.id)
      );
    end if;
    if new.assigned_crew_id is not null and new.assigned_crew_id is distinct from old.assigned_crew_id then
      select whatsapp_phone into crew_phone from public.crews where id = new.assigned_crew_id;
      if crew_phone is not null then
        perform net.http_post(
          url := fn_url || '/notify-whatsapp',
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', secret),
          body := jsonb_build_object('type', 'crew_dispatch', 'report_id', new.id)
        );
      end if;
    end if;
  exception when others then
    raise notice 'notify-whatsapp call failed: %', sqlerrm;
  end;
  return null;
end $$;

create trigger reports_notify_whatsapp after update on public.reports
  for each row execute function public.notify_whatsapp_on_change();
