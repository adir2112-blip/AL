-- Rollback of 20261208120000_cron_secret_header.sql: the cron jobs go back to
-- calling without x-cron-secret (as before). Roll back the functions too
-- (redeploy them from the previous commit), or the jobs will get 401.

do $$ begin
  if exists (select 1 from cron.job where jobname = 'al-weekly-report') then perform cron.unschedule('al-weekly-report'); end if;
end $$;
select cron.schedule(
  'al-weekly-report',
  '0 6-10 * * 0',
  $$ select net.http_post(
       url := 'https://iwixjlfbifsbxtyppvqb.supabase.co/functions/v1/al-weekly-report',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);

do $$ begin
  if exists (select 1 from cron.job where jobname = 'social-publish') then perform cron.unschedule('social-publish'); end if;
end $$;
select cron.schedule(
  'social-publish',
  '*/2 * * * *',
  $$ select net.http_post(
       url := 'https://iwixjlfbifsbxtyppvqb.supabase.co/functions/v1/social-publish',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{}'::jsonb
     ) $$
);

do $$ begin
  if exists (select 1 from cron.job where jobname = 'social-stats') then perform cron.unschedule('social-stats'); end if;
end $$;
select cron.schedule(
  'social-stats',
  '17 */3 * * *',
  $$ select net.http_post(
       url := 'https://iwixjlfbifsbxtyppvqb.supabase.co/functions/v1/social-publish',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{"stats": true}'::jsonb
     ) $$
);

do $$ begin
  if exists (select 1 from cron.job where jobname = 'al-backup') then perform cron.unschedule('al-backup'); end if;
end $$;
select cron.schedule(
  'al-backup',
  '0 5-9 * * 0',
  $$ select net.http_post(
       url := 'https://iwixjlfbifsbxtyppvqb.supabase.co/functions/v1/al-backup',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{}'::jsonb,
       timeout_milliseconds := 60000
     ) $$
);

do $$ begin
  if exists (select 1 from cron.job where jobname = 'sales-meeting-reminders') then perform cron.unschedule('sales-meeting-reminders'); end if;
end $$;
select cron.schedule(
  'sales-meeting-reminders',
  '*/5 * * * *',
  $$ select net.http_post(
       url := 'https://iwixjlfbifsbxtyppvqb.supabase.co/functions/v1/sales',
       headers := '{"Content-Type": "application/json"}'::jsonb,
       body := '{"action": "remind"}'::jsonb,
       timeout_milliseconds := 30000
     ) $$
);
