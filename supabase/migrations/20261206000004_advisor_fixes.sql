-- Fixes from the Supabase security advisor (hosted project, 2026-12-06).

-- 1. Pin search_path on functions that did not set it (lint 0011).
alter function public.geohash_encode(double precision, double precision, int) set search_path = public;
alter function public.region_for(double precision, double precision) set search_path = public;
alter function public.haversine_km(double precision, double precision, double precision, double precision) set search_path = public;
alter function public.reports_before_write() set search_path = public;

-- 2. pay_points is an internal helper of the points trigger. As a SECURITY DEFINER function it was
--    callable via /rest/v1/rpc/pay_points by anon and signed-in users, letting anyone award points
--    to any user. Only the trigger (running as the function owner) needs it.
revoke execute on function public.pay_points(uuid, uuid, text, int) from public, anon, authenticated;
grant execute on function public.pay_points(uuid, uuid, text, int) to service_role;

-- 3. Trigger functions are never meant to be called through the API. EXECUTE is only checked when the
--    trigger is created, not when it fires, so revoking does not affect the triggers.
revoke execute on function public.award_points_for_report() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.notify_whatsapp_on_change() from public, anon, authenticated;
revoke execute on function public.reports_log_status() from public, anon, authenticated;

-- 4. Signed-in only RPCs: drop the implicit PUBLIC / anon grants.
revoke execute on function public.redeem_reward(uuid) from public, anon;
grant execute on function public.redeem_reward(uuid) to authenticated, service_role;
revoke execute on function public.my_points_balance() from public, anon;
grant execute on function public.my_points_balance() to authenticated, service_role;

-- 5. RLS helpers: used by policies that only apply to the authenticated role.
revoke execute on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated, service_role;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- nearby_reports() and public_report_status() stay callable by anon on purpose (public map and /r/BU-xxxx page).
