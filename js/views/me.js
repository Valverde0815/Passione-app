// 내 정보: 계정 상태, 푸시 알림 켜기/끄기, 아이폰 홈 화면 추가 안내
import { me } from '../me.js';
import { remote } from '../remote.js';
import { escapeHtml, activeMembers } from '../store.js';
import { copyText } from '../share.js';
import { switchTeam } from './teams.js';
import { pushState, enablePush, disablePush, isIOS } from '../push.js';

const ROLE = { officer: '임원', member: '회원' };
const DUES = { paid: '✅ 납부 완료', exempt: '🙏 면제', unpaid: '❌ 미납' };

// 내 회비 (회비 알림을 누르면 이 화면으로 옴)
async function showMyDues(box) {
  const d = await remote.rpc('my_dues', { p_team: me.team.id }).catch(() => null);
  if (!d) return;
  const due = /^\d{4}-\d{2}-\d{2}$/.test(d.deadline || '') ? `${+d.deadline.slice(5, 7)}월 ${+d.deadline.slice(8, 10)}일까지` : '';
  box.innerHTML = `
    <h2>내 회비</h2>
    <div class="card">
      <div class="title">${d.year}년 회비 · ${DUES[d.status] || DUES.unpaid}</div>
      ${d.status === 'unpaid' ? `
        <div class="meta">${[d.amount ? `${Number(d.amount).toLocaleString('ko-KR')}원` : '', due].filter(Boolean).join(' · ')}</div>
        ${d.account ? `<div class="contact">🏦 ${escapeHtml(d.account)}</div>
          <button class="ghost" id="copy-account" style="margin-top:8px">계좌 복사</button>` : ''}
        <p class="meta" style="margin-top:6px">입금한 뒤 총무에게 알려 주세요. 총무가 확인하면 납부 완료로 바뀝니다.</p>` : ''}
    </div>`;
  box.querySelector('#copy-account')?.addEventListener('click', () => copyText(d.account));
}

