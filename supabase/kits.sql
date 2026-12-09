-- 유니폼 색 · 연고지 (teams.sql, matching.sql 다음에 실행. 여러 번 실행해도 안전)
alter table teams       add column if not exists region   text   not null default '';
alter table teams       add column if not exists kits     text[] not null default '{}';
alter table match_posts add column if not exists kits     text   not null default '';
alter table match_posts add column if not exists home_kit text   not null default '';
alter table match_posts add column if not exists away_kit text   not null default '';

drop function if exists create_team(text, text, text);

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

revoke execute on function create_team(text, text, text, text, text[]) from public, anon;
grant execute on function create_team(text, text, text, text, text[]) to authenticated;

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
