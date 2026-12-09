-- 데이터 백업 · 기록/순위 · 내 회비 · 날씨용 지역 (kits.sql 다음에 실행. 여러 번 실행해도 안전)

-- ───────── 1) 데이터 백업 ─────────
-- 매일 새벽 3시(한국) 팀별 자동 백업(바뀐 게 있을 때만), 30일 보관. 임원은 지금 백업 · 내려받기 · 되돌리기
create table if not exists team_backups (
  id         bigserial primary key,
  team_id    uuid not null references teams(id) on delete cascade,
  created_at timestamptz not null default now(),
  kind       text not null check (kind in ('auto', 'manual', 'before_restore')),
  data       jsonb not null,
  hash       text not null
);
create index if not exists team_backups_team on team_backups (team_id, created_at desc);
alter table team_backups enable row level security;
revoke all on team_backups from anon, authenticated;   -- 아래 함수로만

-- 팀 데이터 전체 (일정·출석·명단·회비 + 공지 + 팀 정보)
create or replace function snapshot_team(p_team uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'club_data', coalesce((select jsonb_object_agg(key, data) from club_data where team_id = p_team), '{}'::jsonb),
    'notices', coalesce((select jsonb_agg(to_jsonb(n) - 'team_id' - 'author' order by n.created_at)
                         from notices n where n.team_id = p_team), '[]'::jsonb),
    'team', (select jsonb_build_object('name', name, 'color', color, 'region', region, 'kits', to_jsonb(kits))
             from teams where id = p_team));
$$;

create or replace function take_backup(p_team uuid, p_kind text) returns bigint
language plpgsql security definer set search_path = public as $$
declare s jsonb := snapshot_team(p_team); h text := md5(s::text); v bigint;
begin
  -- 자동 백업은 마지막 백업과 같으면 건너뜀
  if p_kind = 'auto' and h = (select hash from team_backups where team_id = p_team order by id desc limit 1) then
    return null;
  end if;
  insert into team_backups (team_id, kind, data, hash) values (p_team, p_kind, s, h) returning id into v;
  return v;
end $$;

create or replace function backup_all() returns void
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  for t in select id from teams loop perform take_backup(t, 'auto'); end loop;
  -- 30일 지난 백업 정리 (팀마다 가장 최근 것 하나는 항상 남김)
  delete from team_backups b where created_at < now() - interval '30 days'
     and id <> (select max(id) from team_backups x where x.team_id = b.team_id);
end $$;

create or replace function list_backups(p_team uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_team_officer(p_team) then raise exception '팀 임원만 볼 수 있습니다'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', id, 'created_at', created_at, 'kind', kind, 'size', octet_length(data::text),
      'matches', jsonb_array_length(coalesce(data -> 'club_data' -> 'matches', '[]'::jsonb)),
      'members', jsonb_array_length(coalesce(data -> 'club_data' -> 'members', '[]'::jsonb))) order by id desc)
    from team_backups where team_id = p_team), '[]'::jsonb);
end $$;

create or replace function backup_now(p_team uuid) returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if not is_team_officer(p_team) then raise exception '팀 임원만 백업할 수 있습니다'; end if;
  if (select count(*) from team_backups where team_id = p_team and kind = 'manual'
        and created_at > now() - interval '1 hour') >= 10 then
    raise exception '백업은 1시간에 10번까지 할 수 있습니다';
  end if;
  return take_backup(p_team, 'manual');
end $$;

