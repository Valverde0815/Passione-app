// 푸시 알림 (Supabase Edge Function: send-push). 보낸 알림은 notifications 표에도 저장 (앱 🔔 내역)
//
// action (팀 단위. 알림 제목 앞에 [팀 이름])
//   custom    임원이 직접 보내는 알림 → 그 팀 승인된 회원 전체      (그 팀 임원 로그인 + team_id)
//   new_match 새 일정 등록 → 그 경기에 아직 응답 안 한 회원          (그 팀 임원 로그인 + team_id)
//   nightly   매일 밤 10시 (pg_cron) → 모든 팀: 다가오는 경기 미응답자 + 내일 경기 '미정'인 사람
//   match_request  매칭 신청 → 글 올린 팀 임원들                        (신청한 팀 임원 + team_id, request_id)
//   match_decided  수락/거절 → 신청한 팀 임원들, 수락이면 두 팀 회원에게 새 일정 알림 (글 올린 팀 임원 + team_id, request_id)
//   dues_remind    총무가 고른 미납 회원에게 회비 안내 (그 팀 임원 + team_id, year, member_ids)
//   place_search   (알림 아님) 경기 장소 이름 → 카카오 장소 검색 결과 좌표 (그 팀 임원 + team_id, query, near)
//             (헤더 x-cron-secret 이 Secrets의 CRON_SECRET 과 같아야 함)
//
// 필요한 Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, CRON_SECRET  (값: private/ 폴더)
//                 KAKAO_REST_KEY (카카오 REST API 키, 장소 검색용)
// SUPABASE_URL · SUPABASE_ANON_KEY · SUPABASE_SERVICE_ROLE_KEY 는 Supabase가 자동으로 넣어 줌
import webpush from 'npm:web-push@3.6.7';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Match = { id: string; date: string; time?: string; type?: string; opponent?: string; place?: string; status?: string };
type Payload = { title: string; body: string; url: string; tag?: string; team?: string };

// ── 경기 날짜·시간 (한국 시간) ──
const KST = 9 * 3600e3;
const kstDate = (t = Date.now()) => new Date(t + KST).toISOString().slice(0, 10);
const started = (m: Match) => Date.now() >= Date.parse(`${m.date}T${m.time || '23:59'}:00+09:00`);
const open = (m: Match) => m.status !== 'cancelled' && !started(m);
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const label = (m: Match) => {
  const d = new Date(`${m.date}T00:00:00+09:00`);
  const day = `${+m.date.slice(5, 7)}/${+m.date.slice(8, 10)}(${WEEK[new Date(d.getTime() + KST).getUTCDay()]})`;
  return `${day}${m.time ? ` ${m.time}` : ''} ${m.type === '자체전' ? '자체전' : `vs ${m.opponent || '상대 미정'}`}`;
};

// ── 데이터 (팀 하나) ──
async function load(admin: SupabaseClient, team: string) {
  const { data: rows, error } = await admin.from('club_data').select('key, data')
    .eq('team_id', team).in('key', ['matches', 'attendance', 'members']);
  if (error) throw error;
  const d = Object.fromEntries((rows ?? []).map((r) => [r.key, r.data]));
  const matches: Match[] = d.matches ?? [];
  const attendance: Record<string, Record<string, string>> = d.attendance ?? {};
  const left = new Set((d.members ?? []).filter((m: { left?: boolean }) => m.left).map((m: { id: string }) => m.id));
  const { data: tm } = await admin.from('team_members').select('user_id, member_id, role')
    .eq('team_id', team).in('role', ['member', 'officer']);
  const profiles = (tm ?? []).map((p) => ({ id: p.user_id, member_id: p.member_id, role: p.role }));
  // 명단과 연결된 현재 회원 (탈퇴자 제외)
  const people = profiles.filter((p) => p.member_id && !left.has(p.member_id));
  return { matches, attendance, profiles, people };
}

