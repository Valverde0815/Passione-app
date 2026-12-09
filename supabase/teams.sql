-- 여러 팀 구조 (setup.sql, member.sql 다음에 실행. 여러 번 실행해도 안전)
-- · 팀(teams)과 팀별 역할(team_members). 한 사람이 여러 팀에 속할 수 있음
-- · 모든 데이터에 team_id: 자기 팀 데이터만 보임
-- · 기존 파시오네 데이터/회원은 1번 팀으로 옮김 (지우지 않음)
-- Supabase → SQL Editor → New query → 전체 붙여넣기 → Run

-- ───────── 1) 팀 ─────────
create table if not exists teams (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(trim(name)) between 2 and 30),
  code       text not null unique,                   -- 초대 코드 (예: K7P-3QX)
  color      text not null default '#FF2EA6',        -- 팀 색 (앱 강조색)
  insta      boolean not null default false,         -- 인스타 게시물 기능 (파시오네만)
  region     text not null default '',               -- 연고지 (예: 서울 강남)
  kits       text[] not null default '{}',           -- 유니폼 색 (예: {검정,흰색})
  created_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists team_members (
  team_id    uuid not null references teams on delete cascade,
  user_id    uuid not null references auth.users on delete cascade,
  role       text not null default 'pending' check (role in ('pending', 'member', 'officer', 'rejected')),
  member_id  text,          -- 팀 명단(club_data.members)의 회원 id
  req_name   text,          -- 가입 신청 이름
  req_number text,          -- 가입 신청 등번호
  kakao_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

-- 초대 코드: 헷갈리는 글자(0, O, 1, I) 제외, XXX-XXX
create or replace function new_team_code() returns text
language plpgsql volatile set search_path = public as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text;
begin
  loop
    c := '';
    for i in 1..6 loop
      c := c || substr(a, 1 + floor(random() * length(a))::int, 1);
      if i = 3 then c := c || '-'; end if;
    end loop;
    exit when not exists (select 1 from teams where code = c);
  end loop;
  return c;
end $$;

-- ───────── 2) 기존 데이터 → 1번 팀(FC PASSIONE) ─────────
do $$
declare t uuid;
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'club_data' and column_name = 'team_id') then
    return; -- 이미 옮김
  end if;

  insert into teams (name, code, color, insta) values ('FC PASSIONE', new_team_code(), '#FF2EA6', true) returning id into t;

  alter table club_data add column team_id uuid references teams on delete cascade;
  update club_data set team_id = t;
  alter table club_data alter column team_id set not null;
  alter table club_data drop constraint club_data_pkey;
  alter table club_data add primary key (team_id, key);

  alter table notices add column if not exists team_id uuid references teams on delete cascade;
  update notices set team_id = t where team_id is null;
  alter table notices alter column team_id set not null;

  -- 카카오 회원(profiles) → 팀 회원
  insert into team_members (team_id, user_id, role, member_id, req_name, req_number, kakao_name, created_at)
  select t, id, role, member_id, req_name, req_number, kakao_name, created_at from profiles
  on conflict do nothing;

  -- 비상용 아이디 계정(officers 명단) → 임원
  insert into team_members (team_id, user_id, role)
  select t, u.id, 'officer' from auth.users u join officers o on o.email = u.email
  on conflict (team_id, user_id) do update set role = 'officer';
end $$;

-- ───────── 3) 예전 단일 팀용 규칙·함수·테이블 정리 ─────────
drop policy if exists "officers read"   on club_data;
drop policy if exists "officers insert" on club_data;
drop policy if exists "officers update" on club_data;
drop policy if exists "members read"    on notices;
drop policy if exists "officers write"  on notices;
drop table if exists poll_votes;   -- 투표 기능 제거됨
drop table if exists polls;
drop table if exists profiles;     -- team_members로 옮김
drop function if exists vote_poll(uuid, int[]);
drop function if exists poll_board();
drop function if exists my_role();
drop function if exists request_join(text, text);
drop function if exists member_schedule();
drop function if exists vote_attendance(text, text);
drop function if exists link_me(text);
drop function if exists member_name(text);
drop function if exists is_member();
drop function if exists is_officer();

-- ───────── 4) 역할 판별 (팀별) ─────────
create or replace function is_team_officer(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members where team_id = p_team and user_id = auth.uid() and role = 'officer');
$$;

