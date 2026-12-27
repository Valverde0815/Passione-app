// 인스타 이미지 그리기 (경기 예고 · 라인업 · 결과) — 위치·크기·색은 layout.js (PPT 템플릿 값)
import { SIZE, FONT, C, TEAM_NAME, EST, COMPETITION, LINEUP, RESULT, PREVIEW, PITCH, formationSlots } from './layout.js';
import { playerInfo, cleanName } from '../players.js';
import { formatDate } from '../store.js';

// ───────── 데이터 → 표시용 ─────────

export const outcomeOf = (m) => (m.result.us > m.result.them ? 'WIN' : m.result.us < m.result.them ? 'LOSS' : 'DRAW');

export function competitionLabel(m) {
  return `${COMPETITION[m.type] || m.type}${m.round ? ` ${m.round}R` : ''}`;
}

// 상대 약자: 직접 입력한 값, 없으면 상대팀 이름에서 자동 (FC 제외 영문 머리글자 / 한글 앞 두 글자)
export function oppShort(m) {
  if (m.oppShort) return m.oppShort.toUpperCase();
  const name = (m.opponent || '').replace(/\b(F\.?C\.?|C\.?F\.?)\b/gi, '').trim();
  const words = name.match(/[A-Za-z]+/g);
  if (words?.length === 1) return words[0].slice(0, 3).toUpperCase();
  if (words?.length > 1) return words.map((w) => w[0]).join('').slice(0, 3).toUpperCase();
  return [...name.replace(/\s/g, '')].slice(0, 2).join('');
}

const upper = (s) => String(s || '').toUpperCase();

// 등번호 오름차순 (번호 없는 용병은 뒤로) — PPT 메모의 권장 순서
function playersSorted(refs, members, guests) {
  return (refs || [])
    .map((ref) => ({ ref, p: playerInfo(ref, members, guests) }))
    .filter((x) => x.p)
    .map((x) => ({ ...x, p: { ...x.p, name: cleanName(x.p.name) } }))
    .sort((a, b) => (a.p.number === '' || a.p.number == null ? 999 : +a.p.number) - (b.p.number === '' || b.p.number == null ? 999 : +b.p.number));
}

// 이 경기로 만들 수 있는 이미지 (순서 = 게시물 순서)
export const POSTS = [
  { kind: 'preview', label: '경기 예고', ready: () => true },
  { kind: 'lineupList', label: '라인업 (리스트형)', ready: (m) => !!m.record?.starters?.length, need: '선발 명단' },
  { kind: 'lineupPitch', label: '라인업 (포메이션)', ready: (m) => !!formationSlots(m.record?.formation) && m.record?.slots?.some(Boolean), need: '포메이션과 포지션 배치' },
  { kind: 'result', label: '경기 결과', ready: (m) => !!m.result, need: '스코어' },
];

// ───────── 그리기 ─────────

const imageCache = {};
function loadImage(src) {
  imageCache[src] ||= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  return imageCache[src];
}

// 캔버스는 폰트가 다 받아진 뒤에 그려야 기본 글꼴로 나오지 않음
let fontsLoaded = null;
function loadFonts() {
  fontsLoaded ||= Promise.all([
    document.fonts.load('400 40px "KFA Gothic"', '가'),
    document.fonts.load('700 40px "KFA Gothic"', '가'),
    document.fonts.load('400 40px "LaLiga Players"', 'A1'),
  ]).catch(() => {});
  return fontsLoaded;
}

const TEMPLATE = {
  lineupList: () => LINEUP.template,
  lineupPitch: () => PITCH.template,
  result: ({ match }) => RESULT.template[outcomeOf(match)],
  preview: () => PREVIEW.template,
};

export async function drawPost(canvas, kind, data) {
  canvas.width = SIZE.w;
  canvas.height = SIZE.h;
  const ctx = canvas.getContext('2d');
  const [bg] = await Promise.all([loadImage(TEMPLATE[kind](data)), loadFonts()]);
  if (bg) ctx.drawImage(bg, 0, 0, SIZE.w, SIZE.h);
  else { ctx.fillStyle = C.ink; ctx.fillRect(0, 0, SIZE.w, SIZE.h); }
  DRAW[kind](ctx, data);
}

