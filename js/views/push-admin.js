// 알림 보내기 (임원): 승인된 회원 전체에게 직접 푸시
import { sendPush } from '../push.js';
import { me } from '../me.js';

const AUTO = [
  ['새 일정 등록', '일정 추가 때 → 그 경기에 아직 응답 안 한 회원'],
  ['매일 밤 10시', '다가오는 경기에 응답 안 한 회원 (경기가 여러 개면 한 번에)'],
  ['경기 전날 밤 10시', "내일 경기를 '미정'으로 둔 회원 → 확정 요청"],
];

export function renderPushAdmin(app) {
  app.innerHTML = `
    <p class="meta"><a href="#/admin">← 관리</a></p>
    <h2>알림 보내기</h2>
    <form class="card" id="push-form">
      <input name="title" placeholder="제목 (예: 이번 주 경기 장소 변경)" maxlength="100" required />
      <textarea name="body" placeholder="내용" maxlength="300"></textarea>
      <select name="url">
        <option value="#/schedule">알림을 누르면 → 일정</option>
        <option value="#/notices">알림을 누르면 → 공지</option>
      </select>
      <button type="submit">🔔 팀 회원 전체에게 보내기</button>
      <p class="meta" id="msg">알림을 켠 회원에게만 도착합니다.</p>
    </form>
    <h2>자동 알림</h2>
    <div class="card">
      ${AUTO.map(([t, d]) => `<p><b>${t}</b><br><span class="meta">${d}</span></p>`).join('')}
    </div>
  `;
  const form = app.querySelector('#push-form');
  const msg = app.querySelector('#msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!confirm('회원 전체에게 알림을 보낼까요?')) return;
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    msg.textContent = '보내는 중…';
    const r = await sendPush({ action: 'custom', team_id: me.team.id, title: form.title.value.trim(), body: form.body.value.trim(), url: form.url.value });
    btn.disabled = false;
    if (r.error) { msg.textContent = `보내지 못했습니다: ${r.error}`; return; }
    msg.textContent = `✅ ${r.users}명(${r.sent}대 기기)에게 보냈습니다.`;
    form.reset();
  });
}
