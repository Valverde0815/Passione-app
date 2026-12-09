// 로그인한 사람의 역할 (supabase/member.sql의 my_role)
// role: officer(임원) / member(회원) / pending(승인 대기) / rejected(거절) / none(가입 신청 전)
export const me = {
  role: 'none',
  memberId: null,   // 명단(club_data.members)의 내 id
  name: '',
  kakao: false,     // 카카오 계정인지 (false면 비상용 아이디 계정)
  reqName: '',
  reqNumber: '',
  get officer() { return this.role === 'officer'; },
  get member() { return this.role === 'officer' || this.role === 'member'; },
};

export function setMe(r) {
  Object.assign(me, {
    role: r.role, memberId: r.member_id || null, name: r.name || '', kakao: !!r.kakao,
    reqName: r.req_name || '', reqNumber: r.req_number || '',
  });
}