const DRAW = {
  lineupList(ctx, data) { lineupList(ctx, data); },
  lineupPitch(ctx, data) { pitch(ctx, data); },

  result(ctx, data) { result(ctx, data); },
  preview(ctx, data) { preview(ctx, data); },
};

function pitch(ctx, { match, members }) {
  const Pt = PITCH;
  const r = match.record || {};
  const guests = r.guests || [];
  compLine(ctx, Pt.comp, competitionLabel(match));
  text(ctx, Pt.title, Pt.title.text);
  text(ctx, Pt.opponent, `VS ${upper(match.opponent) || 'TBD'}`);

  const pl = Pt.player;
  formationSlots(r.formation).forEach((slot, i) => {
    const ref = (r.slots || [])[i];
    const p = ref && playerInfo(ref, members, guests);
    if (!p) return;
    p.name = cleanName(p.name);
    const cx = slot.x + pl.d / 2;
    const cy = slot.y + pl.d / 2;
    circle(ctx, cx, cy, pl.d / 2, pl.fill, pl.ring, pl.ringWidth);
    text(ctx, { box: { x: slot.x, y: slot.y, w: pl.d, h: pl.d }, align: 'ctr', ...pl.num }, numText(p)); // 용병 등 번호 없으면 빈 원
    const pt = pl.plate;
    const box = { x: slot.x + pt.dx, y: slot.y + pt.dy, w: pt.w, h: pt.h };
    roundRect(ctx, box.x, box.y, box.w, box.h, pt.radius, pt.fill, pt.ring, pt.ringWidth);
    text(ctx, { box: { ...box, x: box.x + 4, w: box.w - 8 }, align: 'ctr', size: pt.size, bold: pt.bold, color: pt.color }, p.name);
    if (r.captain && sameRef(ref, r.captain)) {
      const c = Pt.captain;
      const bx = slot.x + c.dx + c.d / 2;
      const by = slot.y + c.dy + c.d / 2;
      circle(ctx, bx, by, c.d / 2, c.fill, c.ring, c.ringWidth);
      text(ctx, { box: { x: bx - c.d / 2, y: by - c.d / 2, w: c.d, h: c.d }, align: 'ctr', size: c.size, color: c.color }, 'C');
    }
  });

  if (r.coach) runsLine(ctx, Pt.coach.box, [{ ...Pt.coach.label }, { ...Pt.coach.label, text: '  ', bold: false }, { ...Pt.coach.name, text: r.coach }], { align: 'ctr' });
  resultFooter(ctx, Pt.footer, match);
}

function lineupList(ctx, { match, members }) {
    const L = LINEUP;
    const r = match.record || {};
    const guests = r.guests || [];

    // 상대 약자 원
    const o = L.oppCircle;
    ctx.beginPath();
    ctx.arc(o.box.x + o.box.w / 2, o.box.y + o.box.h / 2, o.box.w / 2 - o.ringWidth / 2, 0, Math.PI * 2);
    ctx.strokeStyle = o.ring;
    ctx.lineWidth = o.ringWidth;
    ctx.stroke();
    text(ctx, { ...o, align: 'ctr' }, oppShort(match));

    text(ctx, L.title, L.title.text);
    text(ctx, L.titleXI, L.titleXI.text);
    text(ctx, L.label, L.label.text);
    text(ctx, L.opponent, `VS ${upper(match.opponent) || 'TBD'}`);
    text(ctx, L.comp, competitionLabel(match));

    // 선발: [번호(오른쪽 정렬)] [이름]
    const S = L.starters;
    const starters = playersSorted(r.starters, members, guests);
    const lnSpc = Math.min(S.lnSpc, S.box.h / Math.max(starters.length, 1));
    starters.forEach(({ ref, p }, i) => {
      const base = S.box.y + i * lnSpc + lnSpc * 0.75;
      const num = numText(p);
      tabLine(ctx, S.box.x, base, S.tabs, [{ ...S.num, text: num }], [{ ...S.name, text: p.name }]);
      if (r.captain && sameRef(ref, r.captain)) {
        const numW = runsWidth(ctx, [{ ...S.num, text: num }]);
        const cap = L.captain;
        const cx = S.box.x + S.tabs[0] - numW - cap.gap - cap.d / 2;
        const cy = base - S.num.size * 0.36;
        ctx.beginPath();
        ctx.arc(cx, cy, cap.d / 2, 0, Math.PI * 2);
        ctx.fillStyle = cap.fill;
        ctx.fill();
        text(ctx, { box: { x: cx - cap.d / 2, y: cy - cap.d / 2, w: cap.d, h: cap.d }, align: 'ctr', size: cap.size, color: cap.color }, 'C');
      }
    });

    if (r.coach) runsLine(ctx, L.coach.box, [{ ...L.coach.label }, { ...L.coach.name, text: r.coach }], { align: 'r' });

    // 후보: 왼쪽 열 → 오른쪽 열
    const subs = playersSorted(r.subs, members, guests);
    if (subs.length) {
      text(ctx, L.subsLabel, L.subsLabel.text);
      const U = L.subs;
      const perCol = Math.ceil(subs.length / 2);
      const maxH = 1290 - U.cols[0].y; // 푸터 위까지
      const ls = Math.min(U.lnSpc, maxH / perCol);
      subs.forEach(({ p }, i) => {
        const col = U.cols[i < perCol ? 0 : 1];
        const row = i < perCol ? i : i - perCol;
        tabLine(ctx, col.x, col.y + row * ls + ls * 0.75, U.tabs, [{ ...U.num, text: numText(p) }], [{ ...U.name, text: p.name }]);
      });
    }

    const f = L.footer;
    runsLine(ctx, f.box, [{ ...f, text: [TEAM_NAME, EST, `${match.date.slice(0, 4)} SEASON`].join(f.sep) }], { align: 'ctr' });
}

