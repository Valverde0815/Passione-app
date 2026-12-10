-- 알림 내역 (geo.sql 다음에 실행. 여러 번 실행해도 안전)
-- send-push 함수가 알림을 보낼 때 받는 사람마다 한 줄씩 저장 → 앱 위쪽 🔔에서 모아 보기
-- 알림을 꺼 둔 사람도 내역에는 쌓임. 60일 지나면 지움 (send-push가 보낼 때 정리)

create table if not exists notifications (
  id         bigserial primary key,
  user_id    uuid not null references auth.users on delete cascade,
  team_id    uuid references teams(id) on delete cascade,
  title      text not null,
  body       text not null default '',
  url        text not null default '',
  tag        text,                 -- 같은 tag의 예전 알림은 새 알림으로 바뀜 (예: 매일 밤 미응답 알림)
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index if not exists notifications_user on notifications (user_id, created_at desc);

alter table notifications enable row level security;
revoke all on notifications from anon, authenticated;
grant select, delete on notifications to authenticated;
grant update (read_at) on notifications to authenticated;   -- 읽음 표시만
drop policy if exists "own read"   on notifications;
drop policy if exists "own mark"   on notifications;
drop policy if exists "own delete" on notifications;
create policy "own read"   on notifications for select to authenticated using (user_id = auth.uid());
create policy "own mark"   on notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own delete" on notifications for delete to authenticated using (user_id = auth.uid());

-- send-push(서버 키)가 쓰고 정리
grant select, insert, delete on notifications to service_role;
grant usage on sequence notifications_id_seq to service_role;
