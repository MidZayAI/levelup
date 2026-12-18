-- Run once after deploying the "remind" Edge Function: checks reminders every 15 minutes.
-- The key below is the public anon key (the same one in config.js), not a secret.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('levelup-remind') where exists (select 1 from cron.job where jobname = 'levelup-remind');
select cron.schedule('levelup-remind', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://eohmepllpnzviifxbudi.supabase.co/functions/v1/remind',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVvaG1lcGxscG56dmlpZnhidWRpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NDUwMTcsImV4cCI6MjExMzEyMTAxN30.wrHCcHbQlCS2ta2mV2VMGRNL486CQHtpL4HTZru4tro'),
    body := '{}'::jsonb
  );
$$);
