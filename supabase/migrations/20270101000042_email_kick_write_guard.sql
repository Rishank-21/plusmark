-- =====================================================================
-- Part 42: Guard kick_email_worker() so idle pg_cron ticks do zero
-- rate_limits writes and zero Edge Function invocations when email_outbox
-- has no pending mail ready to send.
-- =====================================================================

create or replace function public.kick_email_worker()
returns void language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text;
begin
  if not exists (
    select 1
      from public.email_outbox
     where status = 'pending'
       and attempts < 5
       and next_attempt_at <= now()
  ) then
    return;
  end if;

  select value into v_url from public.app_config where key = 'edge_base_url';
  select value into v_secret from public.app_config where key = 'job_secret';
  if v_url is not null and v_secret is not null and to_regnamespace('net') is not null
     and public._rate_ok('email-kick', 1, 3) then
    perform net.http_post(
      url := v_url || '/process-emails',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-job-secret', v_secret),
      body := '{}'::jsonb);
  end if;
end $$;

revoke all on function public.kick_email_worker() from public, anon, authenticated;
grant execute on function public.kick_email_worker() to service_role;

-- Prune stale idle email-kick rate-limit rows already accumulated by cron.
delete from public.rate_limits
 where key = 'email-kick'
   and window_start < now() - interval '5 minutes';
