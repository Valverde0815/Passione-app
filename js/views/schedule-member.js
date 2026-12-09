// 회원용 일정: 경기 일정·결과 보기, 내 참석 응답 (서버 함수 member_schedule / vote_attendance)
import { formatDate, escapeHtml, matchLabel, typeLabel, today, MATCH_STATUS } from '../store.js';
import { remote } from '../remote.js';
import { me } from '../me.js';
import { voteBlock, bindVotes } from './vote.js';
import { recordList } from './record.js';
import { cleanName } from '../players.js';
import { weatherSlot, fillWeather } from '../weather.js';

export async function renderMemberSchedule(app) {
  if (!app.querySelector('.schedule-member')) app.innerHTML = '<p class="empty">불러오는 중…</p>';
  let data;
  try {
    data = await remote.rpc('member_schedule', { p_team: me.team.id });
  } catch (e) {
    app.innerHTML = `<p class="empty">일정을 불러오지 못했습니다.<br>${escapeHtml(e.message)}</p>`;
    return;
  }
  const t = today();
  const matches = data.matches || [];
  const upcoming = matches.filter((m) => m.date >= t);
  const past = matches.filter((m) => m.date < t).reverse()
    .map((m) => ({ ...m, scorers: (m.goals || []).map(cleanName) }));

  const card = (m) => {
    const st = m.status && m.status !== 'planned' ? m.status : '';
    return `
      <div class="card ${m.status === 'cancelled' ? 'past' : ''}">
        <div class="meta">
          <span class="badge ${m.type === '자체전' ? '' : 'red'}">${escapeHtml(typeLabel(m))}</span>
          ${st ? `<span class="badge status-${st}">${MATCH_STATUS[st]}</span>` : ''}
          ${formatDate(m.date)} ${escapeHtml(m.time || '')}${m.end ? `~${escapeHtml(m.end)}` : ''}
        </div>
        <div class="title">${escapeHtml(matchLabel(m))}</div>
        <div class="meta">📍 ${escapeHtml(m.place || '장소 미정')}${m.meet ? ` · 집합 ${escapeHtml(m.meet)}` : ''}${m.uniform ? ` · 👕 ${escapeHtml(m.uniform)}` : ''}${m.opp_uniform ? ` (상대 ${escapeHtml(m.opp_uniform)})` : ''}</div>
        ${m.result ? `<div class="meta">결과 <b>${m.result.us} : ${m.result.them}</b></div>` : ''}
        ${weatherSlot(m, me.team.region)}
        ${voteBlock(m, { names: m.att, mine: m.mine, canVote: !!data.me })}
      </div>`;
  };

  app.innerHTML = `
    <div class="schedule-member">
      <h2>다가오는 경기</h2>
      ${upcoming.map(card).join('') || '<p class="empty">예정된 경기가 없습니다.</p>'}
      <h2>경기 기록 <span class="meta">${past.length}경기</span></h2>
      ${recordList(past)}
    </div>`;

  fillWeather(app);
  bindVotes(app, async (matchId, v) => {
    await remote.rpc('vote_attendance', { p_team: me.team.id, p_match: matchId, p_status: v });
    renderMemberSchedule(app);
  });
}
