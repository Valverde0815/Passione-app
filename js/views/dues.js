// 회비: 1년에 한 번. 회원별 납부 완료 / 미납 / 면제(사유)
// 데이터: dues.years['2026'][회원id] = { status: 'paid' | 'exempt', reason }  (없으면 미납)
import { store, escapeHtml, activeMembers } from '../store.js';
import { duesMsg } from '../messages.js';
import { shareText } from '../share.js';
import { remote } from '../remote.js';
import { me } from '../me.js';
import { sendPush } from '../push.js';
import { toast } from '../ui.js';

const STATUS = { paid: '납부 완료', unpaid: '미납', exempt: '면제' };
const thisYear = () => String(new Date().getFullYear());

export function renderDues(app, year = thisYear()) {
  const s = store.get();
  const d = s.dues;
  const rec = d.years?.[year] || {};
  const members = activeMembers();
  const statusOf = (mb) => rec[mb.id]?.status || 'unpaid';
  const by = (st) => members.filter((mb) => statusOf(mb) === st);
  const years = [...new Set([...Object.keys(d.years || {}), thisYear(), String(+thisYear() + 1)])].sort().reverse();

  app.innerHTML = `
    <h2>회비</h2>
    <select id="year" style="width:100%">
      ${years.map((y) => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}년 회비</option>`).join('')}
    </select>
    <p class="summary">
      ✅ 납부 완료 <b>${by('paid').length}</b> · ❌ 미납 <b>${by('unpaid').length}</b> · 🙏 면제 <b>${by('exempt').length}</b>
      / ${members.length}명
    </p>
    <div class="card">
      ${members.map((mb) => {
        const st = statusOf(mb);
        return `
        <div class="att-row" style="flex-wrap:wrap;gap:6px">
          <span>${mb.number != null && mb.number !== '' ? `#${mb.number} ` : ''}${escapeHtml(mb.name)}</span>
          <span class="att-btns">
            ${Object.entries(STATUS).map(([k, label]) => `
              <button data-member="${mb.id}" data-st="${k}" class="${st === k ? `on-${k}` : ''}">${label}</button>`).join('')}
          </span>
          ${st === 'exempt' ? `<input data-reason="${mb.id}" value="${escapeHtml(rec[mb.id]?.reason || '')}" placeholder="면제 사유 (예: 군 복무, 유학)" style="flex-basis:100%" />` : ''}
        </div>`;
      }).join('') || '<p class="empty">회원이 없습니다.</p>'}
    </div>
    <button id="share" style="width:100%">💬 회비 안내 카톡 보내기 (미납자)</button>

    ${remote.enabled && by('unpaid').length ? `
      <h2>🔔 미납자에게 앱 알림</h2>
      <div class="card" id="remind">
        <p class="meta">알림을 보낼 사람을 고르세요. 금액·기한·계좌가 함께 갑니다.</p>
        <label class="check"><input type="checkbox" id="remind-all" checked /> 전체 선택</label>
        ${by('unpaid').map((mb) => `
          <label class="check remind-row"><input type="checkbox" data-remind="${mb.id}" checked />
            ${mb.number != null && mb.number !== '' ? `#${mb.number} ` : ''}${escapeHtml(mb.name)}
            <span class="meta" data-app="${mb.id}"></span></label>`).join('')}
        <button id="remind-send" style="width:100%;margin-top:8px">선택한 사람에게 알림 보내기</button>
        <p class="meta" id="remind-msg"></p>
      </div>` : ''}

    <h2>회비 설정</h2>
    <form class="card" id="dues-form">
      <div class="row">
        <label>연회비 (원) <input name="amount" type="number" min="0" step="1000" value="${d.amount ?? ''}" /></label>
        <label>납부 기한 <input name="deadline" type="date" value="${d.deadline || ''}" /></label>
      </div>
      <input name="account" value="${escapeHtml(d.account || '')}" placeholder="입금 계좌 (은행 계좌번호 예금주)" />
      <button type="submit" class="ghost">저장</button>
    </form>
  `;

  const rerender = () => renderDues(app, year);

  app.querySelector('#year').addEventListener('change', (e) => renderDues(app, e.target.value));

  app.querySelectorAll('[data-st]').forEach((b) =>
    b.addEventListener('click', () => {
      store.update((st) => {
        const y = ((st.dues.years ||= {})[year] ||= {});
        const id = b.dataset.member;
        if (b.dataset.st === 'unpaid') delete y[id];
        else y[id] = { status: b.dataset.st, reason: b.dataset.st === 'exempt' ? (y[id]?.reason || '') : '' };
      });
      rerender();
      if (b.dataset.st === 'exempt') app.querySelector(`[data-reason="${b.dataset.member}"]`)?.focus();
    }));

  app.querySelectorAll('[data-reason]').forEach((el) =>
    el.addEventListener('change', () => {
      store.update((st) => {
        const r = st.dues.years?.[year]?.[el.dataset.reason];
        if (r) r.reason = el.value.trim();
      });
    }));

  app.querySelector('#share').addEventListener('click', () =>
    shareText(duesMsg(year, d, by('unpaid').map((mb) => mb.name))));

  // 미납자 알림: 앱에 가입해 명단과 연결된 사람만 받을 수 있음
  const remind = app.querySelector('#remind');
  if (remind) {
    const boxes = [...remind.querySelectorAll('[data-remind]')];
    const sendBtn = remind.querySelector('#remind-send');
    const count = () => { sendBtn.textContent = `선택한 ${boxes.filter((b) => b.checked && !b.disabled).length}명에게 알림 보내기`; };
    remind.querySelector('#remind-all').addEventListener('change', (e) => { boxes.forEach((b) => { if (!b.disabled) b.checked = e.target.checked; }); count(); });
    boxes.forEach((b) => b.addEventListener('change', count));
    count();
    remote.from('team_members').select('member_id').eq('team_id', me.team.id).in('role', ['member', 'officer'])
      .then(({ data }) => {
        const linked = new Set((data || []).map((x) => x.member_id).filter(Boolean));
        boxes.forEach((b) => {
          if (linked.has(b.dataset.remind)) return;
          b.checked = false; b.disabled = true;
          remind.querySelector(`[data-app="${b.dataset.remind}"]`).textContent = '· 앱 미가입 (카톡으로)';
        });
        count();
      });
    sendBtn.addEventListener('click', async () => {
      const ids = boxes.filter((b) => b.checked && !b.disabled).map((b) => b.dataset.remind);
      if (!ids.length) { toast('알림 받을 사람을 골라 주세요.'); return; }
      if (!confirm(`${year}년 회비 안내 알림을 ${ids.length}명에게 보낼까요?`)) return;
      sendBtn.disabled = true;
      await store.flush(); // 방금 바꾼 납부 상태가 저장된 뒤에 보냄
      const r = await sendPush({ action: 'dues_remind', team_id: me.team.id, year, member_ids: ids });
      sendBtn.disabled = false;
      remind.querySelector('#remind-msg').textContent = r.error
        ? `보내지 못했습니다: ${r.error}`
        : `✅ ${r.users}명에게 보냈습니다.${r.linked > r.users ? ` (${r.linked - r.users}명은 앱 알림을 꺼 둬서 못 받음 → 카톡으로)` : ''}`;
    });
  }

  app.querySelector('#dues-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    store.update((st) => Object.assign(st.dues, { amount: +f.amount, deadline: f.deadline, account: f.account.trim() }));
    toast('저장했습니다.');
    rerender();
  });
}
