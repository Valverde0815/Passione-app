-- 경기 장소 좌표(geo)를 회원 일정에도 전달 → 장소 기준 날씨 (extras.sql 다음에 실행. 여러 번 실행해도 안전)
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
