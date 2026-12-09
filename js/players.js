// 경기 기록 속 선수 = "명단 회원" 또는 "그 경기 용병"을 가리키는 참조
//   { m: 회원id }  명단 회원
//   { g: 용병id }  이 경기의 용병 (match.record.guests)
//   { og: true }   상대 자책골 (득점자 자리에만)
// 이름·번호가 바뀌어도 기록이 따라가도록 이름 대신 id를 저장합니다.

const OWN_GOAL = ['자책', '자책골', 'og', 'OG'];

// "7", "#7", "김민수", "7 김민수" → 참조. 못 찾으면 null
export function resolvePlayer(text, members, guests = [], { allowOwnGoal = false } = {}) {
  const t = String(text || '').trim();
  if (!t) return null;
  if (allowOwnGoal && OWN_GOAL.includes(t)) return { og: true };

  const num = t.match(/^#?(\d+)/);
  const name = t.replace(/^#?\d+\s*번?\s*/, '').trim(); // "10번"도 허용
  if (name) {
    const m = members.find((x) => x.name === name);
    if (m) return { m: m.id };
    const g = guests.find((x) => x.name === name);
    if (g) return { g: g.id };
  }
  if (num) {
    const m = members.find((x) => String(x.number) === num[1]);
    if (m && (!name || m.name === name)) return { m: m.id };
    const g = guests.find((x) => x.number !== '' && String(x.number) === num[1]);
    if (g && (!name || g.name === name)) return { g: g.id };
  }
  return null;
}

// 쉼표·줄바꿈으로 구분. "1 4 5 7"처럼 번호만 띄어 쓴 것도 허용
export function splitTokens(text) {
  return String(text || '')
    .split(/[,\n]+/)
    .flatMap((t) => (/^\s*#?\d+번?(\s+#?\d+번?)+\s*$/.test(t) ? t.trim().split(/\s+/) : [t.trim()]))
    .filter(Boolean);
}

export function resolveList(text, members, guests) {
  const refs = [];
  const missing = [];
  for (const tok of splitTokens(text)) {
    const ref = resolvePlayer(tok, members, guests);
    if (ref) refs.push(ref);
    else missing.push(tok);
  }
  return { refs, missing };
}

export function playerInfo(ref, members, guests = []) {
  if (!ref) return null;
  if (ref.og) return { name: '자책골', number: '', guest: false, og: true };
  if (ref.m) {
    const m = members.find((x) => x.id === ref.m);
    return m ? { name: m.name, number: m.number, guest: false } : { name: '(삭제된 회원)', number: '' };
  }
  if (ref.g) {
    const g = guests.find((x) => x.id === ref.g);
    return g ? { name: g.name, number: g.number ?? '', guest: true } : null;
  }
  return null;
}

// 인스타·공지용 이름: 명단 구분 표시를 뺀 실제 이름
//   "임승현A" → "임승현", "최재혁 (씨재)" → "최재혁", "김도형A " → "김도형"
export function cleanName(name) {
  return String(name || '')
    .trim()
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/([가-힣])[A-Z]$/, '$1')
    .trim();
}

// 앱 화면용: "#7 김민수", "홍길동(용병)"
// clean: true → 인스타·공지용 "김민수" (번호·구분 표시·용병 표시 없음)
export function playerLabel(ref, members, guests, { number = true, clean = false } = {}) {
  const p = playerInfo(ref, members, guests);
  if (!p) return '';
  if (clean) return p.og ? '자책골' : cleanName(p.name);
  const num = number && p.number !== '' && p.number != null ? `#${p.number} ` : '';
  return `${num}${p.name}${p.guest ? '(용병)' : ''}`;
}

// 입력칸에 다시 채울 글자
export function refText(ref, members, guests) {
  const p = playerInfo(ref, members, guests);
  if (!p) return '';
  if (p.og) return '자책골';
  return p.guest || p.number === '' ? p.name : `${p.number} ${p.name}`;
}

export const sameRef = (a, b) => !!a && !!b && a.m === b.m && a.g === b.g && !!a.og === !!b.og;

// 득점 줄: 골마다 한 줄, 넘치면 선수별로 묶음
export function scorerLines(record, members, maxLines = 99, { clean = false } = {}) {
  const guests = record?.guests || [];
  const goals = [...(record?.goals || [])].sort((a, b) => (a.minute || 999) - (b.minute || 999));
  const name = (ref) => playerLabel(ref, members, guests, { number: false, clean });
  const perGoal = goals.map((g) =>
    `${g.minute ? `${g.minute}′ ` : ''}${name(g.scorer)}${g.assist ? ` (도움 ${name(g.assist)})` : ''}`);
  if (perGoal.length <= maxLines) return perGoal;
  const grouped = new Map();
  goals.forEach((g) => {
    const k = name(g.scorer);
    grouped.set(k, [...(grouped.get(k) || []), g.minute ? `${g.minute}′` : '']);
  });
  return [...grouped].map(([n, ms]) => `${n} ${ms.filter(Boolean).join(' ') || `x${ms.length}`}`).slice(0, maxLines);
}
