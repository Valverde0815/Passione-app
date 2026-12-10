// 일정 카드의 참석 투표 (회원·임원 공용)
import { escapeHtml } from '../store.js';
import { toast } from '../ui.js';

const ATT = { yes: '참석', maybe: '미정', no: '불참' };
const ICON = { yes: '✅', maybe: '🤔', no: '❌' };

// 경기 시작 시각(한국 시간)이 지나면 응답 마감. 시작 시각이 없으면 그날 23:59
export function started(m) {
  return Date.now() >= new Date(`${m.date}T${m.time || '23:59'}:00+09:00`).getTime();
}

// 다음 경기 카드 위 'D-3 · 오늘 · 내일' (한국 날짜 기준)
export function dday(m) {
  const kst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const n = Math.round((Date.parse(m.date) - Date.parse(kst)) / 864e5);
  return n <= 0 ? '오늘' : n === 1 ? '내일' : `D-${n}`;
}
export const nextLabel = (m) => `<div class="next-label">다음 경기 <b>${dday(m)}</b></div>`;

// names: { yes: [이름], maybe: [...], no: [...] }, mine: 내 응답, canVote: 명단과 연결된 계정인지
export function voteBlock(m, { names = {}, mine, canVote }) {
  const closed = started(m) || m.status === 'cancelled';
  const n = (v) => (names[v] || []).length;
  return `
    <div class="vote">
      <div class="summary">${Object.keys(ATT).map((v) => `${ICON[v]} ${ATT[v]} <b>${n(v)}</b>`).join(' · ')}</div>
      ${closed ? `<p class="meta">${m.status === 'cancelled' ? '취소된 경기입니다.' : '응답이 마감됐습니다.'}${mine ? ` 내 응답: <b>${ATT[mine]}</b>` : ''}</p>`
        : canVote ? `
        <div class="att-btns vote-btns">
          ${Object.entries(ATT).map(([v, label]) => `
            <button data-vote="${escapeHtml(m.id)}" data-v="${v}" class="${mine === v ? 'on-' + v : ''}">${label}</button>`).join('')}
        </div>`
        : '<p class="meta">명단과 연결된 계정만 참석 응답을 할 수 있습니다.</p>'}
      ${n('yes') + n('maybe') + n('no') ? `
        <details class="names">
          <summary>응답한 사람 보기</summary>
          ${Object.keys(ATT).filter((v) => n(v)).map((v) => `
            <p><b>${ATT[v]} ${n(v)}</b> ${names[v].map(escapeHtml).join(', ')}</p>`).join('')}
        </details>` : ''}
    </div>`;
}

// 버튼 연결. onVote(matchId, value)는 Promise를 돌려줌
export function bindVotes(root, onVote) {
  root.querySelectorAll('[data-vote]').forEach((b) =>
    b.addEventListener('click', async () => {
      const group = root.querySelectorAll(`[data-vote="${CSS.escape(b.dataset.vote)}"]`);
      group.forEach((x) => { x.disabled = true; x.className = x === b ? `on-${b.dataset.v}` : ''; });
      try {
        await onVote(b.dataset.vote, b.dataset.v);
      } catch (e) {
        toast(`응답을 저장하지 못했습니다: ${e.message}`);
        group.forEach((x) => (x.disabled = false));
      }
    }));
}
