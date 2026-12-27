// ─────────────────────────────────────────────────────────────
// 인스타 이미지 레이아웃 — "FC_PASSIONE_경기업로드_템플릿.pptx"를 그대로 옮긴 값
//
// 단위: 1080×1350 이미지 기준 픽셀 (PPT pt × 4/3)
// box: { x, y, w, h }  글상자 위치·크기
// anchor: 'ctr'(세로 가운데) | 't'(위)    align: 'l' | 'ctr' | 'r'
// spc: 글자 간격(px)    lnSpc: 줄 간격(px)    tabs: [번호 끝 위치(오른쪽 정렬), 이름 시작 위치]
//
// 배경(assets/templates/)은 PPT 슬라이드 배경 이미지입니다. 글자는 앱이 그립니다.
// 폰트: 한글 = KFA 고딕, 영문·숫자 = LaLiga (css/fonts.css)
// ─────────────────────────────────────────────────────────────

export const SIZE = { w: 1080, h: 1350 };
export const FONT = '"LaLiga Players", "KFA Gothic", sans-serif';

export const C = {
  pink: '#FF2EA6',
  white: '#FFFFFF',
  gray: '#96969E',
  dim: '#5F5F66',
  ink: '#0F080C',
  light: '#DCDCE1',
  light2: '#CDCDD2',
  oppRing: '#962660',
};

export const TEAM_NAME = 'FC PASSIONE';
export const EST = 'EST. 2022';

// 이미지 위 대회명: 구분 → 표시 이름 (라운드는 뒤에 "1R"처럼 붙음)
export const COMPETITION = {
  K7: '강남구 K7 리그',
  서울시민리그: '서울시민리그',
  친선: '친선 경기',
  풋살: '풋살',
  자체전: '자체전',
};

// ── 라인업 리스트형 (슬라이드 1) ──
export const LINEUP = {
  template: 'assets/templates/lineup.png',
  oppCircle: { box: { x: 704, y: 78, w: 86, h: 86 }, ring: C.oppRing, ringWidth: 3, size: 26, color: C.white },
  title:     { box: { x: 580, y: 196, w: 275, h: 80 }, align: 'l', size: 72, color: C.white, text: 'STARTING' },
  titleXI:   { box: { x: 865, y: 190, w: 120, h: 102 }, align: 'l', size: 92, color: C.pink, text: 'XI' },
  label:     { box: { x: 740, y: 293, w: 300, h: 42 }, align: 'r', size: 28, bold: true, color: C.gray, text: '선발 라인업' },
  opponent:  { box: { x: 580, y: 340, w: 460, h: 45 }, align: 'l', size: 30, color: C.pink, spc: 1 },
  comp:      { box: { x: 580, y: 384, w: 460, h: 36 }, align: 'l', size: 24, color: C.gray },
  starters: {
    box: { x: 580, y: 448, w: 460, h: 545 }, lnSpc: 49, tabs: [96, 124],
    num: { size: 34, color: C.pink }, name: { size: 36, bold: true, color: C.white },
  },
  captain:   { d: 28, fill: C.pink, size: 19, color: C.ink, gap: 10 }, // 주장 번호 왼쪽
  coach: {
    box: { x: 640, y: 987, w: 400, h: 46 }, align: 'r',
    label: { size: 25, bold: true, color: C.pink, text: '감독  ' }, name: { size: 31, bold: true, color: C.white },
  },
  subsLabel: { box: { x: 580, y: 1070, w: 300, h: 33 }, align: 'l', size: 22, color: C.pink, spc: 3, text: 'SUBSTITUTES' },
  subs: {
    cols: [{ x: 580, y: 1113, w: 230, h: 120 }, { x: 810, y: 1113, w: 230, h: 120 }], lnSpc: 38, tabs: [36, 48],
    num: { size: 24, color: C.gray }, name: { size: 26, color: C.light },
  },
  footer: { box: { x: 90, y: 1300, w: 900, h: 27 }, align: 'ctr', size: 18, color: C.dim, spc: 3, sep: '  ·  ' },
};

