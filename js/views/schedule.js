import {
  store, sortedMatches, formatDate, escapeHtml, matchLabel, typeLabel, today,
  MATCH_TYPES, LEAGUE_TYPES, MATCH_STATUS, newMatchId,
} from '../store.js';
import { matchNotice, resultMsg } from '../messages.js';
import { scorerLines, playerLabel, splitTokens, resolvePlayer } from '../players.js';
import { recordList } from './record.js';
import { shareText } from '../share.js';
import { sendPush } from '../push.js';
import { me } from '../me.js';
import { remote } from '../remote.js';
import { voteBlock, bindVotes, nextLabel } from './vote.js';
import { toast } from '../ui.js';
import { renderMemberSchedule } from './schedule-member.js';
import { weatherSlot, fillWeather } from '../weather.js';
import { autoLocate, searchPlace, setGeo } from '../place.js';

// 응답한 사람 이름 { yes: [...], maybe: [...], no: [...] }
function attNames(att = {}, members) {
  const out = { yes: [], maybe: [], no: [] };
  members.forEach((mb) => out[att[mb.id]]?.push(mb.name));
  Object.values(out).forEach((l) => l.sort((a, b) => a.localeCompare(b, 'ko')));
  return out;
}

export function renderSchedule(app) {
  if (!me.officer) return renderMemberSchedule(app);
  const s = store.get();
  const matches = sortedMatches();
  const t = today();
  const upcoming = matches.filter((m) => m.date >= t);
  const past = matches.filter((m) => m.date < t).reverse(); // 최근 경기부터

  // 기록 리스트용: 우리 팀 득점자 이름 (시간 순, 상대 득점은 제외)
  const scorersOf = (m) => [...(m.record?.goals || [])]
    .sort((a, b) => (a.minute || 999) - (b.minute || 999))
    .map((g) => playerLabel(g.scorer, s.members, m.record?.guests || [], { number: false, clean: true }));

  // 임원: 기록 카드 아래 버튼 + 결과가 없으면 빠른 입력칸
  const recordTools = (m) => `
    ${!m.result && m.status !== 'cancelled' ? `
      <details class="quick">
        <summary>＋ 결과 입력</summary>
        <form data-quick="${m.id}">
          <div class="row score-inputs">
            <label>우리<input type="number" name="us" min="0" required /></label>
            <span>:</span>
            <label>상대<input type="number" name="them" min="0" required /></label>
          </div>
          <input name="scorers" placeholder="득점자 — 이름이나 등번호, 쉼표로 (두 골이면 두 번)" />
          <p class="meta">예: 김민수, 10, 김민수 · 상대 자책골은 "자책"</p>
          <button type="submit">저장</button>
        </form>
      </details>` : ''}
    <div class="row" style="margin-top:8px">
      ${m.result ? `<button class="ghost" data-kakao="${m.id}">💬 결과 카톡</button>` : ''}
      <button class="ghost" data-edit="${m.id}">편집 · 기록</button>
    </div>`;

  // 매칭으로 잡힌 경기: 우리 팀 옷색 고르기 (상대 팀 카드에 바로 보임)
  const sameKit = (a, b) => a && b && a.replace(/\s/g, '') === b.replace(/\s/g, '');
  const kitBlock = (m) => {
    if (!m.matchPost) return '';
    const options = [...new Set([...(me.team.kits || []), m.uniform].filter(Boolean))];
    return `
      <div class="kit">
        <div class="meta">👕 우리 옷색 <b>${escapeHtml(m.uniform || '미정')}</b> · 상대 <b>${escapeHtml(m.oppUniform || '미정')}</b></div>
        <div class="kit-btns">
          ${options.map((k) => `<button class="${m.uniform === k ? '' : 'ghost'}" data-kit="${escapeHtml(m.matchPost)}" data-v="${escapeHtml(k)}">${escapeHtml(k)}</button>`).join('')}
          <button class="ghost" data-kit="${escapeHtml(m.matchPost)}" data-v="">직접 입력</button>
        </div>
        ${sameKit(m.uniform, m.oppUniform) ? '<p class="error">⚠ 상대 팀과 같은 색입니다. 다른 색으로 바꿔 주세요.</p>' : ''}
      </div>`;
  };

  // 경기 장소 위치 (날씨 예보 기준). 자동으로 찾은 곳이 틀리면 바꾸기
  const geoLine = (m) => {
    const q = (m.place || '').trim();
    if (!q || m.status === 'cancelled') return '';
    const g = m.geo?.q === q ? m.geo : null;
    const text = g?.lat ? `${g.name} · ${g.addr}` : g?.none ? '지도에서 못 찾음 → 연고지 날씨' : '장소 위치 찾는 중…';
    return `
      <div class="meta geo-line">🗺️ ${escapeHtml(text)}
        <button class="linkbtn" data-geo="${m.id}">위치 바꾸기</button></div>
      <div class="geo-list" data-geo-list="${m.id}"></div>`;
  };

  const card = (m, i) => {
    const st = m.status && m.status !== 'planned' ? m.status : '';
    return `
      <div class="card ${i === 0 ? 'next' : ''} ${m.status === 'cancelled' ? 'past' : ''}">
        ${i === 0 ? nextLabel(m) : ''}
        <div class="meta">
          <span class="badge ${m.type === '자체전' ? '' : 'red'}">${escapeHtml(typeLabel(m))}</span>
          ${st ? `<span class="badge status-${st}">${MATCH_STATUS[st]}</span>` : ''}
          ${formatDate(m.date)} ${escapeHtml(m.time || '')}${m.end ? `~${escapeHtml(m.end)}` : ''}
        </div>
        <div class="title">${escapeHtml(matchLabel(m))}</div>
        <div class="meta">📍 ${escapeHtml(m.place || '장소 미정')}${m.meet ? ` · 집합 ${escapeHtml(m.meet)}` : ''}${m.uniform ? ` · 👕 ${escapeHtml(m.uniform)}` : ''}</div>
        ${m.result ? `<div class="meta">결과 ${m.result.us} : ${m.result.them}${m.record?.goals?.length ? ' · ' + escapeHtml(scorerLines(m.record, s.members, 3).join(', ')) : ''}</div>` : ''}
        ${weatherSlot(m, me.team.region)}${geoLine(m)}
        ${kitBlock(m)}
        ${voteBlock(m, { names: attNames(s.attendance[m.id], s.members), mine: s.attendance[m.id]?.[me.memberId], canVote: !!me.memberId })}
        <div class="row" style="margin-top:8px">
          <button data-kakao="${m.id}">💬 카톡</button>
          <button class="ghost" data-att="${m.id}">출석</button>
          <button class="ghost" data-edit="${m.id}">편집 · 기록</button>
        </div>
      </div>`;
  };

  app.innerHTML = `
    <details class="add-match">
    <summary>＋ 일정 추가</summary>
    <form class="card" id="match-form">
      <div class="row">
        <label>날짜 <input type="date" name="date" required /></label>
        <label>구분
          <select name="type">${MATCH_TYPES.map((x) => `<option>${x}</option>`).join('')}</select>
        </label>
        <label id="round-wrap" hidden>라운드 <input name="round" type="number" min="1" placeholder="R" /></label>
      </div>
      <div class="row">
        <label>집합 <input type="time" name="meet" /></label>
        <label>시작 <input type="time" name="time" required /></label>
        <label>종료 <input type="time" name="end" /></label>
      </div>
      <input name="opponent" placeholder="상대팀 (미정이면 비워 두기)" />
      <input name="place" placeholder="장소" required />
      <input name="uniform" placeholder="유니폼 (상의 / 하의 / 스타킹)" />
      <label class="check"><input type="checkbox" name="push" checked /> 회원들에게 알림 보내기 (참석 여부를 알려 달라고)</label>
      <button type="submit">추가</button>
    </form>
    </details>

    ${upcoming.length ? card(upcoming[0], 0) : '<h2>다음 경기</h2><p class="empty">예정된 경기가 없습니다.</p>'}
    ${upcoming.length > 1 ? `<h2>그다음 일정</h2>${upcoming.slice(1).map((m) => card(m)).join('')}` : ''}

    <h2>지난 경기</h2>
    ${recordList(past.map((m) => ({ ...m, scorers: scorersOf(m) })), recordTools)}
  `;

  const form = app.querySelector('#match-form');
  const roundWrap = app.querySelector('#round-wrap');
  form.type.addEventListener('change', () => { roundWrap.hidden = !LEAGUE_TYPES.includes(form.type.value); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const push = form.push.checked;
    const f = Object.fromEntries(new FormData(form));
    const m = {
      id: newMatchId(f.date, s.matches),
      date: f.date, type: f.type, round: LEAGUE_TYPES.includes(f.type) ? f.round : '',
      opponent: f.type === '자체전' ? '' : f.opponent.trim(),
      place: f.place.trim(), meet: f.meet, time: f.time, end: f.end,
      uniform: f.uniform.trim(), status: 'planned',
    };
    store.update((st) => st.matches.push(m));
    renderSchedule(app);
    if (push) {
      await store.flush(); // DB에 저장된 뒤 알림 (알림 서버가 DB에서 경기를 읽음)
      const r = await sendPush({ action: 'new_match', team_id: me.team.id, match_id: m.id });
      if (r.error) toast(`일정은 추가했지만 알림은 보내지 못했습니다.\n${r.error}`);
    }
  });

  // 매칭 경기 옷색 정하기 → 상대 팀 일정에도 반영
  app.querySelectorAll('[data-kit]').forEach((b) =>
    b.addEventListener('click', async () => {
      const kit = b.dataset.v || prompt('우리 팀이 입을 옷색을 적어 주세요 (예: 흰색)')?.trim();
      if (!kit) return;
      try {
        await remote.rpc('set_match_kit', { p_team: me.team.id, p_post: b.dataset.kit, p_kit: kit });
        await store.pull();
        renderSchedule(app);
      } catch (e) { toast(`옷색을 저장하지 못했습니다: ${e.message}`); }
    }));

  // 임원 본인의 참석 응답 (명단과 연결된 카카오 계정)
  fillWeather(app);
  // 장소 좌표가 없는 다가오는 경기 → 카카오 장소 검색으로 자동 지정 후 다시 그림 (화면을 떠났으면 그리지 않음)
  autoLocate(upcoming).then((changed) => { if (changed && app.querySelector('#match-form')) renderSchedule(app); });
  app.querySelectorAll('[data-geo]').forEach((b) =>
    b.addEventListener('click', async () => {
      const m = s.matches.find((x) => x.id === b.dataset.geo);
      const q = prompt('지도에서 찾을 장소 이름 (예: 성내유수지 축구장)', m.geo?.name || m.place)?.trim();
      if (!q) return;
      const box = app.querySelector(`[data-geo-list="${m.id}"]`);
      box.innerHTML = '<p class="meta">찾는 중…</p>';
      try {
        const places = await searchPlace(q);
        box.innerHTML = places.map((p, i) => `
          <button class="ghost geo-pick" data-i="${i}"><b>${escapeHtml(p.name)}</b><br><span class="meta">${escapeHtml(p.addr)}</span></button>`).join('')
          || '<p class="meta">찾지 못했습니다. 다른 이름으로 찾아 보세요.</p>';
        box.querySelectorAll('[data-i]').forEach((x) => x.addEventListener('click', () => {
          setGeo(m.id, { q: (m.place || '').trim(), ...places[+x.dataset.i] });
          renderSchedule(app);
        }));
      } catch (e) { box.innerHTML = `<p class="error">${escapeHtml(e.message)}</p>`; }
    }));
  bindVotes(app, async (matchId, v) => {
    store.update((st) => { (st.attendance[matchId] ||= {})[me.memberId] = v; });
    renderSchedule(app);
  });

  // 빠른 결과 입력: 스코어 + 득점자
  app.querySelectorAll('[data-quick]').forEach((f) =>
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const m = matches.find((x) => x.id === f.dataset.quick);
      const guests = m.record?.guests || [];
      const tokens = splitTokens(f.scorers.value);
      const refs = tokens.map((tok) => resolvePlayer(tok, s.members, guests, { allowOwnGoal: true }));
      const unknown = tokens.filter((_, i) => !refs[i]);
      if (unknown.length) {
        toast(`명단에서 찾지 못했습니다: ${unknown.join(', ')}\n용병 득점은 "편집 · 기록"에서 용병을 먼저 추가해 주세요.`);
        return;
      }
      const us = +f.us.value;
      const them = +f.them.value;
      if (refs.length > us) return toast(`득점자가 ${refs.length}명인데 우리 스코어는 ${us}입니다.`);
      if (refs.length < us && !confirm(`우리 ${us}골 중 득점자 ${refs.length}명만 적었습니다. 이대로 저장할까요?`)) return;
      store.update((st) => {
        const x = st.matches.find((y) => y.id === m.id);
        x.result = { us, them };
        if (!x.status || x.status === 'planned') x.status = 'done';
        // 득점자를 안 적었으면 기존 기록은 그대로
        if (refs.length) x.record = { ...(x.record || {}), goals: refs.map((scorer) => ({ scorer, assist: null, minute: '' })) };
      });
      renderSchedule(app);
    }));

  app.querySelectorAll('[data-kakao]').forEach((b) =>
    b.addEventListener('click', () => {
      const m = matches.find((x) => x.id === b.dataset.kakao);
      shareText(m.result ? resultMsg(m, s.members) : matchNotice(m, s.members, s.attendance[m.id]));
    }));

  app.querySelectorAll('[data-att]').forEach((b) =>
    b.addEventListener('click', () => (location.hash = `#/attendance/${b.dataset.att}`)));

  app.querySelectorAll('[data-edit]').forEach((b) =>
    b.addEventListener('click', () => (location.hash = `#/match/${b.dataset.edit}`)));
}
