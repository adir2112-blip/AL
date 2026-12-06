-- Growth engine: trigger the daily run from Supabase at a fixed time.
-- GitHub's own schedule on this repo is delayed by hours or skipped, so pg_cron calls
-- GitHub's workflow_dispatch API at 05:00 UTC (07:00 Israel, winter).
-- The token is a fine-grained PAT (AL repo only, Actions read/write) that the owner
-- stored himself in Vault as 'gh_growth_dispatch'. It is read at run time, never stored here.
-- The GitHub crons in growth-daily.yml stay as a backup; their guard skips a day that already ran.
select cron.unschedule('growth-daily-dispatch')
where exists (select 1 from cron.job where jobname = 'growth-daily-dispatch');

select cron.schedule(
  'growth-daily-dispatch',
  '0 5 * * *',
  $$ select net.http_post(
       url := 'https://api.github.com/repos/adir2112-blip/AL/actions/workflows/growth-daily.yml/dispatches',
       headers := jsonb_build_object(
         'Authorization', 'Bearer ' || (select trim(decrypted_secret) from vault.decrypted_secrets where name = 'gh_growth_dispatch'),
         'Accept', 'application/vnd.github+json',
         'X-GitHub-Api-Version', '2022-11-28',
         'User-Agent', 'al-growth-cron'),
       body := '{"ref": "main"}'::jsonb
     ) $$
);
