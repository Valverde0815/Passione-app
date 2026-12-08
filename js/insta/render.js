// 인스타 이미지 그리기. 위치/크기는 layout.js에서 조정합니다.
import { SIZE, FONT, RED, LAYOUT, TEAM_NAME, HANDLE } from './layout.js';
import { formationSlots } from './formation.js';
import { formatDate } from '../store.js';

const imageCache = {};

function loadTemplate(src) {
  if (!(src in imageCache)) {
    imageCache[src] = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null); // 파일 없으면 기본 배경
      img.src = src;
    });
  }
  return imageCache[src];
}

export async function drawPost(canvas, kind, data) {
  canvas.width = SIZE.w;
  canvas.height = SIZE.h;
  const ctx = canvas.getContext('2d');
  const L = LAYOUT[kind];
  const tpl = await loadTemplate(L.template);
  if (document.fonts?.ready) await document.fonts.ready;

  if (tpl) ctx.drawImage(tpl, 0, 0, SIZE.w, SIZE.h);
  else drawDefaultBackground(ctx);

  DRAW[kind](ctx, L, data);
  return !!tpl; // 템플릿 사용 여부
}

const DRAW = {
  result(ctx, L, { match }) {
    const { us, them } = match.result;
    const r = match.record || {};
    put(ctx, L.title, L.title.text);
    put(ctx, L.date, `${formatDate(match.date)} · ${match.place}`);
    put(ctx, L.home, TEAM_NAME);
    put(ctx, L.away, match.opponent || '상대팀');
    put(ctx, L.score, `${us} : ${them}`);
    put(ctx, L.outcome, us > them ? 'WIN' : us < them ? 'LOSE' : 'DRAW');
    const lines = scorerLines(r.goals || [], L.scorers.maxLines);
    lines.forEach((line, i) => put(ctx, { ...L.scorers, y: L.scorers.y + i * L.scorers.lineHeight }, line));
    if (r.mom) put(ctx, L.mom, `MOM  ${r.mom}`);
  },

  lineup(ctx, L, { match, members }) {
    const r = match.record || {};
    put(ctx, L.title, L.title.text);
    put(ctx, L.sub, [formatDate(match.date), `vs ${match.opponent || '상대팀'}`, r.formation].filter(Boolean).join(' · '));
    const p = L.pitch;
    if (p.drawLines) drawPitch(ctx, p);
    const numberOf = Object.fromEntries(members.map((mb) => [mb.name, mb.number]));
    formationSlots(r.formation).forEach((slot, i) => {
      const name = (r.lineup || [])[i];
      const x = p.x + slot.x * p.w;
      const y = p.y + slot.y * p.h;
      ctx.beginPath();
      ctx.arc(x, y, L.player.dot, 0, Math.PI * 2);
      ctx.fillStyle = L.player.dotColor;
      ctx.fill();
      const num = name in numberOf ? String(numberOf[name]) : '';
      if (num) put(ctx, { x, y, size: L.player.dot, color: '#fff', bold: true }, num);
      put(ctx, { ...L.player, x, y: y + L.player.dot + L.player.size * 0.8, maxWidth: p.w / 4 }, name || '-');
    });
    if (r.subs?.length) put(ctx, L.subs, `${L.subs.label}  ${r.subs.join(' · ')}`);
  },

  preview(ctx, L, { match }) {
    put(ctx, L.title, L.title.text);
    put(ctx, L.date, `${formatDate(match.date)} ${match.time}`);
    put(ctx, L.place, match.place);
    put(ctx, L.home, TEAM_NAME);
    put(ctx, L.vs, match.type === '훈련' ? 'TRAINING' : 'VS');
    put(ctx, L.away, match.type === '훈련' ? '팀 훈련' : match.opponent || '상대 미정');
  },

  notice(ctx, L, { notice }) {
    put(ctx, L.title, L.title.text);
    put(ctx, L.heading, notice.title);
    wrap(ctx, L.body, notice.body);
  },
};

// 득점자 줄: 골마다 한 줄, 줄 수가 넘치면 선수별로 묶음
export function scorerLines(goals, maxLines = 99) {
  const sorted = [...goals].sort((a, b) => (a.minute || 999) - (b.minute || 999));
  const perGoal = sorted.map((g) =>
    `${g.scorer}${g.minute ? ` ${g.minute}'` : ''}${g.assist ? ` (도움 ${g.assist})` : ''}`);
  if (perGoal.length <= maxLines) return perGoal;
  const grouped = {};
  sorted.forEach((g) => (grouped[g.scorer] ||= []).push(g.minute ? `${g.minute}'` : ''));
  return Object.entries(grouped).map(([n, ms]) => `${n} ${ms.filter(Boolean).join(' ') || `x${ms.length}`}`).slice(0, maxLines);
}

// ---- 그리기 헬퍼 ----

function put(ctx, o, str) {
  if (!o || str == null || str === '') return;
  ctx.font = `${o.bold ? 'bold ' : ''}${o.size}px ${FONT}`;
  ctx.fillStyle = o.color;
  ctx.textAlign = o.align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(str), o.x, o.y, o.maxWidth);
}

function wrap(ctx, o, str) {
  ctx.font = `${o.size}px ${FONT}`;
  let y = o.y;
  for (const para of String(str).split('\n')) {
    let line = '';
    for (const ch of para) {
      if (ctx.measureText(line + ch).width > o.maxWidth && line) {
        put(ctx, { ...o, y }, line);
        y += o.lineHeight;
        line = ch;
      } else line += ch;
    }
    put(ctx, { ...o, y }, line);
    y += o.lineHeight;
  }
}

function drawDefaultBackground(ctx) {
  const { w, h } = SIZE;
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = RED;
  ctx.fillRect(0, 0, w, 16);
  ctx.globalAlpha = 0.25;
  ctx.beginPath();
  ctx.moveTo(w, h - 420);
  ctx.lineTo(w, h);
  ctx.lineTo(w - 420, h);
  ctx.fill();
  ctx.globalAlpha = 1;
  put(ctx, { x: w / 2, y: 60, size: 32, color: RED, bold: true }, TEAM_NAME);
  put(ctx, { x: w / 2, y: h - 40, size: 28, color: '#666' }, HANDLE);
}

function drawPitch(ctx, p) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(p.x, p.y, p.w, p.h);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + p.h / 2);
  ctx.lineTo(p.x + p.w, p.y + p.h / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x + p.w / 2, p.y + p.h / 2, p.w * 0.11, 0, Math.PI * 2);
  ctx.stroke();
  const bw = p.w * 0.5;
  const bh = p.h * 0.14;
  ctx.strokeRect(p.x + (p.w - bw) / 2, p.y, bw, bh);
  ctx.strokeRect(p.x + (p.w - bw) / 2, p.y + p.h - bh, bw, bh);
  ctx.restore();
}
