-- 대전 상대 찾기 (매칭) — teams.sql 다음에 실행. 여러 번 실행해도 안전
-- · 팀 임원이 매칭글을 올리고, 다른 팀 임원이 신청 → 글 올린 팀이 수락하면
--   두 팀 일정에 경기가 자동으로 추가됨. 연락처는 수락된 두 팀끼리만 공개
-- · 모든 읽기/쓰기는 아래 함수로만 (테이블 직접 접근 없음)

create table if not exists match_posts (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references teams on delete cascade,
  author     uuid references auth.users on delete set null,
  date       date not null,
  time       text not null default '',        -- 'HH:MM'
  end_time   text not null default '',
  place      text not null default '',        -- 구장 (없으면 빈칸)
  has_field  boolean not null default true,   -- 구장 확보 여부
  region     text not null default '',        -- 지역 (예: 서울 강남)
  format     text not null default '축구',    -- 축구 / 풋살
  level      text not null default '무관',    -- 상 / 중 / 하 / 무관
  fee        text not null default '',        -- 비용 (예: 구장비 반반)
  memo       text not null default '',
  contact    text not null default '',        -- 수락된 상대에게만 공개
  kits       text not null default '',        -- 이번 경기 가능한 옷색
  home_kit   text not null default '',        -- 매칭 후 정한 옷색 (글 올린 팀)
  away_kit   text not null default '',        -- 매칭 후 정한 옷색 (신청한 팀)
  status     text not null default 'open' check (status in ('open', 'matched', 'closed')),
  matched_request uuid,
  created_at timestamptz not null default now()
);

create table if not exists match_requests (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references match_posts on delete cascade,
  team_id    uuid not null references teams on delete cascade,  -- 신청한 팀
  author     uuid references auth.users on delete set null,
  message    text not null default '',
  contact    text not null default '',        -- 수락되면 글 올린 팀에게 공개
  status     text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (post_id, team_id)
);

alter table match_posts    enable row level security;
alter table match_requests enable row level security;
revoke all on match_posts, match_requests from anon, authenticated;  -- 함수로만
grant select on match_posts, match_requests to service_role;          -- 알림 함수용

-- 경기 하나를 팀 일정(club_data.matches)에 추가
create or replace function add_match_to_team(p_team uuid, p_post match_posts, p_opponent text) returns text
language plpgsql security definer set search_path = public as $$
declare mid text := 'MX-' || to_char(p_post.date, 'YYYYMMDD') || '-' || substr(md5(random()::text), 1, 4);
begin
  update club_data
     set data = data || jsonb_build_array(jsonb_build_object(
           'id', mid, 'date', to_char(p_post.date, 'YYYY-MM-DD'), 'time', p_post.time, 'end', p_post.end_time,
           'meet', '', 'type', '친선', 'round', '', 'opponent', p_opponent,
           'place', case when p_post.place <> '' then p_post.place else p_post.region end,
           'region', p_post.region,
           'uniform', '', 'status', 'planned', 'matchPost', p_post.id)),
         version = version + 1, updated_at = now()
   where team_id = p_team and key = 'matches';
  return mid;
end $$;