function result(ctx, { match, members }) {
    const R = RESULT;
    const r = match.record || {};
    const { us, them } = match.result;
    const out = outcomeOf(match);

    compLine(ctx, R.comp, competitionLabel(match));
    text(ctx, R.title, R.title.text);

    const b = { ...R.badge, ...R.badge[out] };
    roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2, b.fill);
    text(ctx, { box: { x: b.x, y: b.y, w: b.w, h: b.h }, align: 'ctr', size: b.size, color: b.color, spc: b.spc }, out);

    text(ctx, { ...R.usScore, color: us < them ? C.gray : C.white }, String(us));
    text(ctx, R.dash, R.dash.text);
    text(ctx, { ...R.themScore, color: them < us ? C.gray : C.white }, String(them));
    text(ctx, R.usName, TEAM_NAME);
    text(ctx, R.themName, upper(match.opponent) || 'OPPONENT');

    const usGoals = [...(r.goals || [])]
      .sort((a, b2) => (a.minute || 999) - (b2.minute || 999))
      .map((g) => ({ minute: g.minute, name: cleanName(playerInfo(g.scorer, members, r.guests || [])?.name || '') }));
    const themGoals = [...(r.oppGoals || [])].sort((a, b2) => (a.minute || 999) - (b2.minute || 999));
    if (usGoals.length || themGoals.length) text(ctx, R.goalsLabel, R.goalsLabel.text);
    goalList(ctx, R.usGoals, usGoals);
    goalList(ctx, R.themGoals, themGoals);

    resultFooter(ctx, R.footer, match);
}

function preview(ctx, { match }) {
    const P = PREVIEW;
    compLine(ctx, P.comp, competitionLabel(match));
    text(ctx, P.title, P.title.text);
    text(ctx, P.usName, TEAM_NAME);
    if (match.type === '자체전') {
      text(ctx, P.themName, '자체전');
    } else {
      text(ctx, P.vs, P.vs.text);
      text(ctx, P.themName, upper(match.opponent) || 'TBD');
    }
    text(ctx, P.date, `${formatDate(match.date)} ${match.time || ''}`.trim());
    text(ctx, P.place, match.place || '');
    resultFooter(ctx, P.footer, match);
}


// ───────── 글자 헬퍼 ─────────
// run = { text, size, bold, color, spc }

const fontOf = (r) => `${r.bold ? 700 : 400} ${r.size}px ${FONT}`;
const numText = (p) => (p.number === '' || p.number == null ? '' : String(p.number));
const sameRef = (a, b) => !!a && !!b && a.m === b.m && a.g === b.g;

