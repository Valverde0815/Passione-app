// 팀 찾기(초대 코드 · 이름 검색) → 가입 신청 / 새 팀 만들기
import { remote } from '../remote.js';
import { me } from '../me.js';
import { escapeHtml } from '../store.js';
import { splitKits } from './team-settings.js';
import { regionPicker, bindRegionPickers } from '../regions.js';

// 팀을 바꿀 때는 새로 불러옴 (팀마다 데이터가 다름)
export function switchTeam(id, hash = '') {
  localStorage.setItem('passione-team', id);
  location.href = location.pathname + hash;
}

export function renderTeamFinder(app, { first = false } = {}) {
  const others = me.teams.filter((t) => t.id !== me.team?.id);
  app.innerHTML = `
    <div class="login">
      ${first ? '<p class="login-title">팀 선택</p><p class="meta">초대 코드를 받았다면 입력하세요. 팀 이름으로 찾을 수도 있습니다.</p>'
              : `<p class="meta"><a href="#/me">← 내 정보</a></p><h2>다른 팀 가입 · 새 팀 만들기</h2>`}
      ${others.length ? `
        <div class="card">
          <b>내 팀</b>
          ${others.map((t) => `
            <div class="att-row"><span>${escapeHtml(t.name)} <span class="meta">${{ officer: '임원', member: '회원', pending: '승인 대기', rejected: '거절' }[t.role]}</span></span>
            <button class="ghost" data-switch="${t.id}">이 팀으로</button></div>`).join('')}
        </div>` : ''}
      <form class="card" id="find">
        <b>팀 찾기</b>
        <div class="row">
          <input name="q" placeholder="초대 코드 (예: K7P-3QX) 또는 팀 이름" required style="flex:3" />
          <button type="submit" style="flex:1">찾기</button>
        </div>
        <div id="results"></div>
      </form>
      <details class="archive" ${first ? '' : 'open'}>
        <summary>＋ 새 팀 만들기</summary>
        <form class="card" id="create">
          <p class="meta">만든 사람이 팀의 첫 임원이 됩니다. 만든 뒤 관리 → 팀 설정에서 초대 코드를 회원들에게 보내세요.</p>
          <input name="team" placeholder="팀 이름 (예: FC 한강)" minlength="2" maxlength="30" required />
          <label>연고지 (시·도 → 시·군·구)</label>
          ${regionPicker('region', '', { required: true })}
          <input name="kits" placeholder="유니폼 색, 쉼표로 (예: 검정, 흰색)" maxlength="80" required />
          <input name="name" placeholder="내 이름" maxlength="30" required />
          <input name="number" placeholder="내 등번호 (없으면 비워 두기)" inputmode="numeric" maxlength="5" />
          <button type="submit">팀 만들기</button>
          <p class="meta" id="create-msg"></p>
        </form>
      </details>
    </div>`;

  app.querySelectorAll('[data-switch]').forEach((b) => b.addEventListener('click', () => switchTeam(b.dataset.switch)));
  bindRegionPickers(app);

  const results = app.querySelector('#results');
  app.querySelector('#find').addEventListener('submit', async (e) => {
    e.preventDefault();
    results.innerHTML = '<p class="meta">찾는 중…</p>';
    let list;
    try { list = await remote.rpc('find_team', { p_query: e.target.q.value }); } catch (x) {
      results.innerHTML = `<p class="error">${escapeHtml(x.message)}</p>`;
      return;
    }
    results.innerHTML = (list || []).map((t) => `
      <div class="att-row"><span>${escapeHtml(t.name)}</span>
        <button type="button" data-pick="${t.id}" data-name="${escapeHtml(t.name)}">${me.teams.some((x) => x.id === t.id) ? '이미 가입' : '가입 신청'}</button></div>`).join('')
      || '<p class="meta">찾는 팀이 없습니다. 초대 코드를 확인하거나 2글자 이상으로 검색하세요.</p>';
    results.querySelectorAll('[data-pick]').forEach((b) =>
      b.addEventListener('click', () => {
        if (me.teams.some((x) => x.id === b.dataset.pick)) return switchTeam(b.dataset.pick);
        joinForm(app, b.dataset.pick, b.dataset.name);
      }));
  });

  app.querySelector('#create').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const msg = app.querySelector('#create-msg');
    f.querySelector('[type=submit]').disabled = true;
    msg.textContent = '만드는 중…';
    try {
      const id = await remote.rpc('create_team', {
        p_name: f.team.value.trim(), p_my_name: f.name.value.trim(), p_my_number: f.number.value.trim(),
        p_region: f.region.value.trim(), p_kits: splitKits(f.kits.value),
      });
      switchTeam(id, '#/team'); // 새 팀 → 팀 설정(초대 코드) 화면으로
    } catch (x) {
      msg.textContent = `만들지 못했습니다: ${x.message}`;
      f.querySelector('[type=submit]').disabled = false;
    }
  });
}

// 팀 가입 신청 (이름 · 등번호)
export function joinForm(app, teamId, teamName, { name = '', number = '', rejected = false } = {}) {
  app.innerHTML = `
    <div class="login">
      <p class="login-title">${escapeHtml(teamName)}</p>
      ${rejected ? '<p class="error">신청이 승인되지 않았습니다. 이름과 등번호를 확인해 다시 신청하거나 팀 임원에게 문의하세요.</p>' : ''}
      <form class="card" id="join-form">
        <p class="meta">팀 명단에 있는 이름과 등번호를 적어 주세요. 팀 임원이 확인 후 승인합니다.</p>
        <input name="name" placeholder="이름" value="${escapeHtml(name)}" maxlength="30" required />
        <input name="number" placeholder="등번호 (없으면 비워 두기)" value="${escapeHtml(number)}" inputmode="numeric" maxlength="5" />
        <button type="submit">가입 신청</button>
        <p class="meta" id="msg"></p>
      </form>
      <button class="ghost" id="back">다른 팀 찾기</button>
    </div>`;
  app.querySelector('#back').addEventListener('click', () => renderTeamFinder(app, { first: !me.member }));
  const f = app.querySelector('#join-form');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = app.querySelector('#msg');
    msg.textContent = '신청 중…';
    try {
      await remote.rpc('join_team', { p_team: teamId, p_name: f.name.value.trim(), p_number: f.number.value.trim() });
      switchTeam(teamId);
    } catch (x) {
      msg.textContent = `신청하지 못했습니다: ${x.message}`;
    }
  });
}
