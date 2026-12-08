import { store, sortedMatches, nextMatch, formatDate, escapeHtml, matchLabel } from '../store.js';
import { drawPost } from '../insta/render.js';
import { matchCaption, noticeCaption } from '../messages.js';
import { shareImages, copyText } from '../share.js';

const KINDS = {
  result: '경기 결과',
  lineup: '라인업',
  preview: '경기 예고',
  notice: '공지',
};

// #/insta/<matchId> 로 들어오면 그 경기의 결과 이미지를 바로 보여 줌
export function renderInsta(app, matchId) {
  const s = store.get();
  const matches = sortedMatches();

  app.innerHTML = `
    <h2>인스타 게시물 만들기</h2>
    <div class="card" style="display:grid;gap:8px">
      <select id="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <select id="item"></select>
      <p class="meta" id="hint"></p>
    </div>
    <canvas id="cv"></canvas>
    <div class="row">
      <button id="share">📸 이 이미지 공유 / 저장</button>
      <button id="share-set" class="ghost">결과+라인업 2장 한 번에</button>
    </div>
    <h2>캡션</h2>
    <textarea id="caption" class="caption" style="min-height:220px"></textarea>
    <button id="copy" class="ghost" style="width:100%;margin-top:8px">캡션 복사</button>
  `;

  const kindEl = app.querySelector('#kind');
  const itemEl = app.querySelector('#item');
  const hintEl = app.querySelector('#hint');
  const cv = app.querySelector('#cv');
  const captionEl = app.querySelector('#caption');
  const setBtn = app.querySelector('#share-set');

  const preset = matches.find((m) => m.id === matchId);
  if (preset) kindEl.value = preset.result ? 'result' : preset.record?.lineup?.some(Boolean) ? 'lineup' : 'preview';

  function options(kind) {
    if (kind === 'notice') return s.notices.map((n) => [n.id, n.title]);
    const list = kind === 'result' ? matches.filter((m) => m.result)
      : kind === 'lineup' ? matches.filter((m) => m.record?.lineup?.some(Boolean))
      : matches;
    return list.map((m) => [m.id, `${formatDate(m.date)} · ${matchLabel(m)}`]);
  }

  function fillItems() {
    const kind = kindEl.value;
    const opts = options(kind);
    itemEl.innerHTML = opts.length
      ? opts.map(([id, label]) => `<option value="${id}">${escapeHtml(label)}</option>`).join('')
      : '<option value="">(해당 항목 없음)</option>';
    if (preset && opts.some(([id]) => id === preset.id)) itemEl.value = preset.id;
    else if (kind === 'preview' && nextMatch()) itemEl.value = nextMatch().id;
    else if (kind !== 'notice' && opts.length) itemEl.value = opts[opts.length - 1][0]; // 가장 최근 경기
    draw();
  }

  let drawToken = 0;
  async function draw() {
    const token = ++drawToken;
    const kind = kindEl.value;
    const id = itemEl.value;
    const match = matches.find((m) => m.id === id);
    const notice = s.notices.find((n) => n.id === id);
    setBtn.hidden = !(match?.result && match.record?.lineup?.some(Boolean));

    if (!id) {
      hintEl.textContent = kind === 'result' || kind === 'lineup'
        ? '일정 탭에서 경기의 "기록 입력"을 먼저 해 주세요.' : '';
      cv.width = cv.height = 0;
      captionEl.value = '';
      return;
    }
    const usedTemplate = await drawPost(cv, kind, { match, notice, members: s.members });
    if (token !== drawToken) return;
    hintEl.textContent = usedTemplate
      ? '고정 틀 사용 중'
      : `고정 틀 없음 — assets/templates/${kind}.png 를 넣으면 배경으로 사용됩니다.`;
    captionEl.value = kind === 'notice' ? noticeCaption(notice) : matchCaption(match);
  }

  kindEl.addEventListener('change', fillItems);
  itemEl.addEventListener('change', draw);

  const fileName = (kind) => {
    const m = matches.find((x) => x.id === itemEl.value);
    return `passione-${m ? m.date : 'notice'}-${kind}.png`;
  };

  app.querySelector('#share').addEventListener('click', () => {
    if (!itemEl.value) return;
    shareImages([{ canvas: cv, filename: fileName(kindEl.value) }], captionEl.value);
  });

  setBtn.addEventListener('click', async () => {
    const match = matches.find((m) => m.id === itemEl.value);
    const images = [];
    for (const kind of ['result', 'lineup']) {
      const canvas = document.createElement('canvas');
      await drawPost(canvas, kind, { match, members: s.members });
      images.push({ canvas, filename: fileName(kind) });
    }
    shareImages(images, captionEl.value);
  });

  app.querySelector('#copy').addEventListener('click', () => copyText(captionEl.value));

  fillItems();
}
