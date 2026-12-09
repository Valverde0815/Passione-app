-- FC PASSIONE 회원 기능 (카카오 로그인 · 가입 승인 · 참석 투표 · 공지 · 투표 · 푸시)
-- setup.sql 다음에 실행. 여러 번 실행해도 안전합니다(기존 데이터는 지우지 않음).
-- Supabase 대시보드 → SQL Editor → New query → 전체 붙여넣기 → Run

-- ───────── 1) 회원 프로필: 카카오 계정 ↔ 명단 회원 ─────────
create table if not exists profiles (
  id          uuid primary key references auth.users on delete cascade,
  kakao_name  text,                 -- 카카오 닉네임
  req_name    text,                 -- 가입 신청 때 적은 이름
  req_number  text,                 -- 가입 신청 때 적은 등번호
  member_id   text,                 -- 승인 때 임원이 연결한 명단 회원 id (club_data.members)
  role        text not null default 'pending'
              check (role in ('pending', 'member', 'officer', 'rejected')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ───────── 2) 역할 판별 ─────────
-- 임원 = (a) 아이디·비밀번호로 로그인한 officers 명단 계정  또는  (b) 회원 관리에서 임원으로 지정된 카카오 계정
-- (a)에 provider 조건을 둬서, 같은 이메일을 쓰는 카카오 계정이 임원으로 인식되는 일을 막음
create or replace function is_officer() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
           select 1 from officers
           where email = auth.jwt() ->> 'email'
             and coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') = 'email')
      or exists (select 1 from profiles where id = auth.uid() and role = 'officer');
$$;

create or replace function is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select is_officer() or exists (select 1 from profiles where id = auth.uid() and role = 'member');
$$;

-- 명단 회원 이름 (club_data.members)
create or replace function member_name(p_id text) returns text
language sql stable security definer set search_path = public as $$
  select m ->> 'name' from club_data, jsonb_array_elements(data) m
  where key = 'members' and m ->> 'id' = p_id limit 1;
$$;

-- 로그인한 사람의 역할: officer / member / pending / rejected / none(가입 신청 전)
create or replace function my_role() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p profiles;
begin
  select * into p from profiles where id = auth.uid();
  return jsonb_build_object(
    'role', case when is_officer() then 'officer' when p.id is null then 'none' else p.role end,
    'member_id', p.member_id,
    'name', coalesce(member_name(p.member_id), p.req_name, p.kakao_name),
    'kakao', p.id is not null or coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') = 'kakao',
    'req_name', p.req_name, 'req_number', p.req_number, 'status', p.role);
end $$;

-- 가입 신청 (승인 전·거절 상태에서만 다시 신청 가능)
create or replace function request_join(p_name text, p_number text) returns void
language plpgsql security definer set search_path = public as $$
declare meta jsonb := auth.jwt() -> 'user_metadata';
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception '이름을 입력하세요'; end if;
  insert into profiles (id, kakao_name, req_name, req_number)
  values (auth.uid(),
          coalesce(meta ->> 'name', meta ->> 'full_name', meta ->> 'nickname', meta ->> 'user_name', meta ->> 'preferred_username'),
          left(trim(p_name), 30), left(trim(coalesce(p_number, '')), 5))
  on conflict (id) do update
    set req_name = excluded.req_name, req_number = excluded.req_number,
        kakao_name = excluded.kakao_name, role = 'pending', updated_at = now()
    where profiles.role in ('pending', 'rejected');
end $$;

alter table profiles enable row level security;
revoke all on profiles from anon;
grant select, update, delete on profiles to authenticated;
drop policy if exists "own or officer read" on profiles;
drop policy if exists "officer update"      on profiles;
drop policy if exists "officer delete"      on profiles;
create policy "own or officer read" on profiles for select to authenticated using (id = auth.uid() or is_officer());
create policy "officer update"      on profiles for update to authenticated using (is_officer()) with check (is_officer());
create policy "officer delete"      on profiles for delete to authenticated using (is_officer());
-- 회원은 자기 role을 바꿀 수 없음 (update는 임원만, 신청은 request_join 함수로만)

-- ───────── 3) 일정·참석: 회원은 이 함수로만 접근 (club_data 직접 접근 불가) ─────────
-- 경기 일정·결과 + 참석자 이름. 회비·경기 기록 세부·용병 정보는 돌려주지 않음
create or replace function member_schedule() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_member text;
begin
  if not is_member() then raise exception '승인된 회원만 볼 수 있습니다'; end if;
  select member_id into v_member from profiles where id = auth.uid();
  return jsonb_build_object('me', v_member, 'matches', coalesce((
    with mem as (select m from club_data, jsonb_array_elements(data) m where key = 'members'),
         att as (select data from club_data where key = 'attendance')
    select jsonb_agg(jsonb_build_object(
      'id', g ->> 'id', 'date', g ->> 'date', 'time', g ->> 'time', 'end', g ->> 'end', 'meet', g ->> 'meet',
      'type', g ->> 'type', 'round', g ->> 'round', 'opponent', g ->> 'opponent', 'place', g ->> 'place',
      'uniform', g ->> 'uniform', 'status', g ->> 'status', 'result', g -> 'result',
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
    where key = 'matches'), '[]'::jsonb));
end $$;

-- 내 참석 응답. 경기 시작 시각(한국 시간)까지만, 취소된 경기는 불가
-- club_data.version을 올리므로 임원 앱과 동시에 고쳐도 서로 덮어쓰지 않음
create or replace function vote_attendance(p_match text, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare v_member text; g jsonb;
begin
  if p_status not in ('yes', 'maybe', 'no') then raise exception '잘못된 응답입니다'; end if;
  select member_id into v_member from profiles where id = auth.uid() and (role in ('member', 'officer'));
  if v_member is null then raise exception '명단과 연결된 회원만 응답할 수 있습니다'; end if;
  select m into g from club_data, jsonb_array_elements(data) m where key = 'matches' and m ->> 'id' = p_match;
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
   where key = 'attendance';
end $$;

-- ───────── 4) 공지 ─────────
create table if not exists notices (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  body       text not null default '',
  pinned     boolean not null default false,
  author     uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table notices enable row level security;
revoke all on notices from anon;
grant select, insert, update, delete on notices to authenticated;
drop policy if exists "members read"   on notices;
drop policy if exists "officers write" on notices;
create policy "members read"   on notices for select to authenticated using (is_member());
create policy "officers write" on notices for all    to authenticated using (is_officer()) with check (is_officer());

-- ───────── 5) 투표 ─────────
create table if not exists polls (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text not null default '',
  options     jsonb not null,                 -- ["선택지1", "선택지2", ...]
  multi       boolean not null default false, -- 복수 선택
  anonymous   boolean not null default false, -- 익명 (기본: 기명)
  closes_at   timestamptz,                    -- 마감 시각 (없으면 임원이 마감할 때까지)
  closed      boolean not null default false,
  author      uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create table if not exists poll_votes (
  poll_id    uuid not null references polls on delete cascade,
  user_id    uuid not null references auth.users on delete cascade,
  choices    int[] not null,
  updated_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);
alter table polls      enable row level security;
alter table poll_votes enable row level security;
revoke all on polls, poll_votes from anon;
grant select, insert, update, delete on polls to authenticated;
grant select on poll_votes to authenticated;
drop policy if exists "members read"   on polls;
drop policy if exists "officers write" on polls;
drop policy if exists "own read"       on poll_votes;
create policy "members read"   on polls      for select to authenticated using (is_member());
create policy "officers write" on polls      for all    to authenticated using (is_officer()) with check (is_officer());
create policy "own read"       on poll_votes for select to authenticated using (user_id = auth.uid());
-- 투표하기는 vote_poll 함수로만

-- 투표하기. 빈 배열이면 내 투표 취소
create or replace function vote_poll(p_poll uuid, p_choices int[]) returns void
language plpgsql security definer set search_path = public as $$
declare p polls; n int; c int;
begin
  if not is_member() then raise exception '승인된 회원만 투표할 수 있습니다'; end if;
  select * into p from polls where id = p_poll;
  if p.id is null then raise exception '투표를 찾을 수 없습니다'; end if;
  if p.closed or (p.closes_at is not null and now() >= p.closes_at) then raise exception '마감된 투표입니다'; end if;
  if coalesce(array_length(p_choices, 1), 0) = 0 then
    delete from poll_votes where poll_id = p_poll and user_id = auth.uid();
    return;
  end if;
  n := jsonb_array_length(p.options);
  if not p.multi and array_length(p_choices, 1) > 1 then raise exception '하나만 고를 수 있습니다'; end if;
  foreach c in array p_choices loop
    if c < 0 or c >= n then raise exception '잘못된 선택지입니다'; end if;
  end loop;
  insert into poll_votes (poll_id, user_id, choices) values (p_poll, auth.uid(), (select array_agg(distinct x order by x) from unnest(p_choices) x))
  on conflict (poll_id, user_id) do update set choices = excluded.choices, updated_at = now();
end $$;

-- 투표 목록 + 결과 + 내 선택. 기명 투표는 선택지별 이름, 익명은 숫자만
create or replace function poll_board() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_member() then raise exception '승인된 회원만 볼 수 있습니다'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id, 'title', p.title, 'description', p.description, 'options', p.options,
      'multi', p.multi, 'anonymous', p.anonymous, 'closes_at', p.closes_at, 'created_at', p.created_at,
      'closed', p.closed or (p.closes_at is not null and now() >= p.closes_at),
      'voters', (select count(*) from poll_votes v where v.poll_id = p.id),
      'mine', (select to_jsonb(v.choices) from poll_votes v where v.poll_id = p.id and v.user_id = auth.uid()),
      'results', (
        select jsonb_agg(jsonb_build_object(
          'count', (select count(*) from poll_votes v where v.poll_id = p.id and o.i - 1 = any (v.choices)),
          'names', case when p.anonymous then null else coalesce((
            select jsonb_agg(nm order by nm) from (
              select coalesce(member_name(pr.member_id), pr.req_name, pr.kakao_name, '임원') as nm
              from poll_votes v left join profiles pr on pr.id = v.user_id
              where v.poll_id = p.id and o.i - 1 = any (v.choices)) x), '[]'::jsonb) end
        ) order by o.i)
        from jsonb_array_elements(p.options) with ordinality o(opt, i))
    ) order by p.created_at desc)
    from polls p), '[]'::jsonb);