create or replace function is_team_member(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members where team_id = p_team and user_id = auth.uid() and role in ('member', 'officer'));
$$;

-- 팀 명단의 회원 이름 (내부용)
create or replace function team_member_name(p_team uuid, p_id text) returns text
language sql stable security definer set search_path = public as $$
  select m ->> 'name' from club_data, jsonb_array_elements(data) m
  where team_id = p_team and key = 'members' and m ->> 'id' = p_id limit 1;
$$;

-- ───────── 5) 권한 규칙 ─────────
alter table teams        enable row level security;
alter table team_members enable row level security;
revoke all on teams, team_members from anon;
grant select, update on teams to authenticated;
grant select, update, delete on team_members to authenticated;
grant select on club_data, teams, team_members to service_role;
grant select, delete on push_subscriptions to service_role;

drop policy if exists "team read"     on teams;
drop policy if exists "officer edit"  on teams;
create policy "team read"    on teams for select to authenticated using (is_team_member(id));
create policy "officer edit" on teams for update to authenticated using (is_team_officer(id)) with check (is_team_officer(id));

drop policy if exists "own or officer read" on team_members;
drop policy if exists "officer update"      on team_members;
drop policy if exists "officer delete"      on team_members;
create policy "own or officer read" on team_members for select to authenticated using (user_id = auth.uid() or is_team_officer(team_id));
create policy "officer update"      on team_members for update to authenticated using (is_team_officer(team_id)) with check (is_team_officer(team_id));
create policy "officer delete"      on team_members for delete to authenticated using (is_team_officer(team_id));

create policy "officers read"   on club_data for select to authenticated using (is_team_officer(team_id));
create policy "officers insert" on club_data for insert to authenticated with check (is_team_officer(team_id));
create policy "officers update" on club_data for update to authenticated using (is_team_officer(team_id)) with check (is_team_officer(team_id));

create policy "members read"   on notices for select to authenticated using (is_team_member(team_id));
create policy "officers write" on notices for all    to authenticated using (is_team_officer(team_id)) with check (is_team_officer(team_id));

-- ───────── 6) 팀 찾기 · 가입 · 만들기 · 나가기 ─────────
-- 내 팀 목록 (승인 대기 포함). 초대 코드는 임원에게만
create or replace function my_teams() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'name', t.name, 'color', t.color, 'insta', t.insta, 'region', t.region, 'kits', to_jsonb(t.kits),
    'code', case when tm.role = 'officer' then t.code end,
    'role', tm.role, 'member_id', tm.member_id,
    'my_name', coalesce(team_member_name(t.id, tm.member_id), tm.req_name, tm.kakao_name),
    'req_name', tm.req_name, 'req_number', tm.req_number
  ) order by tm.created_at), '[]'::jsonb)
  from team_members tm join teams t on t.id = tm.team_id
  where tm.user_id = auth.uid();
$$;

-- 팀 찾기: 초대 코드(정확히) 또는 이름 검색(2글자 이상)
create or replace function find_team(p_query text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q text := trim(coalesce(p_query, ''));
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if upper(replace(q, '-', '')) ~ '^[A-Z0-9]{6}$' and exists (
       select 1 from teams where replace(code, '-', '') = upper(replace(q, '-', ''))) then
    return (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'by_code', true))
            from teams where replace(code, '-', '') = upper(replace(q, '-', '')));
  end if;
  if char_length(q) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name)
                   from (select id, name from teams where name ilike '%' || q || '%' order by name limit 20) x), '[]'::jsonb);
end $$;

-- 가입 신청 (승인 전·거절 상태에서만 다시 신청 가능)
create or replace function join_team(p_team uuid, p_name text, p_number text) returns void
language plpgsql security definer set search_path = public as $$
declare meta jsonb := auth.jwt() -> 'user_metadata';
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if not exists (select 1 from teams where id = p_team) then raise exception '팀을 찾을 수 없습니다'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception '이름을 입력하세요'; end if;
  insert into team_members (team_id, user_id, req_name, req_number, kakao_name)
  values (p_team, auth.uid(), left(trim(p_name), 30), left(trim(coalesce(p_number, '')), 5),
          coalesce(meta ->> 'name', meta ->> 'full_name', meta ->> 'nickname'))
  on conflict (team_id, user_id) do update
    set req_name = excluded.req_name, req_number = excluded.req_number, role = 'pending', updated_at = now()
    where team_members.role in ('pending', 'rejected');
