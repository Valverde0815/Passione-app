-- 팀 분리 시험: 다른 팀 임원·로그인 안 한 사람이 파시오네 데이터를 볼 수 있는지 확인
-- Supabase 대시보드 → SQL Editor에 전체를 붙여넣고 Run → 아래 표의 '통과'가 모두 O 이면 정상
-- · 시험용 사람·팀을 잠깐 만들었다가 끝에서 전부 되돌립니다 (운영 데이터는 바뀌지 않음)
-- · 시험 대상 팀: 인스타 기능이 켜진 팀(파시오네)
create temp table if not exists team_isolation_test (n int, 누구 text, 항목 text, 기대 text, 결과 text, 통과 text);
truncate team_isolation_test;

do $t$
declare
  ua uuid := gen_random_uuid();   -- 시험용 사람: 시험팀 임원, 파시오네와는 무관
  tp uuid;                        -- 파시오네
  tt uuid;                        -- 시험팀
  res jsonb := '[]'::jsonb;
  cnt bigint;
  who text;
begin
  select id into tp from teams where insta;
  if tp is null then raise exception '인스타 기능이 켜진 팀이 없습니다.'; end if;

  begin  -- 이 안에서 한 일은 끝에서 일부러 오류를 내서 모두 되돌림
    insert into auth.users (id, aud, role, email)
      values (ua, 'authenticated', 'authenticated', 'isolation-test-' || ua || '@example.invalid');
    insert into teams (name, code) values ('분리 시험팀', 'TST-' || upper(substr(md5(ua::text), 1, 4))) returning id into tt;
    insert into team_members (team_id, user_id, role, member_id) values (tt, ua, 'officer', 'p01');
    insert into club_data (team_id, key, data) values (tt, 'matches', '[]');

    -- ── 1) 다른 팀 임원으로 로그인한 상태 ──
    who := '다른 팀 임원';
    perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';

    -- 대조군: 자기 팀 데이터는 보여야 시험이 제대로 된 것
    select count(*) into cnt from club_data where team_id = tt;
    res := res || jsonb_build_object('누구', who, '항목', '(대조) 내 팀 데이터 보기', '기대', '1줄', '결과', cnt || '줄', 'ok', cnt = 1);

    select count(*) into cnt from club_data where team_id = tp;
    res := res || jsonb_build_object('누구', who, '항목', '파시오네 일정·명단·회비 보기', '기대', '0줄', '결과', cnt || '줄', 'ok', cnt = 0);
    select count(*) into cnt from notices where team_id = tp;
    res := res || jsonb_build_object('누구', who, '항목', '파시오네 공지 보기', '기대', '0줄', '결과', cnt || '줄', 'ok', cnt = 0);
    select count(*) into cnt from team_members where team_id = tp;
    res := res || jsonb_build_object('누구', who, '항목', '파시오네 팀원 명단 보기', '기대', '0줄', '결과', cnt || '줄', 'ok', cnt = 0);
    select count(*) into cnt from teams where id = tp;
    res := res || jsonb_build_object('누구', who, '항목', '파시오네 팀 정보 보기', '기대', '0줄', '결과', cnt || '줄', 'ok', cnt = 0);

    update club_data set updated_at = updated_at where team_id = tp;
    get diagnostics cnt = row_count;
    res := res || jsonb_build_object('누구', who, '항목', '파시오네 데이터 고치기', '기대', '0줄', '결과', cnt || '줄', 'ok', cnt = 0);
    update teams set name = name where id = tp;
    get diagnostics cnt = row_count;
    res := res || jsonb_build_object('누구', who, '항목', '파시오네 팀 정보 고치기', '기대', '0줄', '결과', cnt || '줄', 'ok', cnt = 0);

    begin
      insert into notices (team_id, title, body) values (tp, '시험', '시험');
      res := res || jsonb_build_object('누구', who, '항목', '파시오네에 공지 쓰기', '기대', '막힘', '결과', '써짐', 'ok', false);
    exception when others then
      res := res || jsonb_build_object('누구', who, '항목', '파시오네에 공지 쓰기', '기대', '막힘', '결과', '막힘', 'ok', true);
    end;

    begin
      perform member_schedule(tp);
      res := res || jsonb_build_object('누구', who, '항목', '파시오네 일정 받기(member_schedule)', '기대', '막힘', '결과', '받아짐', 'ok', false);
    exception when others then
      res := res || jsonb_build_object('누구', who, '항목', '파시오네 일정 받기(member_schedule)', '기대', '막힘', '결과', '막힘', 'ok', true);
    end;
    begin
      perform team_stats(tp, to_char(now(), 'YYYY'));
      res := res || jsonb_build_object('누구', who, '항목', '파시오네 기록 받기(team_stats)', '기대', '막힘', '결과', '받아짐', 'ok', false);
    exception when others then
      res := res || jsonb_build_object('누구', who, '항목', '파시오네 기록 받기(team_stats)', '기대', '막힘', '결과', '막힘', 'ok', true);
    end;
    begin
      perform list_backups(tp);
      res := res || jsonb_build_object('누구', who, '항목', '파시오네 백업 목록', '기대', '막힘', '결과', '받아짐', 'ok', false);
    exception when others then
      res := res || jsonb_build_object('누구', who, '항목', '파시오네 백업 목록', '기대', '막힘', '결과', '막힘', 'ok', true);
    end;
    begin
      perform my_dues(tp);
      res := res || jsonb_build_object('누구', who, '항목', '파시오네 회비 받기(my_dues)', '기대', '막힘', '결과', '받아짐', 'ok', false);
    exception when others then
      res := res || jsonb_build_object('누구', who, '항목', '파시오네 회비 받기(my_dues)', '기대', '막힘', '결과', '막힘', 'ok', true);
    end;
    begin
      select count(*) into cnt from team_backups;
      res := res || jsonb_build_object('누구', who, '항목', '백업 테이블 직접 보기', '기대', '막힘', '결과', cnt || '줄 보임', 'ok', cnt = 0);
    exception when others then
      res := res || jsonb_build_object('누구', who, '항목', '백업 테이블 직접 보기', '기대', '막힘', '결과', '막힘', 'ok', true);
    end;
    if to_regclass('public.polls') is not null then
      begin
        execute 'select count(*) from polls' into cnt;
        res := res || jsonb_build_object('누구', who, '항목', '투표(polls) 보기', '기대', '0줄', '결과', cnt || '줄', 'ok', cnt = 0);
      exception when others then
        res := res || jsonb_build_object('누구', who, '항목', '투표(polls) 보기', '기대', '0줄', '결과', '막힘', 'ok', true);
      end;
    end if;
    if to_regclass('public.profiles') is not null then
      begin
        execute format('select count(*) from profiles where id <> %L', ua) into cnt;
        res := res || jsonb_build_object('누구', who, '항목', '다른 사람 프로필(profiles) 보기', '기대', '0줄', '결과', cnt || '줄', 'ok', cnt = 0);
      exception when others then
        res := res || jsonb_build_object('누구', who, '항목', '다른 사람 프로필(profiles) 보기', '기대', '0줄', '결과', '막힘', 'ok', true);
      end;
    end if;

    -- ── 2) 로그인 안 한 상태 ──
    who := '로그인 안 함';
    execute 'reset role';
    perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    execute 'set local role anon';
    begin
      select count(*) into cnt from club_data;
      res := res || jsonb_build_object('누구', who, '항목', '일정·명단·회비 보기', '기대', '막힘', '결과', cnt || '줄 보임', 'ok', cnt = 0);
    exception when others then
      res := res || jsonb_build_object('누구', who, '항목', '일정·명단·회비 보기', '기대', '막힘', '결과', '막힘', 'ok', true);
    end;
    begin
      select count(*) into cnt from notices;
      res := res || jsonb_build_object('누구', who, '항목', '공지 보기', '기대', '막힘', '결과', cnt || '줄 보임', 'ok', cnt = 0);
    exception when others then
      res := res || jsonb_build_object('누구', who, '항목', '공지 보기', '기대', '막힘', '결과', '막힘', 'ok', true);
    end;
    begin
      select count(*) into cnt from team_members;
      res := res || jsonb_build_object('누구', who, '항목', '팀원 명단 보기', '기대', '막힘', '결과', cnt || '줄 보임', 'ok', cnt = 0);
    exception when others then
      res := res || jsonb_build_object('누구', who, '항목', '팀원 명단 보기', '기대', '막힘', '결과', '막힘', 'ok', true);
    end;
    begin
      perform member_schedule(tp);
      res := res || jsonb_build_object('누구', who, '항목', '일정 받기(member_schedule)', '기대', '막힘', '결과', '받아짐', 'ok', false);
    exception when others then
      res := res || jsonb_build_object('누구', who, '항목', '일정 받기(member_schedule)', '기대', '막힘', '결과', '막힘', 'ok', true);
    end;

    raise exception 'isolation-test-undo';
  exception when others then
    if sqlerrm <> 'isolation-test-undo' then
      res := res || jsonb_build_object('누구', '-', '항목', '시험 진행 중 오류 (아래 결과 확인)', '기대', '-', '결과', sqlerrm, 'ok', false);
    end if;
  end;

  insert into team_isolation_test
  select o::int, e ->> '누구', e ->> '항목', e ->> '기대', e ->> '결과', case when (e ->> 'ok')::boolean then 'O' else 'X' end
  from jsonb_array_elements(res) with ordinality x(e, o);
end
$t$;

select n, 누구, 항목, 기대, 결과, 통과 from team_isolation_test order by n;