export async function renderMe(app) {
  const state = remote.enabled ? await pushState().catch(() => 'unsupported') : 'unsupported';
  const push = {
    on: `<p>🔔 이 기기에서 알림을 받고 있습니다.</p><button class="ghost" id="push-off">알림 끄기</button>`,
    off: `<p class="meta">새 일정, 참석 응답 요청, 공지를 이 기기로 알려 드립니다.</p><button id="push-on">🔔 알림 켜기</button>`,
    denied: `<p class="meta">알림이 차단되어 있습니다. ${isIOS() ? '아이폰 설정 → 알림 → 이 앱' : '브라우저 주소창 왼쪽 자물쇠 → 알림'}에서 허용으로 바꾼 뒤 다시 열어 주세요.</p>`,
    'ios-install': `
      <p class="meta">아이폰은 홈 화면에 추가한 앱에서만 알림을 받을 수 있습니다. (iOS 16.4 이상)</p>
      <ol class="guide">
        <li>Safari로 이 주소를 엽니다</li>
        <li>아래쪽 <b>공유 버튼</b>(네모에 위쪽 화살표)을 누릅니다</li>
        <li><b>홈 화면에 추가</b> → 추가</li>
        <li>홈 화면에 생긴 앱 아이콘으로 앱을 열고, 이 화면에서 <b>알림 켜기</b></li>
      </ol>`,
    unsupported: `<p class="meta">이 브라우저는 알림을 지원하지 않습니다. ${isIOS() ? 'iOS 16.4 이상으로 업데이트한 뒤 Safari에서 홈 화면에 추가해 주세요.' : '안드로이드는 크롬에서 열어 주세요.'}</p>`,
  }[state];

  app.innerHTML = `
    <h2>내 정보</h2>
    <div class="card">
      <div class="title">${escapeHtml(me.name || (me.kakao ? '이름 없음' : '임원 공용 계정'))}
        <span class="badge ${me.officer ? 'red' : ''}">${escapeHtml(me.team?.name || '')} ${ROLE[me.role] || ''}</span></div>
      <div class="meta">${me.kakao ? '카카오 로그인' : '아이디 로그인 (비상용)'}${me.memberId ? ' · 명단 연결됨' : ' · 명단 미연결 (참석 응답 불가)'}</div>
    </div>
    <div id="my-dues"></div>
    <h2>내 팀</h2>
    <div class="card">
      ${me.teams.map((t) => `
        <div class="att-row">
          <span>${escapeHtml(t.name)} <span class="meta">${{ officer: '임원', member: '회원', pending: '승인 대기', rejected: '거절' }[t.role]}</span></span>
          ${t.id === me.team?.id ? '<span class="meta">지금 보는 팀</span>' : `<button class="ghost" data-switch="${t.id}">이 팀으로</button>`}
        </div>`).join('')}
      <a class="ghost-link" href="#/teams">＋ 다른 팀 가입 · 새 팀 만들기</a>
    </div>
    ${me.officer && !me.memberId && remote.enabled ? `
      <h2>명단에서 나 선택</h2>
      <div class="card" style="display:grid;gap:8px">
        <p class="meta">명단과 연결해야 일정 탭에서 참석 응답을 할 수 있습니다.</p>
        <select id="link-select">
          <option value="">명단에서 선택…</option>
          ${activeMembers().slice().sort((a, b) => a.name.localeCompare(b.name, 'ko')).map((m) => `
            <option value="${m.id}">${m.number !== '' && m.number != null ? `#${m.number} ` : ''}${escapeHtml(m.name)}</option>`).join('')}
        </select>
        <button id="link-me">연결하기</button>
      </div>` : ''}
    <h2>알림</h2>
    <div class="card">${push}<p class="meta" id="msg"></p></div>
    ${!isIOS() && state !== 'ios-install' ? `
      <details class="archive">
        <summary>홈 화면에 앱처럼 추가하기</summary>
        <div class="card"><p class="meta">크롬 오른쪽 위 ⋮ → <b>홈 화면에 추가</b> (또는 <b>앱 설치</b>)</p></div>
      </details>` : ''}
    <button class="ghost" id="logout2" style="width:100%;margin-top:12px">로그아웃</button>
    <details class="archive" style="margin-top:16px">
      <summary class="meta">계정 관리</summary>
      <div class="card" style="display:grid;gap:8px">
        ${me.team ? `<button class="ghost" id="leave">${escapeHtml(me.team.name)} 나가기</button>` : ''}
        <button class="ghost danger" id="delete-account">회원 탈퇴 (계정 삭제)</button>
        <p class="meta">탈퇴하면 로그인 정보·알림 설정·팀 가입 정보가 삭제됩니다. 팀 명단과 지난 경기 기록 속 이름은 팀 기록으로 남습니다.
          <a href="privacy.html" target="_blank">개인정보처리방침</a></p>
      </div>
    </details>
  `;
  const msg = app.querySelector('#msg');
  app.querySelector('#link-me')?.addEventListener('click', async () => {
    const id = app.querySelector('#link-select').value;
    if (!id) return alert('명단에서 본인을 선택해 주세요.');
    try {
      await remote.rpc('link_me', { p_team: me.team.id, p_member: id });
      switchTeam(me.team.id, '#/me'); // 다시 불러오기
    } catch (x) { alert(`연결하지 못했습니다: ${x.message}`); }
  });
  app.querySelector('#push-on')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    msg.textContent = '설정 중…';
    try { await enablePush(); renderMe(app); } catch (x) { msg.textContent = `알림을 켜지 못했습니다: ${x.message}`; e.target.disabled = false; }
  });
  app.querySelector('#push-off')?.addEventListener('click', async () => {
    try { await disablePush(); renderMe(app); } catch (x) { msg.textContent = `알림을 끄지 못했습니다: ${x.message}`; }
  });
  app.querySelector('#logout2').addEventListener('click', () => document.getElementById('logout').click());
  if (remote.enabled && me.memberId) showMyDues(app.querySelector('#my-dues'));
  app.querySelectorAll('[data-switch]').forEach((b) => b.addEventListener('click', () => switchTeam(b.dataset.switch)));
  app.querySelector('#leave')?.addEventListener('click', async () => {
    if (!confirm(`${me.team.name}에서 나갈까요? 다시 들어오려면 가입 신청부터 해야 합니다.`)) return;
    try { await remote.rpc('leave_team', { p_team: me.team.id }); localStorage.removeItem('passione-team'); location.href = location.pathname; }
    catch (x) { alert(x.message); }
  });
  app.querySelector('#delete-account').addEventListener('click', async () => {
    if (!confirm('정말 탈퇴할까요? 계정이 삭제되고 되돌릴 수 없습니다.')) return;
    if (prompt('확인을 위해 "탈퇴"라고 입력해 주세요.') !== '탈퇴') return;
    try {
      await disablePush().catch(() => {});
      await remote.rpc('delete_account');
      await remote.signOut().catch(() => {});
      localStorage.clear();
      alert('탈퇴했습니다. 이용해 주셔서 감사합니다.');
      location.href = location.pathname;
    } catch (x) { alert(`탈퇴하지 못했습니다: ${x.message}`); }
  });
}