end $$;

-- ───────── 6) 푸시 알림 구독 (기기별) ─────────
create table if not exists push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null references auth.users on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
alter table push_subscriptions enable row level security;
revoke all on push_subscriptions from anon;
grant select, delete on push_subscriptions to authenticated;
drop policy if exists "own read"   on push_subscriptions;
drop policy if exists "own delete" on push_subscriptions;
create policy "own read"   on push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy "own delete" on push_subscriptions for delete to authenticated using (user_id = auth.uid());
-- 발송 함수(send-push)는 서버 키로 읽으므로 정책과 무관

create or replace function save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_member() then raise exception '승인된 회원만 알림을 받을 수 있습니다'; end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

-- ───────── 7) 함수 실행 권한: 로그인한 사람만 ─────────
-- member_name은 내부용 (다른 함수 안에서만 사용, 직접 호출 불가)
revoke execute on function member_name(text) from public, anon, authenticated;
revoke execute on function is_officer(), is_member(), my_role(), request_join(text, text),
  member_schedule(), vote_attendance(text, text), vote_poll(uuid, int[]), poll_board(), save_push(text, text, text)
  from public, anon;
grant execute on function is_officer(), is_member(), my_role(), request_join(text, text),
  member_schedule(), vote_attendance(text, text), vote_poll(uuid, int[]), poll_board(), save_push(text, text, text)
  to authenticated;

-- ───────── 8) 임원 본인을 명단과 연결 (내 정보 화면) ─────────
-- 가입 신청 없이 임원이 된 계정(아이디 계정과 합쳐진 카카오 계정 등)이 참석 투표를 할 수 있게
create or replace function link_me(p_member text) returns void
language plpgsql security definer set search_path = public as $$
declare meta jsonb := auth.jwt() -> 'user_metadata';
begin
  if not is_officer() then raise exception '임원만 사용할 수 있습니다'; end if;
  if member_name(p_member) is null then raise exception '명단에 없는 회원입니다'; end if;
  insert into profiles (id, kakao_name, req_name, member_id, role)
  values (auth.uid(), coalesce(meta ->> 'name', meta ->> 'full_name', meta ->> 'nickname'), member_name(p_member), p_member, 'officer')
  on conflict (id) do update set member_id = excluded.member_id, role = 'officer', updated_at = now();
end $$;
revoke execute on function link_me(text) from public, anon;
grant execute on function link_me(text) to authenticated;

-- ───────── 9) 알림 함수(send-push, 서버 키)가 읽을 수 있게 ─────────
grant select on club_data, profiles to service_role;
grant select, delete on push_subscriptions to service_role;
