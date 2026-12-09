// 지금 팀에서 승인 대기 / 거절 상태일 때
import { me } from '../me.js';
import { escapeHtml } from '../store.js';
import { joinForm, renderTeamFinder, switchTeam } from './teams.js';

export function renderJoin(app, onDone) {
  if (me.role === 'rejected') {
    joinForm(app, me.team.id, me.team.name, { name: me.reqName, number: me.reqNumber, rejected: true });
    return;
  }
  const others = me.teams.filter((t) => t.id !== me.team.id && (t.role === 'member' || t.role === 'officer'));
  app.innerHTML = `
    <div class="login">
      <p class="login-title">승인 대기 중</p>
      <div class="card">
        <p><b>${escapeHtml(me.team.name)}</b> 가입 신청: ${escapeHtml(me.reqName)}${me.reqNumber ? ` · 등번호 ${escapeHtml(me.reqNumber)}` : ''}</p>
        <p class="meta">팀 임원이 명단과 확인한 뒤 승인하면 이용할 수 있습니다.</p>
      </div>
      <button id="check">승인 됐는지 확인</button>
      <button id="edit" class="ghost">신청 내용 고치기</button>
      <button id="other" class="ghost">다른 팀 찾기 · 새 팀 만들기</button>
      ${others.map((t) => `<button class="ghost" data-switch="${t.id}">${escapeHtml(t.name)}(으)로 이동</button>`).join('')}
    </div>`;
  app.querySelector('#check').addEventListener('click', onDone);
  app.querySelector('#edit').addEventListener('click', () =>
    joinForm(app, me.team.id, me.team.name, { name: me.reqName, number: me.reqNumber }));
  app.querySelector('#other').addEventListener('click', () => renderTeamFinder(app, { first: true }));
  app.querySelectorAll('[data-switch]').forEach((b) => b.addEventListener('click', () => switchTeam(b.dataset.switch)));
}