// 알림 내역 저장 (앱 위쪽 🔔). 알림을 꺼 둔 사람도 남김
async function record(admin: SupabaseClient, outbox: Map<string, Payload[]>) {
  const rows = [...outbox].flatMap(([user, ps]) => ps.map((p) => ({
    user_id: user, team_id: p.team ?? null, title: p.title, body: p.body, url: p.url, tag: p.tag ?? null,
  })));
  // 같은 tag의 예전 알림은 새 것으로 바꿈 (매일 밤 미응답 알림이 쌓이지 않게)
  const byTag = new Map<string, string[]>();
  rows.forEach((r) => r.tag && byTag.set(r.tag, [...(byTag.get(r.tag) ?? []), r.user_id]));
  for (const [tag, users] of byTag) await admin.from('notifications').delete().eq('tag', tag).in('user_id', users);
  const { error } = await admin.from('notifications').insert(rows);
  if (error) console.error('notifications insert', error.message);
  await admin.from('notifications').delete().lt('created_at', new Date(Date.now() - 60 * 864e5).toISOString());
}

// userId → 보낼 알림들
async function deliver(admin: SupabaseClient, outbox: Map<string, Payload[]>) {
  if (!outbox.size) return { users: 0, sent: 0 };
  await record(admin, outbox).catch((e) => console.error('record', e));
  const { data: subs, error } = await admin.from('push_subscriptions')
    .select('endpoint, p256dh, auth, user_id').in('user_id', [...outbox.keys()]);
  if (error) throw error;
  let sent = 0;
  const gone: string[] = [];
  await Promise.all((subs ?? []).map(async (s) => {
    for (const p of outbox.get(s.user_id) ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(p), { TTL: 60 * 60 * 12 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) { gone.push(s.endpoint); break; } // 앱 삭제·알림 해제된 기기
        console.error('push failed', code, (e as Error).message);
      }
    }
  }));
  if (gone.length) await admin.from('push_subscriptions').delete().in('endpoint', gone);
  return { users: new Set((subs ?? []).map((s) => s.user_id)).size, sent, removed: gone.length };
}

