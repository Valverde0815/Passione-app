-- 매일 밤 10시(한국 시간) 알림 예약: 미응답자 + 내일 경기 '미정'인 사람
-- 실제로 실행할 파일은 private/cron.sql (비밀 값이 들어 있어 저장소에 없음). 이 파일은 형식 참고용.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid) from cron.job where jobname = 'passione-nightly';
select cron.schedule('passione-nightly', '0 13 * * *',  -- UTC 13:00 = 한국 22:00
  $job$
  select net.http_post(
    url     := 'https://shpmzxlrkzkfyyewhjse.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '<CRON_SECRET>'),
    body    := '{"action":"nightly"}'::jsonb
  );
  $job$);
