import { remote } from '../remote.js';
import { ID_DOMAIN } from '../config.js';

// 아이디 → 로그인용 이메일 (이메일 전체를 입력하면 그대로)
const toEmail = (id) => (id.includes('@') ? id : `${id}@${ID_DOMAIN}`).toLowerCase();

export function renderLogin(app, onDone) {
  app.innerHTML = `
    <h2>임원 로그인</h2>
    <form class="card" id="login-form">
      <input name="id" placeholder="아이디" autocomplete="username" autocapitalize="none" spellcheck="false" required />
      <input name="password" type="password" placeholder="비밀번호" autocomplete="current-password" required />
      <button type="submit">로그인</button>
      <p class="meta" id="msg">계정은 관리자가 만들어 드립니다.</p>
    </form>
  `;
  const form = app.querySelector('#login-form');
  const msg = app.querySelector('#msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    msg.textContent = '로그인 중…';
    try {
      await remote.signIn(toEmail(f.id.trim()), f.password);
      onDone();
    } catch {
      msg.textContent = '아이디 또는 비밀번호가 맞지 않습니다.';
    }
  });
}