const addTo = (outbox: Map<string, Payload[]>, user: string, p: Payload) =>
  outbox.set(user, [...(outbox.get(user) ?? []), p]);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const pub = Deno.env.get('VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return json({ error: 'VAPID 키가 Secrets에 없습니다.' }, 500);
  webpush.setVapidDetails('https://valverde0815.github.io/Passione-app/', pub, priv);

  const input = await req.json().catch(() => ({}));
  const action = String(input.action ?? 'custom');

  const team = String(input.team_id ?? '');

  // ── 권한 확인 ──
  if (action === 'nightly') {
    const secret = Deno.env.get('CRON_SECRET');
    if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'forbidden' }, 403);
  } else {
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: isOfficer, error } = team
      ? await asUser.rpc('is_team_officer', { p_team: team })
      : { data: false, error: null };
    if (error || !isOfficer) return json({ error: '이 팀의 임원만 알림을 보낼 수 있습니다.' }, 403);
  }

  if (action === 'place_search') return placeSearch(input);
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  if (action === 'match_request' || action === 'match_decided') {
    try { return json({ action, ...(await matching(admin, action, team, String(input.request_id ?? ''))) }); }
    catch (e) { console.error(e); return json({ error: (e as Error).message }, 500); }
  }
  try {
    const outbox = new Map<string, Payload[]>();
    const extra: Record<string, unknown> = {};
    const { data: teamRows } = action === 'nightly'
      ? await admin.from('teams').select('id, name')
      : await admin.from('teams').select('id, name').eq('id', team);
    if (!teamRows?.length) return json({ error: '팀을 찾을 수 없습니다.' }, 404);

    for (const t of teamRows) {
    const { matches, attendance, profiles, people } = await load(admin, t.id);
    const answered = (m: Match, memberId: string) => !!attendance[m.id]?.[memberId];
    // 여러 팀에 속한 사람을 위해 제목 앞에 [팀 이름], 누르면 그 팀 화면으로
    const add = (o: Map<string, Payload[]>, user: string, p: Payload) =>
      addTo(o, user, { ...p, title: `[${t.name}] ${p.title}`, url: `?team=${t.id}${p.url}`, tag: p.tag && `${t.id}-${p.tag}`, team: t.id });

    if (action === 'custom') {
      const title = String(input.title ?? '').trim().slice(0, 100);
      if (!title) return json({ error: '제목이 없습니다.' }, 400);
      const p = { title, body: String(input.body ?? '').slice(0, 300), url: String(input.url ?? '#/notices') };
      profiles.forEach((u) => add(outbox, u.id, p));
    } else if (action === 'new_match') {
      const m = matches.find((x) => x.id === input.match_id);
      if (!m) return json({ error: '경기를 찾을 수 없습니다. 저장된 뒤 다시 시도해 주세요.' }, 404);
      if (open(m)) {
        const p = {
          title: `📅 새 일정: ${label(m)}`,
          body: `${m.place ? `📍 ${m.place}\n` : ''}참석 여부를 알려 주세요!`,
          url: '#/schedule', tag: `match-${m.id}`,
        };
        people.filter((u) => !answered(m, u.member_id)).forEach((u) => add(outbox, u.id, p));
      }
    } else if (action === 'nightly') {
      const upcoming = matches.filter(open).sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
      const tomorrow = kstDate(Date.now() + 24 * 3600e3);
      for (const u of people) {
        // 1) 아직 응답 안 한 경기
        const missing = upcoming.filter((m) => !answered(m, u.member_id));
        if (missing.length) {
          add(outbox, u.id, {
            title: '🗳️ 참석 여부를 알려 주세요',
            body: missing.length === 1 ? `${label(missing[0])}` : `${label(missing[0])} 외 ${missing.length - 1}경기`,
            url: '#/schedule', tag: 'unanswered',
          });
        }
        // 2) 내일 경기를 '미정'으로 둔 경우
        upcoming.filter((m) => m.date === tomorrow && attendance[m.id]?.[u.member_id] === 'maybe').forEach((m) =>
          add(outbox, u.id, {
            title: '🤔 내일 경기, 참석 여부를 확정해 주세요',
            body: `${label(m)} — 지금 '미정'으로 되어 있어요`,
            url: '#/schedule', tag: `maybe-${m.id}`,
          }));
      }
    } else if (action === 'dues_remind') {
      const ids = new Set((Array.isArray(input.member_ids) ? input.member_ids : []).map(String));
      if (!ids.size) return json({ error: '알림 받을 회원을 골라 주세요.' }, 400);
      const year = /^\d{4}$/.test(String(input.year)) ? String(input.year) : kstDate().slice(0, 4);
      const { data: row } = await admin.from('club_data').select('data').eq('team_id', t.id).eq('key', 'dues').maybeSingle();
      const dues = row?.data ?? {};
      const paid = dues.years?.[year] ?? {}; // 납부 완료·면제는 빼고 보냄
      const deadline = /^\d{4}-\d{2}-\d{2}$/.test(dues.deadline ?? '') ? `${+dues.deadline.slice(5, 7)}월 ${+dues.deadline.slice(8, 10)}일까지` : '';
      const info = [dues.amount ? `${Number(dues.amount).toLocaleString('ko-KR')}원` : '', deadline].filter(Boolean).join(' · ');
      const p = {
        title: `💰 ${year}년 회비 납부 안내`,
        body: [info, dues.account ? `입금: ${dues.account}` : '', '이미 내셨다면 총무에게 알려 주세요 🙏'].filter(Boolean).join('\n'),
        url: '#/me', tag: `dues-${year}`,
      };
      const targets = people.filter((u) => ids.has(u.member_id) && !paid[u.member_id]);
      targets.forEach((u) => add(outbox, u.id, p));
      extra.linked = targets.length; // 고른 사람 중 앱에 가입·명단 연결된 사람
    } else {
      return json({ error: `알 수 없는 action: ${action}` }, 400);
    }
    }

    return json({ action, ...extra, ...(await deliver(admin, outbox)) });
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
});