create or replace function get_backup(p_team uuid, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d jsonb;
begin
  if not is_team_officer(p_team) then raise exception '팀 임원만 내려받을 수 있습니다'; end if;
  select data into d from team_backups where id = p_id and team_id = p_team;
  if d is null then raise exception '백업을 찾을 수 없습니다'; end if;
  return d;
end $$;

-- 되돌리기: 일정·출석·명단·회비(club_data)를 그 시점으로. 되돌리기 직전 상태도 백업해 둠 → 다시 되돌릴 수 있음
create or replace function restore_backup(p_team uuid, p_id bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare d jsonb; k text; v jsonb; before bigint;
begin
  if not is_team_officer(p_team) then raise exception '팀 임원만 되돌릴 수 있습니다'; end if;
  select data -> 'club_data' into d from team_backups where id = p_id and team_id = p_team;
  if d is null then raise exception '백업을 찾을 수 없습니다'; end if;
  before := take_backup(p_team, 'before_restore');
  for k, v in select * from jsonb_each(d) loop
    insert into club_data (team_id, key, data) values (p_team, k, v)
    on conflict (team_id, key) do update set data = excluded.data, version = club_data.version + 1, updated_at = now();
  end loop;
  return before;
end $$;

-- 매일 18:00 UTC = 새벽 3시(한국)
select cron.unschedule(jobid) from cron.job where jobname = 'team-backups';
select cron.schedule('team-backups', '0 18 * * *', 'select backup_all()');

-- ───────── 2) 기록 · 순위 (회원 모두) ─────────
-- 출석 = 참석 응답 또는 라인업(선발·교체)에 든 지난 경기. 출전 = 라인업. 득점·도움·MOM = 경기 기록
create or replace function team_stats(p_team uuid, p_year text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_member text; v_today text := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD');
begin
  if not is_team_member(p_team) then raise exception '승인된 회원만 볼 수 있습니다'; end if;
  select member_id into v_member from team_members where team_id = p_team and user_id = auth.uid();
  return (
    with mem as (select m from club_data, jsonb_array_elements(data) m where team_id = p_team and key = 'members'),
         att as (select coalesce((select data from club_data where team_id = p_team and key = 'attendance'), '{}'::jsonb) as data),
         allg as (select g from club_data, jsonb_array_elements(data) g
                  where team_id = p_team and key = 'matches' and g ->> 'date' < v_today
                    and coalesce(g ->> 'status', '') <> 'cancelled'),
         games as (select g from allg where left(g ->> 'date', 4) = p_year),
         lineup as (select g ->> 'id' as gid, x ->> 'm' as mid from games,
                      jsonb_array_elements(coalesce(g -> 'record' -> 'starters', '[]'::jsonb) || coalesce(g -> 'record' -> 'subs', '[]'::jsonb)) x
                    where jsonb_typeof(x) = 'object' and x ? 'm'),
         yes as (select g ->> 'id' as gid, a.key as mid from games cross join att
                   cross join lateral jsonb_each_text(case when jsonb_typeof(att.data -> (g ->> 'id')) = 'object'
                                                           then att.data -> (g ->> 'id') else '{}'::jsonb end) a
                 where a.value = 'yes'),
         present as (select gid, mid from lineup union select gid, mid from yes),
         goals as (select x -> 'scorer' ->> 'm' as scorer, x -> 'assist' ->> 'm' as assist from games,
                     jsonb_array_elements(coalesce(g -> 'record' -> 'goals', '[]'::jsonb)) x
                   where jsonb_typeof(x) = 'object'),
         moms as (select g -> 'record' -> 'mom' ->> 'm' as mid from games where jsonb_typeof(g -> 'record' -> 'mom') = 'object'),
         stats as (
           select m ->> 'id' as id, m ->> 'name' as name, m ->> 'number' as number,
                  coalesce(m ->> 'left', '') not in ('', 'false') as gone,
                  (select count(distinct gid) from present p where p.mid = m ->> 'id') as attended,
                  (select count(distinct gid) from lineup l where l.mid = m ->> 'id') as apps,
                  (select count(*) from goals where scorer = m ->> 'id') as goals,
                  (select count(*) from goals where assist = m ->> 'id') as assists,
                  (select count(*) from moms where mid = m ->> 'id') as mom
           from mem)
    select jsonb_build_object(
      'me', v_member, 'year', p_year,
      'years', coalesce((select jsonb_agg(y order by y desc) from (select distinct left(g ->> 'date', 4) as y from allg) ys), '[]'::jsonb),
      'games', (select count(*) from games),
      'recorded', (select count(distinct gid) from lineup),
      'players', coalesce((select jsonb_agg(jsonb_build_object(
          'id', id, 'name', name, 'number', number, 'attended', attended, 'apps', apps,
          'goals', goals, 'assists', assists, 'mom', mom) order by goals desc, attended desc, name)
        from stats where not gone or attended + goals + assists + mom > 0), '[]'::jsonb)));
end $$;

-- ───────── 3) 내 회비 (회비 알림을 눌렀을 때 내 정보에서 보임) ─────────
create or replace function my_dues(p_team uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_member text; d jsonb; y text := to_char(now() at time zone 'Asia/Seoul', 'YYYY');
begin
  if not is_team_member(p_team) then raise exception '승인된 회원만 볼 수 있습니다'; end if;
  select member_id into v_member from team_members where team_id = p_team and user_id = auth.uid();
  select data into d from club_data where team_id = p_team and key = 'dues';
  if v_member is null or d is null or (coalesce(d ->> 'amount', '') in ('', '0') and coalesce(d ->> 'account', '') = '') then
    return null;
  end if;
  return jsonb_build_object(
    'year', y, 'amount', d -> 'amount', 'deadline', d ->> 'deadline', 'account', d ->> 'account',
    'status', coalesce(d -> 'years' -> y -> v_member ->> 'status', 'unpaid'));
end $$;

-- ───────── 4) 날씨: 매칭 경기에 지역 저장, 회원 일정에 지역 전달 ─────────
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

-- ───────── 5) 실행 권한 ─────────
revoke execute on function snapshot_team(uuid), take_backup(uuid, text), backup_all() from public, anon, authenticated;
revoke execute on function list_backups(uuid), backup_now(uuid), get_backup(uuid, bigint), restore_backup(uuid, bigint),
  team_stats(uuid, text), my_dues(uuid) from public, anon;
grant execute on function list_backups(uuid), backup_now(uuid), get_backup(uuid, bigint), restore_backup(uuid, bigint),
  team_stats(uuid, text), my_dues(uuid) to authenticated;

-- 첫 백업 바로 만들기
select backup_all();
