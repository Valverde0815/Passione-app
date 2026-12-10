// 회원용 일정: 경기 일정·결과 보기, 내 참석 응답 (서버 함수 member_schedule / vote_attendance)
import { formatDate, escapeHtml, matchLabel, typeLabel, today, MATCH_STATUS } from '../store.js';
import { remote } from '../remote.js';
import { me } from '../me.js';
import { voteBlock, bindVotes, nextLabel } from './vote.js';
import { LOADING } from '../ui.js';
import { recordList } from './record.js';
import { cleanName } from '../players.js';
import { weatherSlot, fillWeather } from '../weather.js';

export async function renderMemberSchedule(app) {
  if (!app.querySelector('.schedule-member')) app.innerHTML = LOADING;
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
        <div class="meta">📍 ${escapeHtml(m.place || '장소 미정')}${m.meet ? ` · 집합 ${escapeHtml(m.meet)}` : ''}${m.uniform ? ` · 👕 ${escapeHtml(m.uniform)}` : ''}${m.opp_uniform ? ` (상대 ${escapeHtml(m.opp_uniform)})` : ''}</div>
        ${m.result ? `<div class="meta">결과 <b>${m.result.us} : ${m.result.them}</b></div>` : ''}
        ${weatherSlot(m, me.team.region)}
        ${voteBlock(m, { names: m.att, mine: m.mine, canVote: !!data.me })}
      </div>`;
  };

  app.innerHTML = `
    <div class="schedule-member">
      ${upcoming.length ? card(upcoming[0], 0) : '<h2>다음 경기</h2><p class="empty">예정된 경기가 없습니다.</p>'}
      ${upcoming.length > 1 ? `<h2>그다음 일정</h2>${upcoming.slice(1).map((m) => card(m)).join('')}` : ''}
      <h2>지난 경기</h2>
      ${recordList(past)}
    </div>`;

  fillWeather(app);
  bindVotes(app, async (matchId, v) => {
    await remote.rpc('vote_attendance', { p_team: me.team.id, p_match: matchId, p_status: v });
    renderMemberSchedule(app);
  });
}
