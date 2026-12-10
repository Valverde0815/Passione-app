// 공지: 회원은 보기, 임원은 작성·수정·삭제 + 푸시 알림 + 카톡 문구
import { remote } from '../remote.js';
import { me } from '../me.js';
import { escapeHtml } from '../store.js';
import { shareText } from '../share.js';
import { sendPush } from '../push.js';
import { toast, LOADING } from '../ui.js';

const dateText = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
};
const kakaoText = (n) => `📢 [공지] ${n.title}\n\n${n.body}`.trim();

export async function renderNotices(app, editId) {
  if (!app.querySelector('.notices')) app.innerHTML = LOADING;
  let data;
  try {
    data = await remote.cached(`notices:${me.team.id}`, async () => {
      const res = await remote.from('notices').select('*').eq('team_id', me.team.id)
        .order('pinned', { ascending: false }).order('created_at', { ascending: false });
      if (res.error) throw res.error;
      return res.data;
    });
  } catch (error) {
    app.innerHTML = `<p class="empty">공지를 불러오지 못했습니다.<br>${escapeHtml(error.message)}</p>`;
    return;
  }
  const editing = data.find((n) => n.id === editId);

  app.innerHTML = `
    <div class="notices">
      ${me.officer ? `
        <h2>${editing ? '공지 수정' : '공지 작성'}</h2>
        <form class="card" id="notice-form">
          <input name="title" placeholder="제목" value="${escapeHtml(editing?.title || '')}" required />
          <textarea name="body" placeholder="내용" style="min-height:140px">${escapeHtml(editing?.body || '')}</textarea>
          <label class="check"><input type="checkbox" name="pinned" ${editing?.pinned ? 'checked' : ''} /> 맨 위에 고정</label>
          <label class="check"><input type="checkbox" name="push" ${editing ? '' : 'checked'} /> 회원들에게 푸시 알림 보내기</label>
          <div class="row">
            <button type="submit">${editing ? '수정' : '올리기'}</button>
            ${editing ? '<button type="button" class="ghost" id="cancel">취소</button>' : ''}
          </div>
          <p class="meta" id="msg"></p>
        </form>` : ''}
      <h2>공지</h2>
      ${data.map((n) => `
        <div class="card">
          <div class="meta">${n.pinned ? '<span class="badge red">고정</span>' : ''}${dateText(n.created_at)}</div>
          <div class="title">${escapeHtml(n.title)}</div>
          <div class="body">${escapeHtml(n.body)}</div>
          ${me.officer ? `
            <div class="row" style="margin-top:8px">
              <button data-kakao="${n.id}">💬 카톡</button>
              <button class="ghost" data-edit="${n.id}">수정</button>
              <button class="ghost" data-del="${n.id}">삭제</button>
            </div>` : ''}
        </div>`).join('') || '<p class="empty">공지가 없습니다.</p>'}
    </div>`;

  if (!me.officer) return;
  const form = app.querySelector('#notice-form');
  const msg = app.querySelector('#msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const row = { title: form.title.value.trim(), body: form.body.value.trim(), pinned: form.pinned.checked };
    form.querySelector('[type=submit]').disabled = true;
    msg.textContent = '저장 중…';
    const q = editing
      ? remote.from('notices').update({ ...row, updated_at: new Date().toISOString() }).eq('id', editing.id)
      : remote.from('notices').insert({ ...row, team_id: me.team.id });
    const { error: err } = await q;
    if (err) {
      msg.textContent = `저장하지 못했습니다: ${err.message}`;
      form.querySelector('[type=submit]').disabled = false;
      return;
    }
    if (form.push.checked) {
      msg.textContent = '알림 보내는 중…';
      const r = await sendPush({ action: 'custom', team_id: me.team.id, title: `📢 ${row.title}`, body: row.body.slice(0, 120), url: '#/notices' });
      if (r.error) toast(`공지는 올렸지만 알림은 보내지 못했습니다.\n${r.error}`);
    }
    location.hash = '#/notices';
    renderNotices(app);
  });
  app.querySelector('#cancel')?.addEventListener('click', () => (location.hash = '#/notices'));
  app.querySelectorAll('[data-kakao]').forEach((b) =>
    b.addEventListener('click', () => shareText(kakaoText(data.find((n) => n.id === b.dataset.kakao)))));
  app.querySelectorAll('[data-edit]').forEach((b) =>
    b.addEventListener('click', () => { location.hash = `#/notices/${b.dataset.edit}`; window.scrollTo(0, 0); }));
  app.querySelectorAll('[data-del]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!confirm('이 공지를 삭제할까요?')) return;
      const { error: err } = await remote.from('notices').delete().eq('id', b.dataset.del);
      if (err) toast(`삭제하지 못했습니다: ${err.message}`);
      renderNotices(app);
    }));
}
