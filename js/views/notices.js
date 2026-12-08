import { store, uid, today, escapeHtml } from '../store.js';
import { noticeMsg } from '../messages.js';
import { shareText } from '../share.js';

export function renderNotices(app) {
  const notices = [...store.get().notices].sort(
    (a, b) => (b.pinned - a.pinned) || b.date.localeCompare(a.date));

  app.innerHTML = `
    <h2>공지사항</h2>
    ${notices.map((n) => `
      <div class="card">
        <div class="meta">${n.pinned ? '<span class="badge red">고정</span>' : ''}${n.date}</div>
        <div class="title">${escapeHtml(n.title)}</div>
        <div style="white-space:pre-wrap">${escapeHtml(n.body)}</div>
        <div class="row" style="margin-top:8px">
          <button data-kakao="${n.id}">💬 카톡</button>
          <button class="ghost" data-pin="${n.id}">${n.pinned ? '고정 해제' : '상단 고정'}</button>
          <button class="ghost" data-del="${n.id}">삭제</button>
        </div>
      </div>`).join('') || '<p class="empty">공지가 없습니다.</p>'}

    <h2>공지 작성</h2>
    <form class="card" id="notice-form">
      <input name="title" placeholder="제목" required />
      <textarea name="body" placeholder="내용" required></textarea>
      <label><input type="checkbox" name="pinned" /> 상단 고정</label>
      <button type="submit">등록</button>
    </form>
  `;

  app.querySelector('#notice-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    store.update((s) => s.notices.push({ id: uid(), title: f.title, body: f.body, date: today(), pinned: !!f.pinned }));
    renderNotices(app);
  });

  app.querySelectorAll('[data-kakao]').forEach((b) =>
    b.addEventListener('click', () => shareText(noticeMsg(notices.find((n) => n.id === b.dataset.kakao)))));

  app.querySelectorAll('[data-pin]').forEach((b) =>
    b.addEventListener('click', () => {
      store.update((s) => {
        const n = s.notices.find((x) => x.id === b.dataset.pin);
        n.pinned = !n.pinned;
      });
      renderNotices(app);
    }));

  app.querySelectorAll('[data-del]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!confirm('이 공지를 삭제할까요?')) return;
      store.update((s) => (s.notices = s.notices.filter((x) => x.id !== b.dataset.del)));
      renderNotices(app);
    }));
}
