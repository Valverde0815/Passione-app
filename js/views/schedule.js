import { store, uid, sortedMatches, formatDate, escapeHtml, matchLabel, today } from '../store.js';
import { matchMsg, resultMsg } from '../messages.js';
import { shareText } from '../share.js';

export function renderSchedule(app) {
  const matches = sortedMatches();
  const t = today();

  app.innerHTML = `
    <h2>경기 일정</h2>
    ${matches.length ? matches.map((m) => `
      <div class="card ${m.date < t ? 'past' : ''}">
        <div class="meta">
          <span class="badge ${m.type === '훈련' ? '' : 'red'}">${escapeHtml(m.type)}</span>
          ${formatDate(m.date)} ${escapeHtml(m.time)}
        </div>
        <div class="title">${escapeHtml(matchLabel(m))}</div>
        <div class="meta">📍 ${escapeHtml(m.place)}</div>
        ${m.result ? `<div class="meta">결과: ${m.result.us} : ${m.result.them}</div>` : ''}
        <div class="row" style="margin-top:8px">
          <button data-kakao="${m.id}">💬 카톡</button>
          <button class="ghost" data-att="${m.id}">출석 체크</button>
          <button class="ghost" data-result="${m.id}">결과 입력</button>
          <button class="ghost" data-del="${m.id}">삭제</button>
        </div>
      </div>`).join('') : '<p class="empty">등록된 일정이 없습니다.</p>'}

    <h2>일정 추가</h2>
    <form class="card" id="match-form">
      <div class="row">
        <input type="date" name="date" required />
        <input type="time" name="time" required />
      </div>
      <select name="type">
        <option>친선</option><option>리그</option><option>훈련</option>
      </select>
      <input name="opponent" placeholder="상대팀 (훈련이면 비워도 됨)" />
      <input name="place" placeholder="장소" required />
      <button type="submit">추가</button>
    </form>
  `;

  app.querySelector('#match-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    store.update((s) => s.matches.push({ id: uid(), ...f }));
    renderSchedule(app);
  });

  app.querySelectorAll('[data-kakao]').forEach((b) =>
    b.addEventListener('click', () => {
      const m = matches.find((x) => x.id === b.dataset.kakao);
      shareText(m.result ? resultMsg(m) : matchMsg(m));
    }));

  app.querySelectorAll('[data-att]').forEach((b) =>
    b.addEventListener('click', () => (location.hash = `#/attendance/${b.dataset.att}`)));

  app.querySelectorAll('[data-del]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!confirm('이 일정을 삭제할까요?')) return;
      store.update((s) => {
        s.matches = s.matches.filter((m) => m.id !== b.dataset.del);
        delete s.attendance[b.dataset.del];
      });
      renderSchedule(app);
    }));

  app.querySelectorAll('[data-result]').forEach((b) =>
    b.addEventListener('click', () => {
      const input = prompt('스코어를 입력하세요 (우리:상대, 예: 3:1)');
      const m = input && input.match(/^\s*(\d+)\s*[:\-]\s*(\d+)\s*$/);
      if (!m) return;
      store.update((s) => {
        s.matches.find((x) => x.id === b.dataset.result).result = { us: +m[1], them: +m[2] };
      });
      renderSchedule(app);
    }));
}
