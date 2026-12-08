import { renderSchedule } from './views/schedule.js';
import { renderAttendance } from './views/attendance.js';
import { renderNotices } from './views/notices.js';
import { renderInsta } from './views/insta.js';
import { renderDues } from './views/dues.js';
import { renderMatch } from './views/match.js';
import { renderLogin } from './views/login.js';
import { store } from './store.js';
import { remote } from './remote.js';

const routes = {
  schedule: renderSchedule,
  attendance: renderAttendance,
  notices: renderNotices,
  dues: renderDues,
  insta: renderInsta,
  match: renderMatch, // 탭에는 없음: 일정 → 기록 입력
};

const app = document.getElementById('app');
const tabbar = document.querySelector('.tabbar');
const statusEl = document.getElementById('status');
const logoutBtn = document.getElementById('logout');

function currentRoute() {
  const [name, param] = location.hash.replace(/^#\/?/, '').split('/');
  return { route: routes[name] ? name : 'schedule', param };
}

function router() {
  const { route, param } = currentRoute();
  document.querySelectorAll('.tabbar a').forEach((a) => {
    a.classList.toggle('active', a.dataset.route === (route === 'match' ? 'schedule' : route));
  });
  routes[route](app, param);
}

// 다른 임원이 바꾼 내용을 화면에 반영. 입력 중일 때는 건드리지 않음
function refreshIfIdle() {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  if (currentRoute().route !== 'match' && !typing) router();
}

const STATUS = { saving: '저장 중…', saved: '저장됨', error: '⚠ 저장 실패 · 새로고침 해 주세요' };

async function boot() {
  if (remote.enabled) {
    app.innerHTML = '<p class="empty">불러오는 중…</p>';
    await remote.init();
    if (!(await remote.session())) {
      tabbar.hidden = true;
      logoutBtn.hidden = true;
      renderLogin(app, boot);
      return;
    }
    logoutBtn.hidden = false;
    try {
      await store.init();
    } catch (e) {
      console.error(e);
      app.innerHTML = `<p class="empty">데이터를 불러오지 못했습니다.<br>
        임원 명단(officers)에 등록된 이메일인지 관리자에게 확인해 주세요.</p>`;
      return;
    }
    store.onStatus((st) => (statusEl.textContent = STATUS[st] || ''));
    store.onChange(refreshIfIdle);
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible') return;
      try { await store.pull(); refreshIfIdle(); } catch (e) { console.error(e); }
    });
  }
  tabbar.hidden = false;
  window.addEventListener('hashchange', router);
  router();
}

logoutBtn.addEventListener('click', async () => {
  await remote.signOut();
  location.reload();
});

boot();