-- 매칭 게시판: 모집 중인 다른 팀 글 + 우리 팀 글(신청 목록 포함) + 우리 팀이 한 신청
create or replace function match_board(p_team uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_team_officer(p_team) then raise exception '팀 임원만 볼 수 있습니다'; end if;
  return jsonb_build_object(
    'open', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'team', t.name, 'team_region', t.region, 'team_kits', to_jsonb(t.kits), 'kits', p.kits, 'date', p.date, 'time', p.time, 'end_time', p.end_time,
        'place', p.place, 'has_field', p.has_field, 'region', p.region, 'format', p.format,
        'level', p.level, 'fee', p.fee, 'memo', p.memo, 'created_at', p.created_at,
        'requests', (select count(*) from match_requests r where r.post_id = p.id and r.status = 'pending'),
        'mine', (select jsonb_build_object('id', r.id, 'status', r.status, 'message', r.message)
                 from match_requests r where r.post_id = p.id and r.team_id = p_team)
      ) order by p.date, p.time)
      from match_posts p join teams t on t.id = p.team_id
      where p.status = 'open' and p.team_id <> p_team and p.date >= (now() at time zone 'Asia/Seoul')::date), '[]'::jsonb),
    'ours', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'date', p.date, 'time', p.time, 'end_time', p.end_time, 'place', p.place,
        'has_field', p.has_field, 'region', p.region, 'format', p.format, 'level', p.level,
        'fee', p.fee, 'memo', p.memo, 'contact', p.contact, 'status', p.status, 'kits', p.kits,
        'requests', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', r.id, 'team', rt.name, 'team_region', rt.region, 'team_kits', to_jsonb(rt.kits), 'message', r.message, 'status', r.status, 'created_at', r.created_at,
            'contact', case when r.status = 'accepted' then r.contact end
          ) order by r.created_at)
          from match_requests r join teams rt on rt.id = r.team_id
          where r.post_id = p.id and r.status <> 'cancelled'), '[]'::jsonb)
      ) order by p.date desc)
      from match_posts p
      where p.team_id = p_team and p.date >= (now() at time zone 'Asia/Seoul')::date - 30), '[]'::jsonb),
    'applied', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'status', r.status, 'message', r.message, 'team', t.name, 'kits', p.kits,
        'date', p.date, 'time', p.time, 'place', p.place, 'region', p.region, 'format', p.format,
        'contact', case when r.status = 'accepted' then p.contact end
      ) order by p.date desc)
      from match_requests r join match_posts p on p.id = r.post_id join teams t on t.id = p.team_id
      where r.team_id = p_team and r.status <> 'cancelled'
        and p.date >= (now() at time zone 'Asia/Seoul')::date - 30), '[]'::jsonb));
end $$;

