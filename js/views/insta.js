import { store, sortedMatches, nextMatch, formatDate, escapeHtml, matchLabel } from '../store.js';

// 인스타그램 피드 세로 비율(4:5)
const W = 1080;
const H = 1350;
const RED = '#c8102e';
const FONT = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';

const TEMPLATES = {
  preview: '경기 예고',
  result: '경기 결과',
  attendance: '참석 명단',
  notice: '공지',
};

export function renderInsta(app) {
  const s = store.get();
  const matches = sortedMatches();
  const played = matches.filter((m) => m.result);

  app.innerHTML = `
    <h2>인스타 자료 만들기</h2>
    <div class="card" style="display:grid;gap:8px">
      <select id="tpl">
        ${Object.entries(TEMPLATES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
      </select>
      <select id="item"></select>
    </div>
    <canvas id="cv" width="${W}" height="${H}"></canvas>
    <div class="row">
      <button id="download">이미지 저장 (PNG)</button>
      <button id="copy" class="ghost">캡션 복사</button>
    </div>
    <h2>캡션</h2>
    <textarea id="caption" class="caption"></textarea>
  `;

  const tplEl = app.querySelector('#tpl');
  const itemEl = app.querySelector('#item');
  const cv = app.querySelector('#cv');
  const captionEl = app.querySelector('#caption');

  function fillItems() {
    const tpl = tplEl.value;
    let options = [];
    if (tpl === 'notice') {
      options = s.notices.map((n) => [n.id, n.title]);
    } else {
      const list = tpl === 'result' ? played : matches;
      options = list.map((m) => [m.id, `${formatDate(m.date)} · ${matchLabel(m)}`]);
    }
    itemEl.innerHTML = options.length
      ? options.map(([id, label]) => `<option value="${id}">${escapeHtml(label)}</option>`).join('')
      : '<option value="">(선택할 항목 없음)</option>';
    if (tpl !== 'notice' && tpl !== 'result') {
      const nm = nextMatch();
      if (nm) itemEl.value = nm.id;
    }
    draw();
  }

  function draw() {
    const ctx = cv.getContext('2d');
    const tpl = tplEl.value;
    const id = itemEl.value;
    drawBase(ctx, TEMPLATES[tpl]);

    if (!id) {
      text(ctx, '데이터가 없습니다', W / 2, H / 2, 56, '#888');
      captionEl.value = '';
      return;
    }

    if (tpl === 'notice') {
      const n = s.notices.find((x) => x.id === id);
      text(ctx, n.title, W / 2, 420, 72, '#fff', 'bold', W - 160);
      wrap(ctx, n.body, W / 2, 560, 44, W - 200, '#ddd');
      captionEl.value = `📢 ${n.title}\n\n${n.body}\n\n#FCPASSIONE #패시오네 #축구동호회`;
      return;
    }

    const m = matches.find((x) => x.id === id);
    text(ctx, formatDate(m.date) + ' ' + m.time, W / 2, 380, 64, '#fff', 'bold');
    text(ctx, '📍 ' + m.place, W / 2, 460, 40, '#bbb');

    if (tpl === 'preview') {
      text(ctx, 'FC PASSIONE', W / 2, 660, 84, '#fff', 'bold');
      text(ctx, m.type === '훈련' ? 'TRAINING' : 'VS', W / 2, 780, 64, RED, 'bold');
      text(ctx, m.type === '훈련' ? '팀 훈련' : (m.opponent || '상대 미정'), W / 2, 900, 84, '#fff', 'bold', W - 120);
      captionEl.value = `⚽ ${m.type === '훈련' ? '팀 훈련' : `FC PASSIONE vs ${m.opponent || '상대 미정'}`}\n🗓 ${formatDate(m.date)} ${m.time}\n📍 ${m.place}\n\n많은 참석 부탁드립니다!\n\n#FCPASSIONE #패시오네 #축구동호회 #조기축구`;
    } else if (tpl === 'result') {
      const { us, them } = m.result;
      const outcome = us > them ? 'WIN' : us < them ? 'LOSE' : 'DRAW';
      text(ctx, 'FC PASSIONE', W / 2, 620, 56, '#fff', 'bold');
      text(ctx, `${us} : ${them}`, W / 2, 820, 200, '#fff', 'bold');
      text(ctx, m.opponent || '상대팀', W / 2, 920, 56, '#fff', 'bold', W - 120);
      text(ctx, outcome, W / 2, 1060, 88, RED, 'bold');
      captionEl.value = `⚽ FULL TIME\nFC PASSIONE ${us} : ${them} ${m.opponent || ''}\n🗓 ${formatDate(m.date)} 📍 ${m.place}\n\n수고하셨습니다!\n\n#FCPASSIONE #패시오네 #축구동호회 #경기결과`;
    } else if (tpl === 'attendance') {
      const att = s.attendance[m.id] || {};
      const names = s.members.filter((mb) => att[mb.id] === 'yes').map((mb) => `#${mb.number} ${mb.name}`);
      text(ctx, `${matchLabel(m)} · 참석 ${names.length}명`, W / 2, 580, 52, '#fff', 'bold', W - 120);
      const cols = 2;
      names.forEach((nm, i) => {
        const x = W / 2 + (i % cols === 0 ? -220 : 220);
        const y = 690 + Math.floor(i / cols) * 70;
        if (y < H - 140) text(ctx, nm, x, y, 44, '#ddd');
      });
      if (!names.length) text(ctx, '아직 참석자가 없습니다', W / 2, 720, 44, '#888');
      captionEl.value = `✅ ${formatDate(m.date)} ${matchLabel(m)} 참석 명단 (${names.length}명)\n${names.join(', ')}\n\n#FCPASSIONE #패시오네 #축구동호회`;
    }
  }

  tplEl.addEventListener('change', fillItems);
  itemEl.addEventListener('change', draw);

  app.querySelector('#download').addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = `passione-${tplEl.value}-${Date.now()}.png`;
    a.href = cv.toDataURL('image/png');
    a.click();
  });

  app.querySelector('#copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(captionEl.value);
      alert('캡션을 복사했습니다.');
    } catch {
      captionEl.select();
      alert('자동 복사가 안 되어 텍스트를 선택해 두었습니다. 직접 복사해 주세요.');
    }
  });

  fillItems();
}

// ---- 캔버스 헬퍼 ----

function drawBase(ctx, label) {
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, W, H);
  // 상단 빨간 띠 + 사선 장식
  ctx.fillStyle = RED;
  ctx.fillRect(0, 0, W, 16);
  ctx.beginPath();
  ctx.moveTo(W, H - 420);
  ctx.lineTo(W, H);
  ctx.lineTo(W - 420, H);
  ctx.closePath();
  ctx.globalAlpha = 0.25;
  ctx.fill();
  ctx.globalAlpha = 1;

  text(ctx, 'FC PASSIONE', W / 2, 140, 48, RED, 'bold');
  text(ctx, label, W / 2, 230, 80, '#fff', 'bold');
  text(ctx, '@fc_passione', W / 2, H - 70, 32, '#666');
}

function text(ctx, str, x, y, size, color, weight = '', maxWidth) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y, maxWidth);
}

function wrap(ctx, str, x, y, size, maxWidth, color) {
  ctx.font = `${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  const lineH = size * 1.5;
  for (const para of String(str).split('\n')) {
    let line = '';
    for (const ch of para) {
      if (ctx.measureText(line + ch).width > maxWidth && line) {
        ctx.fillText(line, x, y);
        y += lineH;
        line = ch;
      } else {
        line += ch;
      }
    }
    ctx.fillText(line, x, y);
    y += lineH;
  }
}
