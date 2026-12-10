// 알림 내역: 위쪽 🔔(안 읽은 수) + 알림 화면. 내역은 send-push 함수가 notifications 표에 저장
import { remote } from '../remote.js';
import { me } from '../me.js';
import { escapeHtml } from '../store.js';
import { LOADING } from '../ui.js';

const bell = document.getElementById('bell');
const KEEP = 50; // 최근 몇 개까지 보여줄지

const ago = (iso) => {
  const min = Math.round((Date.now() - Date.parse(iso)) / 6e4);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  if (min < 24 * 60) return `${Math.floor(min / 60)}시간 전`;
  const d = new Date(iso);
  return min < 7 * 24 * 60 ? `${Math.floor(min / 1440)}일 전` : `${d.getMonth() + 1}/${d.getDate()}`;
};

// 🔔 옆 안 읽은 수
export async function refreshBell() {
  if (!remote.enabled || bell.hidden) return;
  const { count, error } = await remote.from('notifications')
    .select('id', { count: 'exact', head: true }).is('read_at', null);
  if (error) return console.warn(error.message);
  bell.dataset.count = count > 99 ? '99+' : count || '';
}

export async function renderAlerts(app) {
  if (!app.querySelector('.alerts')) app.innerHTML = LOADING;
  let rows;
  try {
    rows = await remote.cached('alerts', async () => {
      const res = await remote.from('notifications').select('id, team_id, title, body, url, created_at, read_at')
        .order('created_at', { ascending: false }).limit(KEEP);
      if (res.error) throw res.error;
      return res.data;
    });
  } catch (e) {
    app.innerHTML = `<p class="empty">알림을 불러오지 못했습니다.<br>${escapeHtml(e.message)}</p>`;
    return;
  }

  app.innerHTML = `
    <div class="alerts">
      <h2>알림</h2>
      ${rows.map((n) => `
        <a class="card alert${n.read_at ? '' : ' unread'}" href="${escapeHtml(n.url || '#/schedule')}" data-team="${escapeHtml(n.team_id || '')}">
          <div class="title">${escapeHtml(n.title)}</div>
          ${n.body ? `<div class="body">${escapeHtml(n.body)}</div>` : ''}
          <div class="meta">${ago(n.created_at)}</div>
        </a>`).join('') || '<p class="empty">받은 알림이 없습니다.</p>'}
      ${rows.length ? '<p class="meta">최근 60일 알림을 보여줘요.</p>' : ''}
    </div>`;

  // 누르면 그 화면으로. 다른 팀 알림이면 그 팀으로 바꿔서 엶 (?team=)
  app.querySelectorAll('a.alert').forEach((a) => a.addEventListener('click', (e) => {
    const url = new URL(a.getAttribute('href'), location.href);
    if (!a.dataset.team || a.dataset.team === me.team?.id) {
      e.preventDefault();
      location.hash = url.hash || '#/schedule';
    }
  }));

  // 열어 본 알림은 읽음으로
  if (rows.some((n) => !n.read_at)) {
    const { error } = await remote.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
    if (error) console.warn(error.message);
  }
  bell.dataset.count = '';
}
