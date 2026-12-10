-- Points ledger, rewards and redemptions.
-- RULES MIRROR packages/shared/src/points.ts. Change both together.

create table public.points_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  report_id uuid references public.reports(id) on delete set null,
  redemption_id uuid,
  reason text not null check (reason in ('report_verified', 'report_cleared', 'bottles_confirmed', 'report_rejected_clawback', 'redemption', 'bonus')),
  points int not null,
  created_at timestamptz not null default now()
);
create index points_ledger_user_idx on public.points_ledger (user_id);
-- Idempotency: a report pays each reason at most once.
create unique index points_ledger_report_reason_uq on public.points_ledger (report_id, reason) where report_id is not null;

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  partner text not null,
  title_en text not null,
  title_ar text not null,
  description text not null default '',
  cost_points int not null check (cost_points > 0),
  stock int check (stock >= 0), -- null = unlimited
  active boolean not null default true,
  is_concept boolean not null default true, -- partner not signed; shown as concept in the UI
  created_at timestamptz not null default now()
);

create table public.redemptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reward_id uuid not null references public.rewards(id),
  points_spent int not null,
  code text not null unique,
  status text not null default 'issued' check (status in ('issued', 'used', 'cancelled')),
  created_at timestamptz not null default now()
);

alter table public.points_ledger add constraint points_ledger_redemption_fk foreign key (redemption_id) references public.redemptions(id) on delete set null;

-- Pays an award, truncated by the 200/day cap. Returns points actually paid.
create or replace function public.pay_points(p_user uuid, p_report uuid, p_reason text, p_points int) returns int
language plpgsql security definer set search_path = public as $$
declare
  earned_today int;
  amount int;
begin
  select coalesce(sum(points), 0) into earned_today from public.points_ledger
   where user_id = p_user and points > 0 and reason <> 'redemption'
     and created_at >= date_trunc('day', now() at time zone 'Asia/Dubai') at time zone 'Asia/Dubai';
  amount := least(p_points, greatest(0, 200 - earned_today));
  -- seed.sql backfills history in one transaction; the cap is meant for live reporting only
  if current_setting('broomup.seeding', true) = 'on' then amount := p_points; end if;
  if amount <= 0 then return 0; end if;
  insert into public.points_ledger (user_id, report_id, reason, points)
  values (p_user, p_report, p_reason, amount)
  on conflict do nothing;
  return amount;
end $$;

-- 40 verified, +20 cleared, +10 crew-confirmed bottles, 200/day cap, clawback on rejection. Mirrors points.ts.
create or replace function public.award_points_for_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  paid int;
begin
  if new.reporter_id is null then return null; end if;
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return null; end if;

  if new.status = 'rejected' then
    select coalesce(sum(points), 0) into paid from public.points_ledger where report_id = new.id;
    if paid > 0 then
      insert into public.points_ledger (user_id, report_id, reason, points)
      values (new.reporter_id, new.id, 'report_rejected_clawback', -paid)
      on conflict do nothing;
    end if;
    return null;
  end if;

  if new.status in ('verified', 'assigned', 'cleared')
     and not exists (select 1 from public.points_ledger where report_id = new.id and reason = 'report_verified') then
    perform public.pay_points(new.reporter_id, new.id, 'report_verified', 40);
  end if;
  if new.status = 'cleared' then
    if not exists (select 1 from public.points_ledger where report_id = new.id and reason = 'report_cleared') then
      perform public.pay_points(new.reporter_id, new.id, 'report_cleared', 20);
    end if;
    if coalesce(new.crew_bottle_count, 0) > 0
       and not exists (select 1 from public.points_ledger where report_id = new.id and reason = 'bottles_confirmed') then
      perform public.pay_points(new.reporter_id, new.id, 'bottles_confirmed', 10);
    end if;
  end if;
  return null;
end $$;

create trigger reports_award_points after insert or update of status on public.reports
  for each row execute function public.award_points_for_report();

create or replace function public.my_points_balance() returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(points), 0)::int from public.points_ledger where user_id = auth.uid()
$$;

-- Atomic redemption: locks the reward row, checks balance and stock, writes redemption + negative ledger row.
create or replace function public.redeem_reward(p_reward_id uuid) returns public.redemptions
language plpgsql security definer set search_path = public as $$
declare
  r public.rewards;
  bal int;
  red public.redemptions;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text := 'BU-';
  i int;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into r from public.rewards where id = p_reward_id for update;
  if not found or not r.active then raise exception 'Reward not available'; end if;
  if r.stock is not null and r.stock <= 0 then raise exception 'Out of stock'; end if;
  -- serialise redemptions per user so two taps cannot overspend
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  select coalesce(sum(points), 0) into bal from public.points_ledger where user_id = auth.uid();
  if bal < r.cost_points then raise exception 'Not enough points (have %, need %)', bal, r.cost_points; end if;

  for i in 1..8 loop
    c := c || substr(alphabet, 1 + floor(random() * 32)::int, 1);
    if i = 4 then c := c || '-'; end if;
  end loop;

  insert into public.redemptions (user_id, reward_id, points_spent, code)
  values (auth.uid(), r.id, r.cost_points, c) returning * into red;
  insert into public.points_ledger (user_id, redemption_id, reason, points)
  values (auth.uid(), red.id, 'redemption', -r.cost_points);
  if r.stock is not null then update public.rewards set stock = stock - 1 where id = r.id; end if;
  return red;
end $$;

alter table public.points_ledger enable row level security;
alter table public.rewards enable row level security;
alter table public.redemptions enable row level security;

create policy ledger_select_own on public.points_ledger for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy rewards_read on public.rewards for select to authenticated using (true);
create policy rewards_admin on public.rewards for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy redemptions_select_own on public.redemptions for select to authenticated using (user_id = auth.uid() or public.is_admin());

revoke execute on function public.redeem_reward(uuid) from anon;
grant execute on function public.redeem_reward(uuid) to authenticated;
grant execute on function public.my_points_balance() to authenticated;
