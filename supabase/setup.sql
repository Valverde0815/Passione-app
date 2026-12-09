-- FC PASSIONE: Supabase 대시보드 → SQL Editor에 전체를 붙여넣고 Run

-- 1) 데이터 테이블: 회원/일정/출석/공지/회비를 항목별 한 줄로 저장
create table if not exists club_data (
  key        text primary key,
  data       jsonb not null,
  version    int  not null default 1,
  updated_at timestamptz not null default now()
);

-- 2) 임원 명단: 여기 있는 이메일로 로그인한 사람만 데이터를 보고 고칠 수 있음
create table if not exists officers (
  email text primary key
);

-- ▼▼ 임원 이메일을 여기에 적으세요 (나중에 추가할 때도 이 줄만 다시 실행) ▼▼
insert into officers (email) values
  ('first-officer@example.com')
on conflict do nothing;

-- 3) 권한 규칙
-- 로그인한 사용자(authenticated)에게 테이블 접근 허용 → 실제로 누가 되는지는 아래 정책이 결정
grant select, insert, update on club_data to authenticated;
revoke all on club_data from anon;
revoke all on officers from anon, authenticated;

alter table club_data enable row level security;
alter table officers  enable row level security;

create or replace function is_officer() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from officers where email = auth.jwt() ->> 'email');
$$;

drop policy if exists "officers read"   on club_data;
drop policy if exists "officers insert" on club_data;
drop policy if exists "officers update" on club_data;
create policy "officers read"   on club_data for select to authenticated using (is_officer());
create policy "officers insert" on club_data for insert to authenticated with check (is_officer());
create policy "officers update" on club_data for update to authenticated using (is_officer()) with check (is_officer());
-- officers 테이블은 정책이 없으므로 앱에서 읽거나 고칠 수 없음 (대시보드에서만 관리)
