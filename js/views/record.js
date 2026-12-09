// 지난 경기 기록 리스트 (회원·임원 공용): 경기 정보 + 스코어 + 우리 팀 득점자
// 경기 하나 = { id, date, time, type, round, opponent, place, status, result, scorers: ['이름', ...] }
import { formatDate, escapeHtml, matchLabel, typeLabel } from '../store.js';

const OUTCOME = { W: ['승', 'win'], D: ['무', 'draw'], L: ['패', 'loss'] };
export const outcomeOf = (r) => (r.us > r.them ? 'W' : r.us < r.them ? 'L' : 'D');

// ['김민수', '이준호', '김민수'] → '김민수 2골, 이준호' (먼저 넣은 순)
export function scorerSummary(names) {
  const count = new Map();
  names.filter(Boolean).forEach((n) => count.set(n, (count.get(n) || 0) + 1));
  return [...count].map(([n, c]) => (c > 1 ? `${n} ${c}골` : n)).join(', ');
}

function yearSummary(list) {
  const played = list.filter((m) => m.result && m.status !== 'cancelled');
  const o = { W: 0, D: 0, L: 0 };
  let gf = 0, ga = 0;
  played.forEach((m) => { o[outcomeOf(m.result)]++; gf += +m.result.us; ga += +m.result.them; });
  return `${list.length}경기${played.length ? ` · ${o.W}승 ${o.D}무 ${o.L}패 · 득점 ${gf} 실점 ${ga}` : ''}`;
}

// extra(m): 임원용 버튼·입력칸 html
export function recordCard(m, extra = () => '') {
  const r = m.result;
  const cancelled = m.status === 'cancelled';
  const scorers = scorerSummary(m.scorers || []);
  return `
    <div class="card record ${cancelled ? 'past' : ''}">
      <div class="record-head">
        <div>
          <div class="meta">
            <span class="badge ${m.type === '자체전' ? '' : 'red'}">${escapeHtml(typeLabel(m))}</span>
            ${formatDate(m.date)}${m.time ? ` ${escapeHtml(m.time)}` : ''}
          </div>
          <div class="title">${escapeHtml(matchLabel(m))}</div>
          <div class="meta">📍 ${escapeHtml(m.place || '장소 미정')}</div>
        </div>
        ${cancelled ? '<span class="badge status-cancelled">취소</span>'
          : r ? `<div class="score"><b>${r.us} : ${r.them}</b><span class="outcome ${OUTCOME[outcomeOf(r)][1]}">${OUTCOME[outcomeOf(r)][0]}</span></div>`
          : '<span class="meta">결과 미입력</span>'}
      </div>
      ${scorers ? `<div class="scorers">⚽ ${escapeHtml(scorers)}</div>` : ''}
      ${extra(m)}
    </div>`;
}

// 연도별로 묶은 기록 리스트 (최근 경기부터)
export function recordList(past, extra) {
  const byYear = {};
  past.forEach((m) => (byYear[m.date.slice(0, 4)] ||= []).push(m));
  return Object.entries(byYear).sort(([a], [b]) => b.localeCompare(a)).map(([year, list], i) => `
    <details class="archive" ${i === 0 ? 'open' : ''}>
      <summary>${year}년 <span class="meta">${yearSummary(list)}</span></summary>
      ${list.map((m) => recordCard(m, extra)).join('')}
    </details>`).join('') || '<p class="empty">지난 경기가 없습니다.</p>';
}
