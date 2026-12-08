-- Security (audit 26, points 6/10): the cron-called edge functions (social-publish,
-- sales action "remind", al-backup, al-weekly-report) now require header
-- x-cron-secret = function secret CRON_SECRET. The cron jobs read the same value
-- from Vault ('cron_secret') at run time, so the secret is never stored in cron.job.
-- Before applying: create the Vault secret 'cron_secret' (see PR). Fails if missing.
do $$ begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'cron_secret' and length(trim(decrypted_secret)) >= 32) then
    raise exception 'Vault secret cron_secret (>= 32 chars) is missing: create it first';
  end if;
end $$;

do $$ begin
  if exists (select 1 from cron.job where jobname = 'al-weekly-report') then perform cron.unschedule('al-weekly-report'); end if;
end $$;
select cron.schedule(
  'al-weekly-report',
  '0 6-10 * * 0',
  $$ select net.http_post(
       url := 'https://iwixjlfbifsbxtyppvqb.supabase.co/functions/v1/al-weekly-report',
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'x-cron-secret', (select trim(decrypted_secret) from vault.decrypted_secrets where name = 'cron_secret')),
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
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'x-cron-secret', (select trim(decrypted_secret) from vault.decrypted_secrets where name = 'cron_secret')),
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
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'x-cron-secret', (select trim(decrypted_secret) from vault.decrypted_secrets where name = 'cron_secret')),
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
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'x-cron-secret', (select trim(decrypted_secret) from vault.decrypted_secrets where name = 'cron_secret')),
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
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'x-cron-secret', (select trim(decrypted_secret) from vault.decrypted_secrets where name = 'cron_secret')),
       body := '{"action": "remind"}'::jsonb,
       timeout_milliseconds := 30000
     ) $$
);
