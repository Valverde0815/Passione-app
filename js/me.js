// 로그인한 사람 + 지금 보고 있는 팀
// role(이 팀에서): officer(임원) / member(회원) / pending(승인 대기) / rejected(거절) / none(팀 없음)
export const me = {
  teams: [],        // 내가 속한 팀 전부 (my_teams)
  team: null,       // 지금 팀 { id, name, color, insta, code(임원만) }
  role: 'none',
  memberId: null,   // 이 팀 명단(club_data.members)의 내 id
  name: '',
  kakao: true,
  reqName: '',
  reqNumber: '',
  get officer() { return this.role === 'officer'; },
  get member() { return this.role === 'officer' || this.role === 'member'; },
};

const LAST = 'passione-team';

// 팀 고르기: 알림에서 온 ?team= → 마지막으로 본 팀 → 승인된 첫 팀 → 아무 팀
export function setTeams(list, preferred) {
  me.teams = list;
  const pick = list.find((t) => t.id === preferred)
    || list.find((t) => t.id === localStorage.getItem(LAST))
    || list.find((t) => t.role === 'member' || t.role === 'officer')
    || list[0];
  useTeam(pick);
}

export function useTeam(t) {
  me.team = t ? { id: t.id, name: t.name, color: t.color, insta: t.insta, code: t.code, region: t.region || '', kits: t.kits || [] } : null;
  Object.assign(me, {
    role: t?.role || 'none', memberId: t?.member_id || null, name: t?.my_name || '',
    reqName: t?.req_name || '', reqNumber: t?.req_number || '',
  });
  if (t) localStorage.setItem(LAST, t.id);
}

// 혼자 쓰기 모드 등
export function setMe(r) {
  Object.assign(me, { role: r.role, memberId: r.member_id || null, name: r.name || '' });
}
