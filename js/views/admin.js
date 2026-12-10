// 관리 탭 (임원만): 출석 관리 · 회비 · 인스타 · 회원 관리 · 알림 · 팀 설정 · 백업
import { remote } from '../remote.js';
import { me } from '../me.js';
import { icon } from '../ui.js';

const ITEMS = [
  ['#/attendance', 'check', '출석 관리', '회원별 참석 체크, 용병, 경기 공지 카톡 문구'],
  ['#/dues', 'wallet', '회비', '연회비 납부 · 미납 · 면제'],
  ['#/insta', 'camera', '인스타 게시물', '경기 예고 · 라인업 · 결과 이미지와 캡션'],
  ['#/members', 'people', '회원 관리', '가입 승인 · 명단 연결 · 임원 지정'],
  ['#/push', 'bell', '알림 보내기', '회원 전체에게 직접 알림'],
  ['#/team', 'gear', '팀 설정', '초대 코드 · 팀 이름 · 연고지 · 유니폼'],
  ['#/backup', 'save', '데이터 백업', '매일 자동 백업 · 내려받기 · 되돌리기'],
];

export async function renderAdmin(app) {
  app.innerHTML = `
    <h2>관리</h2>
    ${ITEMS.filter(([href]) => href !== '#/insta' || me.team?.insta).map(([href, ic, title, desc]) => `
      <a class="card admin-link" href="${href}">
        <span class="admin-icon">${icon(ic)}</span>
        <span><span class="title">${title} <span class="badge red" data-count="${href}" hidden></span></span>
        <span class="meta">${desc}</span></span>
      </a>`).join('')}
  `;
  // 가입 신청 수 표시
  if (!remote.enabled) return;
  const { count } = await remote.from('team_members').select('user_id', { count: 'exact', head: true })
    .eq('team_id', me.team.id).eq('role', 'pending');
  const badge = app.querySelector('[data-count="#/members"]');
  if (badge && count) { badge.textContent = `신청 ${count}`; badge.hidden = false; }
}
