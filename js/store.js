// 데이터 저장소
// - 혼자 쓰기 모드(config.js 비어 있음): 이 브라우저 localStorage에 저장, 예시 데이터로 시작
// - 공유 모드(Supabase 설정됨): 임원 모두가 같은 데이터를 봄, 빈 상태로 시작
import { remote } from './remote.js';

const KEY = 'passione-data-v1';
const KEYS = ['members', 'matches', 'attendance', 'notices', 'dues'];

const seed = {
  members: [
    { id: 'm1', name: '김민수', number: 7, position: 'FW' },
    { id: 'm2', name: '이준호', number: 10, position: 'MF' },
    { id: 'm3', name: '박성진', number: 4, position: 'DF' },
    { id: 'm4', name: '최현우', number: 1, position: 'GK' },
  ],
  matches: [
    {
      id: 'g0', date: '2026-12-06', time: '08:00', opponent: 'FC 레드스톰', place: '한강공원 축구장', type: '리그',
      result: { us: 3, them: 1 },
      record: {
        formation: '4-3-3',
        lineup: ['최현우', '박성진', '', '', '', '', '이준호', '', '', '김민수', ''],
        subs: [],
        goals: [
          { scorer: '김민수', minute: 12, assist: '이준호' },
          { scorer: '이준호', minute: 40, assist: '' },
          { scorer: '김민수', minute: 77, assist: '박성진' },
        ],
        mom: '김민수',
      },
    },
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

// 공유 모드 첫 실행 때 DB에 만들어지는 빈 데이터
const blank = {
  members: [],
  matches: [],
  attendance: {},
  notices: [],
  dues: { ...seed.dues, account: '' },
};

const state = remote.enabled ? structuredClone(blank) : loadLocal();
const versions = {};           // 항목별로 내가 마지막으로 본 DB version
let queue = Promise.resolve(); // 저장은 한 번에 하나씩
let onChange = () => {};
let onStatus = () => {};

function loadLocal() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...structuredClone(seed), ...JSON.parse(raw) }; // 새로 생긴 항목은 기본값으로 채움
  } catch (e) {
    console.warn('저장된 데이터를 읽지 못해 기본값으로 시작합니다.', e);
  }
  return structuredClone(seed);
}

function apply(rows) {
  rows.forEach((r) => {
    state[r.key] = r.data;
    versions[r.key] = r.version;
  });
}

export const uid = () => Math.random().toString(36).slice(2, 10);

export const store = {
  get: () => state,

  // 다른 임원이 고친 내용이 반영됐을 때 / 저장 상태가 바뀔 때 알림
  onChange(fn) { onChange = fn; },
  onStatus(fn) { onStatus = fn; },

  // 공유 모드: 로그인 후 DB에서 불러오기. 처음이면 빈 데이터 생성
  async init() {
    let rows = await remote.fetch();
    const missing = KEYS.filter((k) => !rows.some((r) => r.key === k));
    if (missing.length) {
      await remote.insert(missing.map((k) => ({ key: k, data: blank[k] })));
      rows = await remote.fetch();
    }
    apply(rows);
  },

  // 최신 데이터 다시 받기 (앱으로 돌아왔을 때 등)
  async pull() {
    await queue; // 저장 중인 건 끝내고
    apply(await remote.fetch());
  },

  update(fn) {
    const before = Object.fromEntries(KEYS.map((k) => [k, JSON.stringify(state[k])]));
    fn(state);
    if (!remote.enabled) {
      localStorage.setItem(KEY, JSON.stringify(state));
      return;
    }
    const changed = KEYS.filter((k) => JSON.stringify(state[k]) !== before[k]);
    if (changed.length) queue = queue.then(() => push(fn, changed));
  },

  reset() {
    Object.assign(state, structuredClone(seed));
    if (!remote.enabled) localStorage.setItem(KEY, JSON.stringify(state));
  },
};

// DB에 저장. 그 사이 다른 임원이 같은 항목을 고쳤으면(충돌)
// 최신 데이터를 받아 같은 수정(fn)을 다시 적용한 뒤 저장 → 서로 덮어쓰지 않음
async function push(fn, keys) {
  onStatus('saving');
  try {
    let done = false;
    for (let attempt = 0; attempt < 3 && !done; attempt++) {
      const conflicts = [];
      for (const k of keys) {
        const v = await remote.update(k, state[k], versions[k]);
        if (v === null) conflicts.push(k);
        else versions[k] = v;
      }
      if (!conflicts.length) { done = true; break; }

      const fresh = structuredClone(state);
      const rows = await remote.fetch(conflicts);
      rows.forEach((r) => { fresh[r.key] = r.data; versions[r.key] = r.version; });
      try {
        fn(fresh);
      } catch {
        // 예: 내가 고치려던 경기를 다른 임원이 이미 삭제함 → 최신 데이터를 따름
      }
      conflicts.forEach((k) => { state[k] = fresh[k]; });
      onChange();
      keys = conflicts;
    }
    onStatus(done ? 'saved' : 'error');
  } catch (e) {
    console.error(e);
    onStatus('error');
  }
}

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