// ── 매칭 알림 ──
async function matching(admin: SupabaseClient, action: string, team: string, requestId: string) {
  const { data: r } = await admin.from('match_requests').select('id, post_id, team_id, status').eq('id', requestId).single();
  if (!r) throw new Error('신청을 찾을 수 없습니다.');
  const { data: p } = await admin.from('match_posts').select('*').eq('id', r.post_id).single();
  if (!p) throw new Error('매칭글을 찾을 수 없습니다.');
  // 요청한 사람이 해당 쪽 팀의 임원인지(위에서 is_team_officer로 확인한 team)와 맞는지
  if (action === 'match_request' && r.team_id !== team) throw new Error('forbidden');
  if (action === 'match_decided' && p.team_id !== team) throw new Error('forbidden');

  const { data: teams } = await admin.from('teams').select('id, name').in('id', [p.team_id, r.team_id]);
  const nameOf = (id: string) => teams?.find((t) => t.id === id)?.name ?? '상대 팀';
  const when = label({ id: '', date: p.date, time: p.time, type: '친선', opponent: '' }).replace(/ vs .*$/, '');
  const outbox = new Map<string, Payload[]>();
  const officersOf = async (id: string) =>
    ((await admin.from('team_members').select('user_id').eq('team_id', id).eq('role', 'officer')).data ?? []).map((x) => x.user_id);
  const to = (users: string[], teamId: string, p0: Payload) =>
    users.forEach((u) => addTo(outbox, u, { ...p0, title: `[${nameOf(teamId)}] ${p0.title}`, url: `?team=${teamId}${p0.url}`, team: teamId }));

  if (action === 'match_request') {
    to(await officersOf(p.team_id), p.team_id, {
      title: `🤝 ${nameOf(r.team_id)} 팀이 경기를 신청했어요`, body: `${when} ${p.place || p.region} — 매칭 탭에서 수락/거절`,
      url: '#/matching', tag: `req-${r.id}`,
    });
  } else if (r.status === 'declined') {
    to(await officersOf(r.team_id), r.team_id, {
      title: '매칭 신청이 거절됐어요', body: `${nameOf(p.team_id)} · ${when}`, url: '#/matching', tag: `req-${r.id}`,
    });
  } else if (r.status === 'accepted') {
    to(await officersOf(r.team_id), r.team_id, {
      title: `🤝 매칭 성사! vs ${nameOf(p.team_id)}`, body: `${when} — 일정에 추가됐어요. 매칭 탭에서 연락처 확인`,
      url: '#/matching', tag: `req-${r.id}`,
    });
    // 두 팀 회원 모두에게 새 일정 알림 (참석 응답 요청)
    for (const [mine, other] of [[p.team_id, r.team_id], [r.team_id, p.team_id]]) {
      const { data: tm } = await admin.from('team_members').select('user_id').eq('team_id', mine).in('role', ['member', 'officer']);
      to((tm ?? []).map((x) => x.user_id), mine, {
        title: `📅 새 일정: ${when} vs ${nameOf(other)}`, body: `${p.place ? `📍 ${p.place}\n` : ''}참석 여부를 알려 주세요!`,
        url: '#/schedule', tag: `match-${p.id}`,
      });
    }
  }
  return deliver(admin, outbox);
}

// ── 경기 장소 검색 (카카오 로컬 키워드 검색) ──
async function placeSearch(input: Record<string, unknown>) {
  const key = Deno.env.get('KAKAO_REST_KEY');
  if (!key) return json({ error: '장소 검색 키(KAKAO_REST_KEY)가 Secrets에 없습니다.' }, 500);
  const q = String(input.query ?? '').trim().slice(0, 60);
  if (!q) return json({ places: [] });
  const u = new URL('https://dapi.kakao.com/v2/local/search/keyword.json');
  u.searchParams.set('query', q);
  u.searchParams.set('size', '5');
  const near = Array.isArray(input.near) ? input.near.map(Number) : [];
  if (near.length === 2 && near.every(Number.isFinite)) { // 팀 연고지 가까운 곳을 먼저
    u.searchParams.set('y', String(near[0]));
    u.searchParams.set('x', String(near[1]));
  }
  const r = await fetch(u, { headers: { Authorization: `KakaoAK ${key}` } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: `카카오 장소 검색 오류: ${d.message ?? d.msg ?? r.status}` }, 502);
  return json({
    places: (d.documents ?? []).map((p: Record<string, string>) => ({
      name: p.place_name, addr: p.road_address_name || p.address_name, lat: +p.y, lng: +p.x,
    })),
  });
}
