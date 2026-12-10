// 기록 (회원 모두): 내 기록 + 연간 순위 (득점·도움·출석·MOM) + 전체 표 — 서버 함수 team_stats
import { remote } from '../remote.js';
import { me } from '../me.js';
import { escapeHtml } from '../store.js';
import { LOADING } from '../ui.js';

const BOARDS = [
  ['goals', '⚽ 득점', '골'],
  ['assists', '🅰️ 도움', '개'],
  ['attended', '🙋 출석', '경기'],
  ['mom', '🏅 MOM', '회'],
];
const MEDAL = ['🥇', '🥈', '🥉'];
const who = (p) => `${p.number != null && p.number !== '' ? `#${p.number} ` : ''}${escapeHtml(p.name)}`;

// 공동 순위: 같은 값이면 같은 등수. 0은 빼고 위에서 5등까지
function ranking(players, key) {
  const list = players.filter((p) => p[key] > 0).sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name, 'ko'));
  let rank = 0, prev = null;
  return list.map((p, i) => { if (p[key] !== prev) { rank = i + 1; prev = p[key]; } return { ...p, rank }; })
    .filter((p) => p.rank <= 5);
}
const rankOf = (players, key, id) => ranking(players, key).find((p) => p.id === id)?.rank;

export async function renderStats(app, year = String(new Date().getFullYear())) {
  if (!app.querySelector('.stats')) app.innerHTML = LOADING;
  let d;
  try {
    d = await remote.rpc('team_stats', { p_team: me.team.id, p_year: year });
  } catch (e) {
    app.innerHTML = `<p class="empty">기록을 불러오지 못했습니다.<br>${escapeHtml(e.message)}</p>`;
    return;
  }
  const years = [...new Set([year, ...d.years])].sort().reverse();
  const mine = d.players.find((p) => p.id === d.me);
  const rate = (p) => (d.games ? Math.round((p.attended / d.games) * 100) : 0);

  app.innerHTML = `
    <div class="stats">
      <select id="year" style="width:100%">
        ${years.map((y) => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}년 기록</option>`).join('')}
      </select>
      <p class="summary">지난 경기 <b>${d.games}</b>경기${d.games ? ` · 라인업 기록 <b>${d.recorded}</b>경기` : ''}</p>

      ${mine ? `
        <h2>내 기록</h2>
        <div class="card my-stats">
          <div class="title">${who(mine)}</div>
          <div class="stat-grid">
            <div><b>${mine.attended}</b><span>출석 ${d.games ? `(${rate(mine)}%)` : ''}</span></div>
            <div><b>${mine.apps}</b><span>출전</span></div>
            <div><b>${mine.goals}</b><span>득점</span></div>
            <div><b>${mine.assists}</b><span>도움</span></div>
            <div><b>${mine.mom}</b><span>MOM</span></div>
          </div>
          ${BOARDS.map(([k, label]) => [label, rankOf(d.players, k, mine.id)]).filter(([, r]) => r)
            .map(([label, r]) => `<span class="badge red">${label} ${r}위</span>`).join('')}
        </div>` : d.me ? '' : '<p class="meta">명단과 연결되면 내 기록이 보입니다. 임원에게 연결을 요청하세요.</p>'}

      ${d.games ? `
        <h2>${year}년 순위</h2>
        <div class="boards">
          ${BOARDS.map(([k, label, unit]) => {
            const list = ranking(d.players, k);
            return `
              <div class="card board">
                <div class="title">${label}</div>
                ${list.map((p) => `
                  <div class="board-row ${p.id === d.me ? 'me' : ''}">
                    <span>${MEDAL[p.rank - 1] || `${p.rank}.`} ${who(p)}</span><b>${p[k]}${unit}</b>
                  </div>`).join('') || '<p class="meta">아직 기록이 없습니다.</p>'}
              </div>`;
          }).join('')}
        </div>

        <details class="archive">
          <summary>전체 회원 기록</summary>
          <div class="card table-wrap">
            <table class="stat-table">
              <thead><tr><th>이름</th><th>출석</th><th>출전</th><th>골</th><th>도움</th><th>MOM</th></tr></thead>
              <tbody>
                ${d.players.map((p) => `
                  <tr class="${p.id === d.me ? 'me' : ''}">
                    <td>${who(p)}</td><td>${p.attended}</td><td>${p.apps}</td><td>${p.goals}</td><td>${p.assists}</td><td>${p.mom}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </details>
        <p class="meta">출석 = 참석 응답했거나 라인업에 든 지난 경기 · 출전 = 라인업(선발·교체) · 득점·도움·MOM = 임원이 입력한 경기 기록</p>`
      : '<p class="empty">이 해에 치른 경기가 없습니다.</p>'}
    </div>`;

  app.querySelector('#year').addEventListener('change', (e) => renderStats(app, e.target.value));
}