function runsWidth(ctx, runs) {
  return runs.reduce((w, r) => {
    ctx.font = fontOf(r);
    return w + ctx.measureText(r.text).width + (r.spc || 0) * [...r.text].length;
  }, 0);
}

function drawRun(ctx, r, x, base) {
  ctx.font = fontOf(r);
  ctx.fillStyle = r.color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (!r.spc) {
    ctx.fillText(r.text, x, base);
    return x + ctx.measureText(r.text).width;
  }
  for (const ch of r.text) {
    ctx.fillText(ch, x, base);
    x += ctx.measureText(ch).width + r.spc;
  }
  return x;
}

// 한 줄을 상자 안에 그림. 넘치면 글자 크기를 줄여서 맞춤
function runsLine(ctx, box, runs, { align = 'l', anchor = 'ctr' } = {}) {
  runs = runs.filter((r) => r.text);
  if (!runs.length) return;
  let w = runsWidth(ctx, runs);
  if (w > box.w) {
    const k = box.w / w;
    runs = runs.map((r) => ({ ...r, size: r.size * k, spc: (r.spc || 0) * k }));
    w = box.w;
  }
  const maxSize = Math.max(...runs.map((r) => r.size));
  let x = align === 'ctr' ? box.x + (box.w - w) / 2 : align === 'r' ? box.x + box.w - w : box.x;
  const base = anchor === 'ctr' ? box.y + box.h / 2 + maxSize * 0.36 : box.y + maxSize;
  for (const r of runs) x = drawRun(ctx, r, x, base);
}

// 스타일 하나짜리 글상자
function text(ctx, o, str) {
  if (str == null || str === '') return;
  runsLine(ctx, o.box, [{ text: String(str), size: o.size, bold: o.bold, color: o.color, spc: o.spc }], { align: o.align, anchor: o.anchor });
}

// PPT 탭 정렬: left 묶음은 tabs[0]에 오른쪽 정렬, right 묶음은 tabs[1]부터 왼쪽 정렬
function tabLine(ctx, x0, base, tabs, left, right) {
  const lw = runsWidth(ctx, left);
  let x = x0 + tabs[0] - lw;
  for (const r of left) x = drawRun(ctx, r, x, base);
  x = x0 + tabs[1];
  for (const r of right) x = drawRun(ctx, r, x, base);
}

// 대회명: 한글 단어는 굵게, 영문·숫자는 보통 (PPT 결과 슬라이드 방식)
function compLine(ctx, o, label) {
  const words = label.split(' ');
  runsLine(ctx, o.box, words.map((wd, i) => ({
    text: wd + (i < words.length - 1 ? ' ' : ''), size: o.size, color: o.color, spc: o.spc, bold: /[가-힣]/.test(wd),
  })), { align: o.align });
}

// 득점 목록: [분′(오른쪽 정렬)] [이름]
function goalList(ctx, G, goals) {
  if (!goals.length) return;
  const maxH = 1260 - G.box.y; // 푸터 위까지
  const ls = Math.min(G.lnSpc, maxH / goals.length);
  goals.forEach((g, i) => {
    const base = G.box.y + i * ls + ls * 0.75;
    const left = g.minute ? [{ ...G.min, text: String(g.minute) }, { ...G.min, bold: true, text: '′' }] : [];
    tabLine(ctx, G.box.x, base, G.tabs, left, [{ ...G.name, text: g.name || '' }]);
  });
}

function resultFooter(ctx, f, match) {
  const runs = [
    { text: TEAM_NAME, size: f.size, spc: f.spc, color: f.teamColor || f.color },
    { text: f.sep, size: f.size, spc: f.spc, color: f.color },
    { text: EST, size: f.size, spc: f.spc, color: f.color },
    { text: f.sep, size: f.size, spc: f.spc, color: f.color },
    { text: `${String(match.date).slice(0, 4)} SEASON`, size: f.size, spc: f.spc, color: f.color },
  ];
  runsLine(ctx, f.box, runs, { align: 'ctr' });
}

function circle(ctx, cx, cy, rad, fill, ring, ringWidth) {
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = ringWidth; ctx.stroke(); }
}

function roundRect(ctx, x, y, w, h, rad, fill, ring, ringWidth) {
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = ringWidth; ctx.stroke(); }
}

