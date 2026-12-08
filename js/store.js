// 데이터 저장소: 지금은 브라우저 localStorage 사용.
// 나중에 서버/DB(예: Supabase, Firebase)로 바꿀 때 이 파일만 교체하면 됩니다.

const KEY = 'passione-data-v1';


const seed = {
  members: [
    { id: 'm1', name: '김민수', number: 7, position: 'FW' },
    { id: 'm2', name: '이준호', number: 10, position: 'MF' },
    { id: 'm3', name: '박성진', number: 4, position: 'DF' },
    { id: 'm4', name: '최현우', number: 1, position: 'GK' },
  ],
  matches: [
    { id: 'g1', date: '2026-12-13', time: '08:00', opponent: 'FC 블루윙즈', place: '한강공원 축구장', type: '친선' },
    { id: 'g2', date: '2026-12-20', time: '07:00', opponent: '', place: '학교 운동장', type: '훈련' },
  ],
  attendance: {}, // { [matchId]: { [memberId]: 'yes' | 'maybe' | 'no' } }
  dues: {
    amount: 30000,          // 월 회비
    dueDay: 15,             // 납부 기한 (매월 n일)
    account: '카카오뱅크 0000-00-0000000 (총무 홍길동)',
    paid: {},               // { 'YYYY-MM': { [memberId]: true } }
  },
  notices: [
    { id: 'n1', title: '12월 회비 납부 안내', body: '12월 회비는 15일까지 총무에게 납부해 주세요.', date: '2026-12-01', pinned: true },
  ],
};

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...structuredClone(seed), ...JSON.parse(raw) }; // 새로 생긴 항목은 기본값으로 채움
  } catch (e) {
    console.warn('저장된 데이터를 읽지 못해 기본값으로 시작합니다.', e);
  }
  return structuredClone(seed);
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export const uid = () => Math.random().toString(36).slice(2, 10);

export const store = {
  get: () => state,
  update(fn) {
    fn(state);
    save();
  },
  reset() {
    state = structuredClone(seed);
    save();
  },
};

// 공용 헬퍼
export const today = () => new Date().toISOString().slice(0, 10);

export function sortedMatches() {
  return [...state.matches].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

export function nextMatch() {
  return sortedMatches().find((m) => m.date >= today()) || null;
}

export function formatDate(d) {
  const dt = new Date(d + 'T00:00:00');
  const w = ['일', '월', '화', '수', '목', '금', '토'][dt.getDay()];
  return `${dt.getMonth() + 1}/${dt.getDate()}(${w})`;
}

export function escapeHtml(s = '') {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function matchLabel(m) {
  return m.type === '훈련' ? '팀 훈련' : `vs ${m.opponent || '상대 미정'}`;
}
