import {
  store, sortedMatches, formatDate, escapeHtml, matchLabel, typeLabel, today,
  MATCH_TYPES, LEAGUE_TYPES, MATCH_STATUS, newMatchId,
} from '../store.js';
import { matchNotice, resultMsg } from '../messages.js';
import { scorerLines } from '../players.js';
import { shareText } from '../share.js';
import { sendPush } from '../push.js';
import { me } from '../me.js';
import { voteBlock, bindVotes } from './vote.js';
import { renderMemberSchedule } from './schedule-member.js';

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

  const byYear = {};
  past.forEach((m) => (byYear[m.date.slice(0, 4)] ||= []).push(m));

  const card = (m, withVote = false) => {
    const st = m.status && m.status !== 'planned' ? m.status : '';
    return `
      <div class="card ${m.status === 'cancelled' ? 'past' : ''}">
        <div class="meta">
          <span class="badge ${m.type === '자체전' ? '' : 'red'}">${escapeHtml(typeLabel(m))}</span>
          ${st ? `<span class="badge status-${st}">${MATCH_STATUS[st]}</span>` : ''}
          ${formatDate(m.date)} ${escapeHtml(m.time || '')}${m.end ? `~${escapeHtml(m.end)}` : ''}
        </div>
        <div class="title">${escapeHtml(matchLabel(m))}</div>
        <div class="meta">📍 ${escapeHtml(m.place || '장소 미정')}${m.meet ? ` · 집합 ${escapeHtml(m.meet)}` : ''}${m.uniform ? ` · 👕 ${escapeHtml(m.uniform)}` : ''}</div>
        ${m.result ? `<div class="meta">결과 ${m.result.us} : ${m.result.them}${m.record?.goals?.length ? ' · ' + escapeHtml(scorerLines(m.record, s.members, 3).join(', ')) : ''}</div>` : ''}
        ${withVote ? voteBlock(m, { names: attNames(s.attendance[m.id], s.members), mine: s.attendance[m.id]?.[me.memberId], canVote: !!me.memberId }) : ''}
        <div class="row" style="margin-top:8px">
          <button data-kakao="${m.id}">💬 카톡</button>
          <button class="ghost" data-att="${m.id}">출석</button>
          <button class="ghost" data-edit="${m.id}">편집 · 기록</button>
        </div>
      </div>`;
  };

  app.innerHTML = `
    <h2>일정 추가</h2>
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

    <h2>다가오는 경기</h2>
    ${upcoming.map((m) => card(m, true)).join('') || '<p class="empty">예정된 경기가 없습니다.</p>'}

    <h2>지난 경기 아카이브 <span class="meta">${past.length}경기</span></h2>
    ${Object.entries(byYear).sort(([a], [b]) => b.localeCompare(a)).map(([year, list], i) => `
      <details class="archive" ${i === 0 ? 'open' : ''}>
        <summary>${year}년 · ${list.length}경기</summary>
        ${list.map((m) => card(m)).join('')}
      </details>`).join('') || '<p class="empty">지난 경기가 없습니다.</p>'}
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
      const r = await sendPush({ action: 'new_match', match_id: m.id });
      if (r.error) alert(`일정은 추가했지만 알림은 보내지 못했습니다.\n${r.error}`);
    }
  });

  // 임원 본인의 참석 응답 (명단과 연결된 카카오 계정)
  bindVotes(app, async (matchId, v) => {
    store.update((st) => { (st.attendance[matchId] ||= {})[me.memberId] = v; });
    renderSchedule(app);
  });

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