end $$;

-- 새 팀 만들기: 만든 사람 = 임원, 명단 첫 회원
create or replace function create_team(p_name text, p_my_name text, p_my_number text, p_region text default '', p_kits text[] default '{}') returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid; mid text := 'm' || substr(md5(random()::text), 1, 8); meta jsonb := auth.jwt() -> 'user_metadata';
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception '팀 이름은 2글자 이상이어야 합니다'; end if;
  if coalesce(trim(p_my_name), '') = '' then raise exception '내 이름을 입력하세요'; end if;
  if (select count(*) from teams where created_by = auth.uid() and created_at > now() - interval '1 day') >= 3 then
    raise exception '하루에 만들 수 있는 팀 수를 넘었습니다';
  end if;
  insert into teams (name, code, created_by, region, kits)
  values (left(trim(p_name), 30), new_team_code(), auth.uid(), left(trim(coalesce(p_region, '')), 30),
          coalesce((select array_agg(left(trim(k), 15)) from unnest(p_kits) k where trim(k) <> ''), '{}'))
  returning id into t;
  insert into club_data (team_id, key, data) values
    (t, 'members', jsonb_build_array(jsonb_build_object('id', mid, 'name', left(trim(p_my_name), 30),
       'number', case when trim(coalesce(p_my_number, '')) ~ '^\d+$' then trim(p_my_number)::int end))),
    (t, 'matches', '[]'), (t, 'attendance', '{}'), (t, 'notices', '[]'),
    (t, 'dues', '{"amount": 0, "deadline": "", "account": "", "years": {}}');
  insert into team_members (team_id, user_id, role, member_id, req_name, req_number, kakao_name)
  values (t, auth.uid(), 'officer', mid, left(trim(p_my_name), 30), left(trim(coalesce(p_my_number, '')), 5),
          coalesce(meta ->> 'name', meta ->> 'full_name', meta ->> 'nickname'));
  return t;
end $$;

