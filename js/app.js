// 한 앱, 역할별 기능: 회원(일정·공지·투표·내 정보) + 임원(관리 탭과 편집 기능)
import { renderSchedule } from './views/schedule.js';
import { renderNotices } from './views/notices.js';
import { renderPolls } from './views/polls.js';
import { renderMe } from './views/me.js';
import { renderAdmin } from './views/admin.js';
import { renderMembers } from './views/members.js';
import { renderAttendance } from './views/attendance.js';
import { renderInsta } from './views/insta.js';
import { renderDues } from './views/dues.js';
import { renderMatch } from './views/match.js';
import { renderLogin } from './views/login.js';
import { renderJoin } from './views/join.js';
import { store } from './store.js';
import { registerServiceWorker } from './push.js';
import { remote } from './remote.js';
import { me, setMe } from './me.js';

const MEMBER_ROUTES = { schedule: renderSchedule, notices: renderNotices, polls: renderPolls, me: renderMe };
const OFFICER_ROUTES = {
  admin: renderAdmin, members: renderMembers, attendance: renderAttendance,
  dues: renderDues, insta: renderInsta, match: renderMatch,
};
// 탭에 없는 화면은 어느 탭에 속하는지
const PARENT = { match: 'schedule', attendance: 'admin', dues: 'admin', insta: 'admin', members: 'admin' };

const TABS = [
  ['schedule', '📅', '일정'],
  ['notices', '📢', '공지'],
  ['polls', '🗳️', '투표'],
  ['admin', '🛠️', '관리', true],
  ['me', '👤', '내 정보'],
];

const app = document.getElementById('app');
const tabbar = document.querySelector('.tabbar');
const statusEl = document.getElementById('status');
const logoutBtn = document.getElementById('logout');

const routes = () => (me.officer ? { ...MEMBER_ROUTES, ...OFFICER_ROUTES } : MEMBER_ROUTES);

function currentRoute() {
  const [name, param] = location.hash.replace(/^#\/?/, '').split('/');
  return { route: routes()[name] ? name : 'schedule', param: param && decodeURIComponent(param) };
}

function router() {
  const { route, param } = currentRoute();
  const tab = PARENT[route] || route;
  tabbar.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.dataset.route === tab));
  routes()[route](app, param);
}

// 다른 사람이 바꾼 내용을 화면에 반영. 입력 중일 때는 건드리지 않음
function refreshIfIdle() {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  if (currentRoute().route !== 'match' && !typing) router();
}

const STATUS = { saving: '저장 중…', saved: '저장됨', error: '⚠ 저장 실패 · 새로고침 해 주세요' };

let started = false;

async function boot() {
  if (!remote.enabled) {
    setMe({ role: 'officer' }); // 혼자 쓰기 모드: 이 브라우저 = 임원
    return start();
  }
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
    setMe(await remote.rpc('my_role'));
  } catch (e) {
    // member.sql을 아직 실행하지 않은 DB: 예전처럼 임원 계정만 사용
    console.warn('my_role 없음 → 임원 전용 모드', e);
    setMe({ role: 'officer' });
  }

  if (!me.member) {
    tabbar.hidden = true;
    renderJoin(app, boot); // 가입 신청 / 승인 대기 / 거절
    return;
  }

  if (me.officer) {
    try {
      await store.init();
    } catch (e) {
      console.error(e);
      app.innerHTML = '<p class="empty">데이터를 불러오지 못했습니다.<br>새로고침 하거나 관리자에게 문의해 주세요.</p>';
      return;
    }
    store.onStatus((st) => (statusEl.textContent = STATUS[st] || ''));
    store.onChange(refreshIfIdle);
  }
  start();
}

function start() {
  tabbar.innerHTML = TABS.filter(([, , , officerOnly]) => !officerOnly || me.officer)
    .map(([route, icon, label]) => `<a href="#/${route}" data-route="${route}">${icon}<span>${label}</span></a>`)
    .join('');
  tabbar.hidden = false;
  if (started) return router();
  started = true;
  window.addEventListener('hashchange', router);
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !remote.enabled) return;
    try {
      if (me.officer) await store.pull();
      refreshIfIdle(); // 회원 화면은 그릴 때마다 서버에서 새로 받음
    } catch (e) { console.error(e); }
  });
  router();
}

logoutBtn.addEventListener('click', async () => {
  await remote.signOut();
  location.hash = '';
  location.reload();
});

registerServiceWorker();
boot();
