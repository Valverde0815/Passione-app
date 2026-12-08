import { store, uid, sortedMatches, nextMatch, formatDate, escapeHtml, matchLabel } from '../store.js';
import { attendanceMsg } from '../messages.js';
import { shareText } from '../share.js';

const LABELS = { yes: '참석', maybe: '미정', no: '불참' };

export function renderAttendance(app, matchId) {
  const s = store.get();
  const matches = sortedMatches();
  const match = matches.find((m) => m.id === matchId) || nextMatch() || matches[matches.length - 1];

  if (!match) {
    app.innerHTML = '<h2>출석 체크</h2><p class="empty">먼저 일정 탭에서 경기를 추가하세요.</p>';
    return;
  }

  const att = s.attendance[match.id] || {};
  const count = (v) => s.members.filter((mb) => att[mb.id] === v).length;

  app.innerHTML = `
    <h2>출석 체크</h2>
    <select id="match-select" style="width:100%">
      ${matches.map((m) => `<option value="${m.id}" ${m.id === match.id ? 'selected' : ''}>
        ${formatDate(m.date)} ${escapeHtml(m.time)} · ${escapeHtml(matchLabel(m))}</option>`).join('')}
    </select>
    <p class="summary">
      ✅ 참석 <b>${count('yes')}</b> · 🤔 미정 <b>${count('maybe')}</b> · ❌ 불참 <b>${count('no')}</b>
      · 미응답 <b>${s.members.length - count('yes') - count('maybe') - count('no')}</b>
    </p>
    <div class="card">
      ${s.members.map((mb) => `
        <div class="att-row">
          <span>#${mb.number} ${escapeHtml(mb.name)} <span class="meta">${escapeHtml(mb.position)}</span></span>
          <span class="att-btns">
            ${Object.entries(LABELS).map(([v, label]) => `
              <button data-member="${mb.id}" data-v="${v}" class="${att[mb.id] === v ? 'on-' + v : ''}">${label}</button>`).join('')}
          </span>
        </div>`).join('') || '<p class="empty">회원이 없습니다.</p>'}
    </div>
    <button id="share" style="width:100%">💬 참석 현황 카톡 보내기</button>

    <h2>회원 추가</h2>
    <form class="card" id="member-form">
      <div class="row">
        <input name="name" placeholder="이름" required />
        <input name="number" type="number" min="0" max="99" placeholder="등번호" required />
        <select name="position"><option>FW</option><option>MF</option><option>DF</option><option>GK</option></select>
      </div>
      <button type="submit">추가</button>
    </form>
  `;

  app.querySelector('#match-select').addEventListener('change', (e) => {
    location.hash = `#/attendance/${e.target.value}`;
  });

  app.querySelectorAll('[data-member]').forEach((b) =>
    b.addEventListener('click', () => {
      store.update((st) => {
        const a = (st.attendance[match.id] ||= {});
        // 같은 버튼을 다시 누르면 응답 취소
        if (a[b.dataset.member] === b.dataset.v) delete a[b.dataset.member];
        else a[b.dataset.member] = b.dataset.v;
      });
      renderAttendance(app, match.id);
    }));

  app.querySelector('#share').addEventListener('click', () =>
    shareText(attendanceMsg(match, s.members, att)));

  app.querySelector('#member-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    store.update((st) => st.members.push({ id: uid(), name: f.name, number: +f.number, position: f.position }));
    renderAttendance(app, match.id);
  });
}
