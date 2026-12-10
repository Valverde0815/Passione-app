// 한 앱, 역할별 기능: 회원(일정·공지·내 정보) + 임원(관리 탭과 편집 기능)
import { renderSchedule } from './views/schedule.js';
import { renderNotices } from './views/notices.js';
import { renderMe } from './views/me.js';
import { renderAdmin } from './views/admin.js';
import { renderMembers } from './views/members.js';
import { renderPushAdmin } from './views/push-admin.js';
import { renderMatching } from './views/matching.js';
import { renderStats } from './views/stats.js';
import { renderBackup } from './views/backup.js';
import { renderAttendance } from './views/attendance.js';
import { renderInsta } from './views/insta.js';
import { renderDues } from './views/dues.js';
import { renderMatch } from './views/match.js';
import { renderLogin } from './views/login.js';
import { renderAlerts, refreshBell } from './views/alerts.js';
import { renderJoin } from './views/join.js';
import { store } from './store.js';
import { registerServiceWorker } from './push.js';
import { remote } from './remote.js';
import { me, setMe, setTeams } from './me.js';
import { renderTeamFinder } from './views/teams.js';
import { renderTeamSettings } from './views/team-settings.js';
import { icon, LOADING } from './ui.js';

const MEMBER_ROUTES = { schedule: renderSchedule, notices: renderNotices, stats: renderStats, me: renderMe, teams: (app) => renderTeamFinder(app), alerts: renderAlerts };
const OFFICER_ROUTES = {
  admin: renderAdmin, members: renderMembers, push: renderPushAdmin, attendance: renderAttendance,
  dues: renderDues, insta: renderInsta, match: renderMatch, team: renderTeamSettings, matching: renderMatching, backup: renderBackup,
};
// 탭에 없는 화면은 어느 탭에 속하는지
const PARENT = { match: 'schedule', attendance: 'admin', dues: 'admin', insta: 'admin', members: 'admin', push: 'admin', team: 'admin', backup: 'admin' };

// 일정이 가운데: 회원 3칸(공지·일정·기록), 임원 5칸(공지·매칭·일정·기록·관리). 내 정보는 위쪽 오른쪽
const TABS = [
  ['notices', '공지'],
  ['matching', '매칭', true],
  ['schedule', '일정'],
  ['stats', '기록'],
  ['admin', '관리', true],
];

const app = document.getElementById('app');
const tabbar = document.querySelector('.tabbar');
const statusEl = document.getElementById('status');
const logoutBtn = document.getElementById('logout');
const bellBtn = document.getElementById('bell');
const meLink = document.getElementById('me-link');
bellBtn.innerHTML = icon('bell');
meLink.innerHTML = icon('me');
const teamTitle = document.querySelector('.topbar h1');

function routes() {
  if (!me.officer) return MEMBER_ROUTES;
  const r = { ...MEMBER_ROUTES, ...OFFICER_ROUTES };
  if (!me.team?.insta) delete r.insta; // 인스타 게시물은 PPT 틀이 있는 팀(파시오네)만
  return r;
}

function currentRoute() {
  const [name, param] = location.hash.replace(/^#\/?/, '').split('/');
  return { route: routes()[name] ? name : 'schedule', param: param && decodeURIComponent(param) };
}

function router() {
  const { route, param } = currentRoute();
  const tab = PARENT[route] || route;
  tabbar.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.dataset.route === tab));
  meLink.classList.toggle('active', route === 'me' || route === 'teams');
  bellBtn.classList.toggle('active', route === 'alerts');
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
  app.innerHTML = LOADING;
  await remote.init();
  if (!(await remote.session())) {
    tabbar.hidden = true;
    logoutBtn.hidden = true;
    renderLogin(app, boot);
    return;
  }
  logoutBtn.hidden = false;
  const am = (await remote.session()).user.app_metadata || {};
  me.kakao = (am.providers || [am.provider]).some((p) => p && p !== 'email');

  // 알림을 누르고 들어오면 ?team=팀ID → 그 팀으로
  const url = new URL(location.href);
  const preferred = url.searchParams.get('team');
  if (preferred) {
    url.searchParams.delete('team');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }

  try {
    setTeams(await remote.rpc('my_teams'), preferred);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<p class="empty">불러오지 못했습니다. 잠시 후 새로고침 해 주세요.<br>${e.message}</p>`;
    return;
  }

  if (!me.team) { // 아직 아무 팀에도 없음 → 팀 찾기 / 만들기
    tabbar.hidden = true;
    renderTeamFinder(app, { first: true });
    return;
  }
  remote.team = me.team.id;
  teamTitle.textContent = me.team.name;
  document.documentElement.style.setProperty('--red', me.team.color || '#FF2EA6');

  if (!me.member) {
    tabbar.hidden = true;
    renderJoin(app, boot); // 이 팀 가입 신청 / 승인 대기 / 거절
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
  tabbar.innerHTML = TABS.filter(([, , officerOnly]) => !officerOnly || me.officer)
    .map(([route, label]) => `<a href="#/${route}" data-route="${route}">${icon(route)}<span>${label}</span></a>`)
    .join('');
  tabbar.hidden = false;
  logoutBtn.hidden = true;
  meLink.hidden = false;
  bellBtn.hidden = !remote.enabled;
  refreshBell();
  if (started) return router();
  started = true;
  window.addEventListener('hashchange', router);
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !remote.enabled) return;
    try {
      if (me.officer) await store.pull();
      refreshIfIdle(); // 회원 화면은 그릴 때마다 서버에서 새로 받음
      refreshBell();
    } catch (e) { console.error(e); }
  });
  // 앱을 연 채로 알림을 받으면 🔔 숫자 갱신 (sw.js가 알려 줌)
  navigator.serviceWorker?.addEventListener('message', (e) => e.data === 'push' && refreshBell());
  router();
}

logoutBtn.addEventListener('click', async () => {
  await remote.signOut();
  location.hash = '';
  location.reload();
});

registerServiceWorker();
boot();
