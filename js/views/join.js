// 카카오 로그인 후: 가입 신청 → 임원 승인 대기 (거절되면 다시 신청)
import { remote } from '../remote.js';
import { me } from '../me.js';
import { escapeHtml } from '../store.js';

export function renderJoin(app, onDone) {
  if (me.role === 'pending') {
    app.innerHTML = `
      <div class="login">
        <p class="login-title">승인 대기 중</p>
        <div class="card">
          <p>가입 신청: <b>${escapeHtml(me.reqName)}</b>${me.reqNumber ? ` · 등번호 ${escapeHtml(me.reqNumber)}` : ''}</p>
          <p class="meta">임원이 명단과 확인한 뒤 승인하면 이용할 수 있습니다.</p>
        </div>
        <button id="check">승인 됐는지 확인</button>
        <button id="edit" class="ghost">신청 내용 고치기</button>
      </div>`;
    app.querySelector('#check').addEventListener('click', onDone);
    app.querySelector('#edit').addEventListener('click', () => form(app, onDone));
    return;
  }
  form(app, onDone);
}

function form(app, onDone) {
  app.innerHTML = `
    <div class="login">
      <p class="login-title">가입 신청</p>
      ${me.role === 'rejected' ? '<p class="error">신청이 승인되지 않았습니다. 이름과 등번호를 확인해 다시 신청하거나 임원에게 문의하세요.</p>' : ''}
      <form class="card" id="join-form">
        <p class="meta">파시오네 명단에 있는 이름과 등번호를 적어 주세요. 임원이 확인 후 승인합니다.</p>
        <input name="name" placeholder="이름" value="${escapeHtml(me.reqName)}" maxlength="30" required />
        <input name="number" placeholder="등번호 (없으면 비워 두기)" value="${escapeHtml(me.reqNumber)}" inputmode="numeric" maxlength="5" />
        <button type="submit">신청하기</button>
        <p class="meta" id="msg"></p>
      </form>
    </div>`;
  const f = app.querySelector('#join-form');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = app.querySelector('#msg');
    msg.textContent = '신청 중…';
    try {
      await remote.rpc('request_join', { p_name: f.name.value.trim(), p_number: f.number.value.trim() });
      onDone();
    } catch (x) {
      msg.textContent = `신청하지 못했습니다: ${x.message}`;
    }
  });
}