// ── 경기 결과 WIN / DRAW / LOSS (슬라이드 6~8) ──
export const RESULT = {
  template: {
    WIN: 'assets/templates/result-win.png',
    DRAW: 'assets/templates/result-draw.png',
    LOSS: 'assets/templates/result-loss.png',
  },
  comp:   { box: { x: 90, y: 227, w: 900, h: 42 }, align: 'ctr', size: 28, color: C.pink, spc: 4 }, // 한글 단어는 굵게
  title:  { box: { x: 90, y: 270, w: 900, h: 96 }, align: 'ctr', size: 64, color: C.white, spc: 4, text: 'FULL TIME' },
  badge: {
    y: 420, h: 58, size: 40, spc: 4,
    WIN: { x: 460, w: 160, fill: C.pink, color: C.ink },
    DRAW: { x: 445, w: 190, fill: C.gray, color: C.white },
    LOSS: { x: 451, w: 179, fill: '#787880', color: C.white },
  },
  usScore:   { box: { x: 260, y: 570, w: 260, h: 240 }, align: 'ctr', size: 200 }, // 진 쪽은 회색
  dash:      { box: { x: 500, y: 610, w: 80, h: 160 }, align: 'ctr', size: 120, color: C.dim, text: '-' },
  themScore: { box: { x: 560, y: 570, w: 260, h: 240 }, align: 'ctr', size: 200 },
  usName:    { box: { x: 245, y: 844, w: 290, h: 51 }, align: 'ctr', size: 34, color: C.pink, spc: 1 },
  themName:  { box: { x: 545, y: 844, w: 290, h: 51 }, align: 'ctr', size: 34, color: C.gray, spc: 1 },
  goalsLabel: { box: { x: 440, y: 934, w: 200, h: 33 }, align: 'ctr', size: 22, bold: true, color: C.pink, spc: 6, text: '득점' },
  usGoals: {
    box: { x: 300, y: 988, w: 230, h: 168 }, lnSpc: 42, tabs: [60, 76],
    min: { size: 27, color: C.pink }, name: { size: 27, color: C.white },
  },
  themGoals: {
    box: { x: 600, y: 988, w: 230, h: 168 }, lnSpc: 42, tabs: [60, 76],
    min: { size: 27, color: C.gray }, name: { size: 27, color: C.light2 },
  },
  footer: { box: { x: 90, y: 1273, w: 900, h: 30 }, align: 'ctr', size: 20, spc: 4, color: C.dim, teamColor: C.gray, sep: '   ·   ' },
};

// ── 경기 예고 (PPT에 없는 틀: 같은 배경·색으로 맞춤) ──
export const PREVIEW = {
  template: 'assets/templates/base.png',
  comp:     { box: { x: 90, y: 227, w: 900, h: 42 }, align: 'ctr', size: 28, color: C.pink, spc: 4 },
  title:    { box: { x: 90, y: 270, w: 900, h: 96 }, align: 'ctr', size: 64, color: C.white, spc: 4, text: 'MATCH DAY' },
  usName:   { box: { x: 90, y: 560, w: 900, h: 80 }, align: 'ctr', size: 60, color: C.pink, spc: 2 },
  vs:       { box: { x: 90, y: 650, w: 900, h: 80 }, align: 'ctr', size: 48, color: C.dim, text: 'VS' },
  themName: { box: { x: 90, y: 740, w: 900, h: 80 }, align: 'ctr', size: 60, color: C.white, spc: 2 },
  date:     { box: { x: 90, y: 930, w: 900, h: 50 }, align: 'ctr', size: 40, color: C.white },
  place:    { box: { x: 90, y: 990, w: 900, h: 44 }, align: 'ctr', size: 30, color: C.gray },
  footer:   RESULT.footer,
};


