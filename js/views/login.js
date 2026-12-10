// 로그인: 카카오(모든 회원·임원) + 비상용 임원 아이디
// 임원 아이디 로그인은 첫 화면에 보이지 않음. 주소 끝에 #/admin-login 을 붙여 들어올 때만 표시 (비상용·앱 심사용)
import { remote } from '../remote.js';
import { ID_DOMAIN, APP_NAME, APPLE_LOGIN } from '../config.js';
import { escapeHtml } from '../store.js';
import { toast } from '../ui.js';

// 아이디 → 로그인용 이메일 (이메일 전체를 입력하면 그대로)
const toEmail = (id) => (id.includes('@') ? id : `${id}@${ID_DOMAIN}`).toLowerCase();

const KAKAO_ERRORS = {
  KOE205: '카카오 동의항목 설정이 필요합니다. 관리자에게 알려 주세요. (KOE205)',
  KOE006: '카카오 리다이렉트 주소 설정이 맞지 않습니다. 관리자에게 알려 주세요. (KOE006)',
  KOE004: '카카오 로그인이 꺼져 있습니다. 관리자에게 알려 주세요. (KOE004)',
};

const ID_LOGIN_HASH = '#/admin-login';

export function renderLogin(app, onDone) {
  const showIdLogin = location.hash === ID_LOGIN_HASH;
  // 로그인 화면에서 주소만 바꿔도 반영
  window.addEventListener('hashchange', () => {
    if (app.querySelector('.login') && (location.hash === ID_LOGIN_HASH) !== showIdLogin) renderLogin(app, onDone);
  }, { once: true });
  const err = remote.authError || '';
  const known = Object.keys(KAKAO_ERRORS).find((k) => err.includes(k));
  app.innerHTML = `
    <div class="login">
      <img class="login-mark" src="assets/icons/icon-192.png" alt="" />
      <p class="login-title">${escapeHtml(APP_NAME)}</p>
      <p class="meta">축구팀 일정 · 참석 응답 · 공지 · 알림</p>
      <button id="kakao" class="kakao">카카오로 시작하기</button>
      ${APPLE_LOGIN ? '<button id="apple" class="apple"> Apple로 계속하기</button>' : ''}
      ${err ? `<p class="error">${escapeHtml(known ? KAKAO_ERRORS[known] : `로그인에 실패했습니다: ${err}`)}</p>` : ''}
      ${showIdLogin ? `<details class="officer-login" open>
        <summary>임원 아이디로 로그인</summary>
        <form class="card" id="login-form">
          <input name="id" placeholder="아이디" autocomplete="username" autocapitalize="none" spellcheck="false" required />
          <input name="password" type="password" placeholder="비밀번호" autocomplete="current-password" required />
          <button type="submit">로그인</button>
          <p class="meta" id="msg"></p>
        </form>
      </details>` : ''}
      <p class="meta login-foot"></p>
    </div>
  `;
  app.querySelector('#kakao').addEventListener('click', async (e) => {
    e.target.disabled = true;
    e.target.textContent = '카카오로 이동 중…';
    try {
      await remote.signInWithKakao(); // 카카오 화면으로 이동했다가 돌아오면 다시 boot
    } catch (x) {
      e.target.disabled = false;
      e.target.textContent = '카카오로 시작하기';
      toast(`카카오 로그인을 시작하지 못했습니다: ${x.message}`);
    }
  });

  app.querySelector('#apple')?.addEventListener('click', async () => {
    try { await remote.signInWithOAuth('apple'); } catch (x) { toast(`Apple 로그인을 시작하지 못했습니다: ${x.message}`); }
  });
  app.querySelector('.login-foot').innerHTML = '<a href="privacy.html" target="_blank">개인정보처리방침</a>';

  const form = app.querySelector('#login-form');
  if (!form) return;
  const msg = app.querySelector('#msg');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    msg.textContent = '로그인 중…';
    try {
      await remote.signIn(toEmail(f.id.trim()), f.password);
      history.replaceState(null, '', location.pathname + location.search); // 로그인 뒤에는 첫 화면으로
      onDone();
    } catch {
      msg.textContent = '아이디 또는 비밀번호가 맞지 않습니다.';
    }
  });
}