-- 매칭글 올리기 (p 예: {"date":"2026-12-20","time":"08:00","end_time":"10:00","place":"...","has_field":true,
--   "region":"서울 강남","format":"축구","level":"중","fee":"구장비 반반","memo":"...","contact":"010-..."})
create or replace function create_match_post(p_team uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not is_team_officer(p_team) then raise exception '팀 임원만 올릴 수 있습니다'; end if;
  if (p ->> 'date')::date < (now() at time zone 'Asia/Seoul')::date then raise exception '지난 날짜입니다'; end if;
  if (select count(*) from match_posts where team_id = p_team and status = 'open') >= 10 then
    raise exception '모집 중인 글은 팀당 10개까지입니다';
  end if;
  insert into match_posts (team_id, author, date, time, end_time, place, has_field, region, format, level, fee, memo, contact, kits)
  values (p_team, auth.uid(), (p ->> 'date')::date, left(coalesce(p ->> 'time', ''), 5), left(coalesce(p ->> 'end_time', ''), 5),
          left(coalesce(p ->> 'place', ''), 60), coalesce((p ->> 'has_field')::boolean, true), left(coalesce(p ->> 'region', ''), 30),
          left(coalesce(p ->> 'format', '축구'), 10), left(coalesce(p ->> 'level', '무관'), 10), left(coalesce(p ->> 'fee', ''), 60),
          left(coalesce(p ->> 'memo', ''), 500), left(coalesce(p ->> 'contact', ''), 60), left(coalesce(p ->> 'kits', ''), 60))
  returning match_posts.id into v_id;
  return v_id;
end $$;

-- 매칭글 내리기 (모집 중일 때만)
create or replace function close_match_post(p_team uuid, p_post uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_team_officer(p_team) then raise exception '팀 임원만 할 수 있습니다'; end if;
  update match_posts set status = 'closed' where id = p_post and team_id = p_team and status = 'open';
  update match_requests set status = 'declined' where post_id = p_post and status = 'pending';
end $$;

-- 신청하기 / 다시 신청하기
create or replace function request_match(p_team uuid, p_post uuid, p_message text, p_contact text) returns uuid
language plpgsql security definer set search_path = public as $$
declare p match_posts; rid uuid;
begin
  if not is_team_officer(p_team) then raise exception '팀 임원만 신청할 수 있습니다'; end if;
  select * into p from match_posts where id = p_post;
  if p.id is null or p.status <> 'open' then raise exception '모집이 끝난 글입니다'; end if;
  if p.team_id = p_team then raise exception '우리 팀 글에는 신청할 수 없습니다'; end if;
  insert into match_requests (post_id, team_id, author, message, contact)
  values (p_post, p_team, auth.uid(), left(coalesce(p_message, ''), 300), left(coalesce(p_contact, ''), 60))
  on conflict (post_id, team_id) do update
    set message = excluded.message, contact = excluded.contact, status = 'pending', author = excluded.author, created_at = now()
    where match_requests.status in ('pending', 'cancelled', 'declined')
  returning id into rid;
  if rid is null then raise exception '이미 처리된 신청입니다'; end if;
  return rid;
end $$;

-- 신청 취소
create or replace function cancel_match_request(p_team uuid, p_request uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_team_officer(p_team) then raise exception '팀 임원만 할 수 있습니다'; end if;
  update match_requests set status = 'cancelled' where id = p_request and team_id = p_team and status = 'pending';
end $$;

-- 수락 / 거절 (글 올린 팀 임원). 수락 → 두 팀 일정에 경기 추가, 나머지 신청은 거절
create or replace function decide_match_request(p_team uuid, p_request uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r match_requests; p match_posts; home text; away text; m1 text; m2 text;
begin
  if not is_team_officer(p_team) then raise exception '팀 임원만 할 수 있습니다'; end if;
  select * into r from match_requests where id = p_request for update;
  select * into p from match_posts where id = r.post_id for update;
  if p.id is null or p.team_id <> p_team then raise exception '우리 팀 글의 신청이 아닙니다'; end if;
  if r.status <> 'pending' then raise exception '이미 처리된 신청입니다'; end if;

  if not p_accept then
    update match_requests set status = 'declined' where id = p_request;
    return jsonb_build_object('accepted', false);
  end if;

  if p.status <> 'open' then raise exception '이미 매칭이 끝난 글입니다'; end if;
  select name into home from teams where id = p.team_id;
  select name into away from teams where id = r.team_id;
  update match_requests set status = 'accepted' where id = p_request;
  update match_requests set status = 'declined' where post_id = p.id and id <> p_request and status = 'pending';
  update match_posts set status = 'matched', matched_request = p_request where id = p.id;
  m1 := add_match_to_team(p.team_id, p, away);
  m2 := add_match_to_team(r.team_id, p, home);
  return jsonb_build_object('accepted', true, 'home_match', m1, 'away_match', m2, 'away_team', r.team_id);
end $$;

revoke execute on function add_match_to_team(uuid, match_posts, text) from public, anon, authenticated;
revoke execute on function match_board(uuid), create_match_post(uuid, jsonb), close_match_post(uuid, uuid),
  request_match(uuid, uuid, text, text), cancel_match_request(uuid, uuid), decide_match_request(uuid, uuid, boolean)
  from public, anon;
grant execute on function match_board(uuid), create_match_post(uuid, jsonb), close_match_post(uuid, uuid),
  request_match(uuid, uuid, text, text), cancel_match_request(uuid, uuid), decide_match_request(uuid, uuid, boolean)
  to authenticated;

-- 팀 일정 속 매칭 경기(matchPost = 글 id)의 한 칸 바꾸기 (내부용)
create or replace function set_match_field(p_team uuid, p_post uuid, p_field text, p_value text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update club_data
     set data = coalesce((select jsonb_agg(case when m ->> 'matchPost' = p_post::text
                                                then m || jsonb_build_object(p_field, p_value) else m end order by ord)
                          from jsonb_array_elements(data) with ordinality e(m, ord)), '[]'::jsonb),
         version = version + 1, updated_at = now()
   where team_id = p_team and key = 'matches';
end $$;

-- 매칭된 경기의 우리 팀 옷색 정하기 → 우리 일정엔 uniform, 상대 일정엔 oppUniform
create or replace function set_match_kit(p_team uuid, p_post uuid, p_kit text) returns void
language plpgsql security definer set search_path = public as $$
declare p match_posts; other uuid; k text := left(trim(coalesce(p_kit, '')), 15);
begin
  if not is_team_officer(p_team) then raise exception '팀 임원만 정할 수 있습니다'; end if;
  select * into p from match_posts where id = p_post;
  if p.id is null or p.status <> 'matched' then raise exception '매칭된 경기가 아닙니다'; end if;
  select team_id into other from match_requests where id = p.matched_request;
  if p_team = p.team_id then
    update match_posts set home_kit = k where id = p_post;
  elsif p_team = other then
    update match_posts set away_kit = k where id = p_post;
    other := p.team_id;
  else
    raise exception '이 경기의 팀이 아닙니다';
  end if;
  perform set_match_field(p_team, p_post, 'uniform', k);
  perform set_match_field(other, p_post, 'oppUniform', k);
end $$;

revoke execute on function set_match_field(uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function set_match_kit(uuid, uuid, text) from public, anon;
grant execute on function set_match_kit(uuid, uuid, text) to authenticated;