// ── 라인업 피치형 (슬라이드 2~5) ──
// 선수 원의 왼쪽 위 좌표. 순서: GK → 수비(왼→오) → 미드 → 공격 — 경기 편집 화면의 배치 칸 순서와 같음
// "3-4-1-2"처럼 줄마다 인원을 적으면 자리를 계산합니다 (PPT의 4-2-3-1·4-4-2·4-3-3·3-5-2 좌표와 같은 규칙)
const XS = { 1: [506], 2: [311, 701], 3: [246, 506, 766], 4: [214, 408, 604, 798], 5: [194, 350, 506, 662, 818] };
const DEF = { 2: ['LCB', 'RCB'], 3: ['LCB', 'CB', 'RCB'], 4: ['LB', 'LCB', 'RCB', 'RB'], 5: ['LWB', 'LCB', 'CB', 'RCB', 'RWB'] };
const MID = { 1: ['CM'], 2: ['LCM', 'RCM'], 3: ['LCM', 'CM', 'RCM'], 4: ['LM', 'LCM', 'RCM', 'RM'], 5: ['LWB', 'LCM', 'CM', 'RCM', 'RWB'] };
const DM = { 1: ['CDM'], 2: ['LDM', 'RDM'] };
const AM = { 1: ['CAM'], 2: ['LAM', 'RAM'], 3: ['LW', 'CAM', 'RW'] };
const FW = { 1: ['ST'], 2: ['LS', 'RS'], 3: ['LW', 'ST', 'RW'], 4: ['LW', 'LS', 'RS', 'RW'] };

export const FORMATIONS = [
  '4-4-2', '4-3-3', '4-2-3-1', '4-1-4-1', '4-3-1-2', '4-1-2-1-2', '4-2-2-2', '4-4-1-1', '4-5-1',
  '3-4-3', '3-4-1-2', '3-4-2-1', '3-5-2', '3-5-1-1', '5-3-2', '5-4-1',
];

// "3-4-1-2" → 자리 11개 [{ role, x, y }]. 형식이 틀리면 null (줄 3~5개, 줄마다 1~5명, 합 10명)
export function formationSlots(name) {
  const lines = String(name || '').split('-').map(Number);
  if (lines.length < 3 || lines.length > 5 || lines.some((k) => !Number.isInteger(k) || k < 1 || k > 5)) return null;
  if (lines.reduce((a, b) => a + b, 0) !== 10 || lines[0] < 2 || lines.at(-1) > 4) return null;
  const n = lines.length;
  const back = n >= 4 ? 934 : 886;
  const mids = lines.slice(1, -1);
  const slots = [{ role: 'GK', x: 506, y: 1076 }];
  lines.forEach((k, i) => {
    const y = Math.floor(back - ((back - 506) * i) / (n - 1));
    let roles = MID[k];
    if (i === 0) roles = DEF[k];
    else if (i === n - 1) roles = FW[k];
    else if (k === 5 && lines[0] >= 4) roles = ['LM', 'LCM', 'CM', 'RCM', 'RM']; // 풀백이 있으면 윙백이 아님
    else if (mids.length > 1 && i === 1 && DM[k]) roles = DM[k];
    else if (mids.length > 1 && i === n - 2 && AM[k]) roles = AM[k];
    XS[k].forEach((x, j) => slots.push({ role: roles[j], x, y }));
  });
  return slots;
}

export const PITCH = {
  template: 'assets/templates/base.png',
  comp:     RESULT.comp,
  title:    { box: { x: 90, y: 270, w: 900, h: 96 }, align: 'ctr', size: 64, color: C.white, spc: 2, text: 'STARTING LINEUP' },
  opponent: { box: { x: 90, y: 359, w: 900, h: 54 }, align: 'ctr', size: 36, color: C.pink, spc: 2 },
  player: {
    d: 68, fill: C.pink, ring: C.white, ringWidth: 3, num: { size: 34, color: C.ink },
    plate: { dx: -20, dy: 76, w: 108, h: 38, radius: 8, fill: '#0C0A0E', ring: '#781E4E', ringWidth: 1, size: 25, bold: true, color: C.white },
  },
  captain: { dx: 48, dy: -18, d: 28, fill: C.white, ring: C.pink, ringWidth: 2, size: 18, color: C.pink }, // 주장 원 오른쪽 위
  coach: {
    box: { x: 90, y: 1200, w: 900, h: 45 }, align: 'ctr',
    label: { size: 27, bold: true, color: C.pink, spc: 2, text: '감독' }, name: { size: 30, bold: true, color: C.white },
  },
  footer: RESULT.footer,
};