-- 초대 코드 새로 만들기 (예전 코드는 더 이상 안 됨)
create or replace function regen_team_code(p_team uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text := new_team_code();
begin
  if not is_team_officer(p_team) then raise exception '임원만 바꿀 수 있습니다'; end if;
  update teams set code = c where id = p_team;
  return c;
end $$;

-- 팀 나가기 (마지막 임원은 다른 임원을 먼저 지정해야 함)
create or replace function leave_team(p_team uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if is_team_officer(p_team)
     and (select count(*) from team_members where team_id = p_team and role = 'officer') = 1
     and (select count(*) from team_members where team_id = p_team and role in ('member', 'officer')) > 1 then
    raise exception '마지막 임원입니다. 다른 회원을 임원으로 지정한 뒤 나가세요';
  end if;
  delete from team_members where team_id = p_team and user_id = auth.uid();
end $$;

-- 회원 탈퇴 (계정 삭제: 앱스토어 필수). 팀 명단·경기 기록 속 이름은 팀 데이터라 남음
create or replace function delete_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- 임원 본인을 명단과 연결
create or replace function link_me(p_team uuid, p_member text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_team_officer(p_team) then raise exception '임원만 사용할 수 있습니다'; end if;
  if team_member_name(p_team, p_member) is null then raise exception '명단에 없는 회원입니다'; end if;
  update team_members set member_id = p_member, updated_at = now() where team_id = p_team and user_id = auth.uid();
end $$;

-- ───────── 7) 일정·참석 (회원은 이 함수로만) ─────────
create or replace function member_schedule(p_team uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_member text;
begin
  if not is_team_member(p_team) then raise exception '승인된 회원만 볼 수 있습니다'; end if;
  select member_id into v_member from team_members where team_id = p_team and user_id = auth.uid();
  return jsonb_build_object('me', v_member, 'matches', coalesce((
    with mem as (select m from club_data, jsonb_array_elements(data) m where team_id = p_team and key = 'members'),
         att as (select data from club_data where team_id = p_team and key = 'attendance')
    select jsonb_agg(jsonb_build_object(
      'id', g ->> 'id', 'date', g ->> 'date', 'time', g ->> 'time', 'end', g ->> 'end', 'meet', g ->> 'meet',
      'type', g ->> 'type', 'round', g ->> 'round', 'opponent', g ->> 'opponent', 'place', g ->> 'place',
      'region', g ->> 'region', 'geo', g -> 'geo',
      'uniform', g ->> 'uniform', 'opp_uniform', g ->> 'oppUniform', 'match_post', g ->> 'matchPost',
      'status', g ->> 'status', 'result', g -> 'result',
      -- 우리 팀 득점자 이름만 (시간 순). 상대 득점·도움·용병 정보는 보내지 않음
      'goals', coalesce((
        select jsonb_agg(case
                 when x -> 'scorer' ? 'og' then '상대 자책골'
                 when x -> 'scorer' ? 'm' then (select mem.m ->> 'name' from mem where mem.m ->> 'id' = x -> 'scorer' ->> 'm')
                 else (select gu ->> 'name' from jsonb_array_elements(coalesce(g -> 'record' -> 'guests', '[]'::jsonb)) gu
                       where gu ->> 'id' = x -> 'scorer' ->> 'g')
               end order by case when x ->> 'minute' ~ '^\d+$' then (x ->> 'minute')::int else 999 end, ord)
        from jsonb_array_elements(coalesce(g -> 'record' -> 'goals', '[]'::jsonb)) with ordinality e(x, ord)
        where jsonb_typeof(x -> 'scorer') = 'object'), '[]'::jsonb),
      'mine', (select data -> (g ->> 'id') ->> v_member from att),
      'att', coalesce((
        select jsonb_object_agg(st, names) from (
          select a.value #>> '{}' as st, jsonb_agg(mem.m ->> 'name' order by mem.m ->> 'name') as names
          from att cross join lateral jsonb_each(att.data -> (g ->> 'id')) a
          join mem on mem.m ->> 'id' = a.key
          group by 1) x), '{}'::jsonb)
    ) order by g ->> 'date', g ->> 'time')
    from club_data, jsonb_array_elements(data) g
    where team_id = p_team and key = 'matches'), '[]'::jsonb));
end $$;

create or replace function vote_attendance(p_team uuid, p_match text, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare v_member text; g jsonb;
begin
  if p_status not in ('yes', 'maybe', 'no') then raise exception '잘못된 응답입니다'; end if;
  select member_id into v_member from team_members
   where team_id = p_team and user_id = auth.uid() and role in ('member', 'officer');
  if v_member is null then raise exception '명단과 연결된 회원만 응답할 수 있습니다'; end if;
  select m into g from club_data, jsonb_array_elements(data) m
   where team_id = p_team and key = 'matches' and m ->> 'id' = p_match;
  if g is null then raise exception '경기를 찾을 수 없습니다'; end if;
  if g ->> 'status' = 'cancelled' then raise exception '취소된 경기입니다'; end if;
  if now() >= ((g ->> 'date') || ' ' || coalesce(nullif(g ->> 'time', ''), '23:59'))::timestamp at time zone 'Asia/Seoul' then
    raise exception '응답이 마감된 경기입니다';
  end if;
  update club_data
     set data = jsonb_set(case when data ? p_match and jsonb_typeof(data -> p_match) = 'object'
                               then data else data || jsonb_build_object(p_match, '{}'::jsonb) end,
                          array[p_match, v_member], to_jsonb(p_status)),
         version = version + 1, updated_at = now()
   where team_id = p_team and key = 'attendance';
end $$;

-- 푸시 구독: 어느 팀이든 승인된 회원이면 가능
create or replace function save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from team_members where user_id = auth.uid() and role in ('member', 'officer')) then
    raise exception '승인된 회원만 알림을 받을 수 있습니다';
  end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

-- ───────── 8) 함수 실행 권한 ─────────
revoke execute on function team_member_name(uuid, text), new_team_code() from public, anon, authenticated;
revoke execute on function is_team_officer(uuid), is_team_member(uuid), my_teams(), find_team(text),
  join_team(uuid, text, text), create_team(text, text, text, text, text[]), regen_team_code(uuid), leave_team(uuid),
  delete_account(), link_me(uuid, text), member_schedule(uuid), vote_attendance(uuid, text, text),
  save_push(text, text, text) from public, anon;
grant execute on function is_team_officer(uuid), is_team_member(uuid), my_teams(), find_team(text),
  join_team(uuid, text, text), create_team(text, text, text, text, text[]), regen_team_code(uuid), leave_team(uuid),
  delete_account(), link_me(uuid, text), member_schedule(uuid), vote_attendance(uuid, text, text),
  save_push(text, text, text) to authenticated;
