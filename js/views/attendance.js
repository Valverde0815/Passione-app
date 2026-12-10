import { store, uid, sortedMatches, nextMatch, formatDate, escapeHtml, matchLabel, activeMembers } from '../store.js';
import { attendanceMsg, matchNotice } from '../messages.js';
import { shareText, copyText } from '../share.js';
import { toast } from '../ui.js';

const LABELS = { yes: '참석', maybe: '미정', no: '불참' };

export function renderAttendance(app, matchId) {
  const s = store.get();
  const matches = sortedMatches().reverse(); // 최근 경기부터
  const match = matches.find((m) => m.id === matchId) || nextMatch() || matches[0];

  if (!match) {
    app.innerHTML = '<h2>출석 체크</h2><p class="empty">먼저 일정 탭에서 경기를 추가하세요.</p>';
    return;
  }

  const att = s.attendance[match.id] || {};
  const members = activeMembers();
  const guests = match.record?.guests || [];
  const count = (v) => members.filter((mb) => att[mb.id] === v).length;
  const notice = matchNotice(match, members, att);

  app.innerHTML = `
    <h2>출석 체크</h2>
    <select id="match-select" style="width:100%">
      ${matches.map((m) => `<option value="${m.id}" ${m.id === match.id ? 'selected' : ''}>
        ${formatDate(m.date)} ${escapeHtml(m.time || '')} · ${escapeHtml(matchLabel(m))}</option>`).join('')}
    </select>
    <p class="summary">
      ✅ 참석 <b>${count('yes')}</b> · 🤔 미정 <b>${count('maybe')}</b> · ❌ 불참 <b>${count('no')}</b>
      · 미응답 <b>${members.length - count('yes') - count('maybe') - count('no')}</b>
      · 👤 용병 <b>${guests.filter((g) => g.name).length}</b>
    </p>
    <div class="card">
      ${members.map((mb) => `
        <div class="att-row">
          <span>${mb.number != null && mb.number !== '' ? `#${mb.number} ` : ''}${escapeHtml(mb.name)}</span>
          <span class="att-btns">
            ${Object.entries(LABELS).map(([v, label]) => `
              <button data-member="${mb.id}" data-v="${v}" class="${att[mb.id] === v ? 'on-' + v : ''}">${label}</button>`).join('')}
          </span>
        </div>`).join('') || '<p class="empty">회원이 없습니다.</p>'}
    </div>

    <h2>용병</h2>
    <div class="card" style="display:grid;gap:8px">
      ${guests.map((g, i) => `
        <div class="row">
          <input data-guest="${i}" data-k="name" value="${escapeHtml(g.name)}" placeholder="이름" />
          <input data-guest="${i}" data-k="pos" value="${escapeHtml(g.pos || '')}" placeholder="포지션 (예: RW, RB)" />
          <button class="ghost" data-del-guest="${i}" style="flex:0">✕</button>
        </div>`).join('')}
      <button class="ghost" id="add-guest">+ 용병 추가</button>
    </div>

    <h2>경기 공지</h2>
    <textarea id="notice" class="caption" style="min-height:320px" readonly>${escapeHtml(notice)}</textarea>
    <div class="row" style="margin-top:8px">
      <button id="share">💬 경기 공지 카톡 보내기</button>
      <button id="copy" class="ghost">복사</button>
    </div>
    <button id="share-missing" class="ghost" style="width:100%;margin-top:8px">미응답자 확인 문구 보내기</button>

    <h2>회원 추가</h2>
    <form class="card" id="member-form">
      <div class="row">
        <input name="name" placeholder="이름" required />
        <input name="number" type="number" min="0" max="99" placeholder="등번호" required />
      </div>
      <button type="submit">추가</button>
    </form>
  `;

  const rerender = () => renderAttendance(app, match.id);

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
      rerender();
    }));

  // 용병: 경기 기록(record.guests)에 저장 → 경기 편집·라인업에서도 그대로 쓰임
  const updateGuests = (fn) => store.update((st) => {
    const m = st.matches.find((x) => x.id === match.id);
    m.record ||= { guests: [], starters: [], subs: [], goals: [], mom: null };
    m.record.guests ||= [];
    fn(m.record.guests);
  });

  app.querySelectorAll('[data-guest]').forEach((el) =>
    el.addEventListener('change', () => {
      updateGuests((gs) => { if (gs[el.dataset.guest]) gs[el.dataset.guest][el.dataset.k] = el.value.trim(); });
      rerender();
    }));
  app.querySelectorAll('[data-del-guest]').forEach((b) =>
    b.addEventListener('click', () => {
      const g = guests[+b.dataset.delGuest];
      if (g?.name && !confirm(`용병 ${g.name}을(를) 뺄까요?`)) return;
      updateGuests((gs) => gs.splice(+b.dataset.delGuest, 1));
      rerender();
    }));
  app.querySelector('#add-guest').addEventListener('click', () => {
    updateGuests((gs) => gs.push({ id: uid(), name: '', number: '', pos: '' }));
    rerender();
    const inputs = app.querySelectorAll('[data-guest][data-k="name"]');
    inputs[inputs.length - 1]?.focus();
  });

  app.querySelector('#share').addEventListener('click', () => shareText(notice));
  app.querySelector('#copy').addEventListener('click', () => copyText(notice));
  app.querySelector('#share-missing').addEventListener('click', () => shareText(attendanceMsg(match, members, att)));

  app.querySelector('#member-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const name = f.name.trim();
    const dup = members.find((mb) => mb.name === name || String(mb.number) === String(+f.number));
    if (dup) {
      toast(`이미 명단에 있습니다: #${dup.number} ${dup.name}\n(이름과 등번호는 겹치지 않아야 이름/번호로 선수를 찾을 수 있습니다)`);
      return;
    }
    store.update((st) => st.members.push({ id: uid(), name, number: +f.number }));
    rerender();
  });
}
