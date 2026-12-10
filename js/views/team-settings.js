// 팀 설정 (임원): 팀 이름 · 팀 색 · 초대 코드(공유 / 새로 만들기)
import { remote } from '../remote.js';
import { me } from '../me.js';
import { escapeHtml } from '../store.js';
import { shareText } from '../share.js';
import { regionPicker, bindRegionPickers } from '../regions.js';
import { toast } from '../ui.js';

// '검정, 흰색 / 핑크' → ['검정', '흰색', '핑크']
export const splitKits = (s) => [...new Set(String(s || '').split(/[,/·\n]+/).map((x) => x.trim().slice(0, 15)).filter(Boolean))];

const APP_URL = 'https://valverde0815.github.io/Passione-app/';

const invite = (code) => `⚽ ${me.team.name} 앱 가입 안내

1) 아래 주소를 열고 [카카오로 시작하기]
${APP_URL}
2) 초대 코드 입력: ${code}
3) 이름 · 등번호 입력 → 임원 승인 후 이용

일정 확인, 참석 응답, 공지, 알림을 앱에서 받을 수 있어요!`;

export function renderTeamSettings(app) {
  const t = me.team;
  app.innerHTML = `
    <p class="meta"><a href="#/admin">← 관리</a></p>
    <h2>초대 코드</h2>
    <div class="card" style="display:grid;gap:8px">
      <div class="invite-code">${escapeHtml(t.code || '-')}</div>
      <p class="meta">회원들이 가입할 때 이 코드를 입력하면 우리 팀으로 신청됩니다. 승인은 관리 → 회원 관리에서.</p>
      <button id="share">💬 가입 안내 카톡 보내기</button>
      <button class="ghost" id="regen">코드 새로 만들기 (예전 코드는 막힘)</button>
    </div>
    <h2>팀 정보</h2>
    <p class="meta">연고지와 유니폼 색은 매칭 때 상대 팀에게 보입니다.</p>
    <form class="card" id="team-form">
      <label>팀 이름<input name="name" value="${escapeHtml(t.name)}" minlength="2" maxlength="30" required style="width:100%;margin-top:4px" /></label>
      <label>연고지 (시·도 → 시·군·구)${t.region ? ` <span class="meta">지금: ${escapeHtml(t.region)}</span>` : ''}</label>
      ${regionPicker('region', t.region || '', { required: true })}
      <label>유니폼 색 (쉼표로 여러 개)<input name="kits" value="${escapeHtml((t.kits || []).join(', '))}" placeholder="예: 검정, 흰색, 핑크" maxlength="80" style="width:100%;margin-top:4px" /></label>
      <label>팀 색 (버튼·강조색)<input type="color" name="color" value="${escapeHtml(t.color || '#FF2EA6')}" style="width:100%;height:44px;margin-top:4px" /></label>
      <button type="submit">저장</button>
      <p class="meta" id="msg"></p>
    </form>
  `;
  bindRegionPickers(app);
  app.querySelector('#share').addEventListener('click', () => shareText(invite(t.code)));
  app.querySelector('#regen').addEventListener('click', async () => {
    if (!confirm('초대 코드를 새로 만들까요? 예전 코드로는 더 이상 가입 신청을 할 수 없습니다.')) return;
    try { t.code = await remote.rpc('regen_team_code', { p_team: t.id }); renderTeamSettings(app); } catch (x) { toast(x.message); }
  });
  app.querySelector('#team-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = e.target.name.value.trim();
    const color = e.target.color.value;
    const region = e.target.region.value.trim();
    const kits = splitKits(e.target.kits.value);
    const { error } = await remote.from('teams').update({ name, color, region, kits }).eq('id', t.id);
    if (error) { app.querySelector('#msg').textContent = `저장하지 못했습니다: ${error.message}`; return; }
    Object.assign(t, { name, color, region, kits });
    document.querySelector('.topbar h1').textContent = name;
    document.documentElement.style.setProperty('--red', color);
    app.querySelector('#msg').textContent = '저장했습니다.';
  });
}
