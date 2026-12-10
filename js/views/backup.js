// 데이터 백업 (임원): 매일 새벽 자동 백업(30일 보관) + 지금 백업 · 내려받기 · 되돌리기 (supabase/extras.sql)
import { remote } from '../remote.js';
import { me } from '../me.js';
import { store, escapeHtml } from '../store.js';
import { toast, LOADING } from '../ui.js';

const KIND = { auto: '자동', manual: '직접', before_restore: '되돌리기 직전' };
const when = (t) => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });
const kb = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);

async function download(id, createdAt) {
  const data = await remote.rpc('get_backup', { p_team: me.team.id, p_id: id });
  const stamp = new Date(createdAt).toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const blob = new Blob([JSON.stringify({ app: '모두의 라커룸', team: me.team.name, created_at: createdAt, ...data }, null, 1)],
    { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob), download: `모두의라커룸-백업-${me.team.name.replace(/[^\p{L}\p{N}_-]+/gu, '_')}-${stamp}.json`,
  });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export async function renderBackup(app) {
  if (!app.querySelector('.backup')) app.innerHTML = LOADING;
  let list;
  try {
    list = await remote.rpc('list_backups', { p_team: me.team.id });
  } catch (e) {
    app.innerHTML = `<p class="empty">백업 목록을 불러오지 못했습니다.<br>${escapeHtml(e.message)}</p>`;
    return;
  }
  app.innerHTML = `
    <div class="backup">
      <h2>데이터 백업</h2>
      <div class="card">
        <p class="meta">매일 새벽 3시에 일정·출석·명단·회비·공지를 자동으로 백업하고 <b>30일</b> 보관합니다. (바뀐 게 없는 날은 건너뜀)</p>
        <button id="now" style="width:100%;margin-top:8px">💾 지금 백업하고 내려받기</button>
        <p class="meta" style="margin-top:6px">내려받은 파일(JSON)은 휴대폰·PC에 따로 보관해 두면 가장 안전합니다.</p>
      </div>
      <h2>백업 목록 <span class="meta">${list.length}개</span></h2>
      ${list.map((b) => `
        <div class="card">
          <div class="att-row">
            <span><b>${when(b.created_at)}</b> <span class="badge">${KIND[b.kind] || b.kind}</span><br>
              <span class="meta">경기 ${b.matches} · 명단 ${b.members}명 · ${kb(b.size)}</span></span>
          </div>
          <div class="row" style="margin-top:8px">
            <button class="ghost" data-down="${b.id}" data-at="${b.created_at}">내려받기</button>
            <button class="ghost" data-restore="${b.id}" data-at="${b.created_at}">이 시점으로 되돌리기</button>
          </div>
        </div>`).join('') || '<p class="empty">아직 백업이 없습니다.</p>'}
    </div>`;

  const busy = async (btn, fn) => {
    btn.disabled = true;
    try { await fn(); } catch (e) { toast(e.message); } finally { btn.disabled = false; }
  };
  app.querySelector('#now').addEventListener('click', (e) => busy(e.target, async () => {
    await store.flush();
    const id = await remote.rpc('backup_now', { p_team: me.team.id });
    await download(id, new Date().toISOString());
    renderBackup(app);
  }));
  app.querySelectorAll('[data-down]').forEach((b) =>
    b.addEventListener('click', () => busy(b, () => download(+b.dataset.down, b.dataset.at))));
  app.querySelectorAll('[data-restore]').forEach((b) =>
    b.addEventListener('click', () => busy(b, async () => {
      const ok = prompt(`${when(b.dataset.at)} 상태로 일정·출석·명단·회비를 되돌립니다.\n그 뒤에 바뀐 내용은 사라집니다. (지금 상태도 자동으로 백업해 두니 다시 되돌릴 수 있어요)\n\n계속하려면 "되돌리기"라고 입력하세요.`);
      if (ok?.trim() !== '되돌리기') return;
      await store.flush();
      await remote.rpc('restore_backup', { p_team: me.team.id, p_id: +b.dataset.restore });
      await store.pull();
      toast('되돌렸습니다. (공지는 그대로 둡니다)');
      renderBackup(app);
    })));
}
