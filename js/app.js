import { renderSchedule } from './views/schedule.js';
import { renderAttendance } from './views/attendance.js';
import { renderNotices } from './views/notices.js';
import { renderInsta } from './views/insta.js';
import { renderDues } from './views/dues.js';

const routes = {
  schedule: renderSchedule,
  attendance: renderAttendance,
  notices: renderNotices,
  dues: renderDues,
  insta: renderInsta,
};

const app = document.getElementById('app');

function router() {
  const [name, param] = location.hash.replace(/^#\/?/, '').split('/');
  const route = routes[name] ? name : 'schedule';
  document.querySelectorAll('.tabbar a').forEach((a) => {
    a.classList.toggle('active', a.dataset.route === route);
  });
  routes[route](app, param);
}

window.addEventListener('hashchange', router);
router();
