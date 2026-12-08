import { store, escapeHtml } from '../store.js';
import { duesMsg } from '../messages.js';
import { shareText } from '../share.js';

const thisMonth = () => new Date().toISOString().slice(0, 7);

export function renderDues(app, month = thisMonth()) {
  const s = store.get();
  const d = s.dues;
  const paid = d.paid[month] || {};
  const unpaid = s.members.filter((mb) => !paid[mb.id]);

  app.innerHTML = `
    <h2>회비</h2>
    <input type="month" id="month" value="${month}" style="width:100%" />
    <p class="summary">납부 <b>${s.members.length - unpaid.length}</b> / ${s.members.length}명
      · 미납 <b>${unpaid.length}</b>명</p>
    <div class="card">
      ${s.members.map((mb) => `
        <div class="att-row">
          <span>${escapeHtml(mb.name)}</span>
          <span class="att-btns">
            <button data-member="${mb.id}" class="${paid[mb.id] ? 'on-yes' : ''}">${paid[mb.id] ? '납부 완료' : '미납'}</button>
          </span>
        </div>`).join('') || '<p class="empty">회원이 없습니다. 출석 탭에서 추가하세요.</p>'}
    </div>
    <button id="share" style="width:100%">💬 회비 안내 카톡 보내기</button>

    <h2>회비 설정</h2>
    <form class="card" id="dues-form">
      <div class="row">
        <label>월 회비 <input name="amount" type="number" min="0" step="1000" value="${d.amount}" /></label>
        <label>기한(매월 n일) <input name="dueDay" type="number" min="1" max="31" value="${d.dueDay}" /></label>
      </div>
      <input name="account" value="${escapeHtml(d.account)}" placeholder="입금 계좌" />
      <button type="submit" class="ghost">저장</button>
    </form>
  `;

  app.querySelector('#month').addEventListener('change', (e) => renderDues(app, e.target.value || thisMonth()));

  app.querySelectorAll('[data-member]').forEach((b) =>
    b.addEventListener('click', () => {
      store.update((st) => {
        const p = (st.dues.paid[month] ||= {});
        if (p[b.dataset.member]) delete p[b.dataset.member];
        else p[b.dataset.member] = true;
      });
      renderDues(app, month);
    }));

  app.querySelector('#share').addEventListener('click', () =>
    shareText(duesMsg(month, d, unpaid.map((mb) => mb.name))));

  app.querySelector('#dues-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    store.update((st) => Object.assign(st.dues, { amount: +f.amount, dueDay: +f.dueDay, account: f.account }));
    alert('저장했습니다.');
    renderDues(app, month);
  });
}
