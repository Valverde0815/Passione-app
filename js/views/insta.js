// 인스타 게시물: 경기를 고르면 예고 · 라인업(리스트형/포메이션) · 결과 이미지를 한꺼번에 만듦
import { store, sortedMatches, nextMatch, formatDate, escapeHtml, matchLabel, typeLabel } from '../store.js';
import { drawPost, POSTS } from '../insta/render.js';
import { matchCaption } from '../messages.js';
import { shareImages, copyText } from '../share.js';

// #/insta/<경기ID>
export function renderInsta(app, param) {
  const s = store.get();
  const matches = sortedMatches().reverse(); // 최근 경기부터

  // 기본 선택: 주소의 경기 → 기록이 있는 가장 최근 지난 경기 → 다음 경기
  const recent = matches.find((m) => m.result || m.record?.starters?.length);
  const match = matches.find((m) => m.id === param) || recent || nextMatch() || matches[0];

  app.innerHTML = `
    <h2>인스타 게시물</h2>
    <div id="body"></div>
  `;
  const body = app.querySelector('#body');

  if (!match) {
    body.innerHTML = '<p class="empty">경기가 없습니다. 일정 탭에서 추가하세요.</p>';
    return;
  }

  const posts = POSTS.filter((p) => p.ready(match));
  const missing = POSTS.filter((p) => !p.ready(match));
  const fileName = (kind) => `passione-${match.date}-${kind}.png`;

  body.innerHTML = `
    <select id="match" style="width:100%">
      ${matches.map((m) => `<option value="${m.id}" ${m.id === match.id ? 'selected' : ''}>
        ${formatDate(m.date)} · ${escapeHtml(typeLabel(m))} ${escapeHtml(matchLabel(m))}${m.result ? ` (${m.result.us}:${m.result.them})` : ''}</option>`).join('')}
    </select>
    ${missing.length ? `
      <p class="meta" style="margin:8px 0">
        아직 못 만드는 이미지: ${missing.map((p) => `${p.label} (${p.need} 필요)`).join(', ')}
        — <a href="#/match/${match.id}">편집 · 기록에서 입력</a>
      </p>` : ''}
    <button id="share-all" style="width:100%;margin:8px 0">📸 ${posts.length}장 한 번에 공유 / 저장</button>

    ${posts.map((p) => `
      <div class="card">
        <div class="row" style="align-items:center;margin-bottom:6px">
          <b>${p.label}</b>
          <button class="ghost" data-share="${p.kind}" style="flex:0 0 auto">공유 / 저장</button>
        </div>
        <canvas data-kind="${p.kind}"></canvas>
      </div>`).join('')}

    <h2>캡션</h2>
    <textarea id="caption" class="caption" style="min-height:260px">${escapeHtml(matchCaption(match, s.members))}</textarea>
    <button id="copy" class="ghost" style="width:100%;margin-top:8px">캡션 복사</button>
  `;

  body.querySelector('#match').addEventListener('change', (e) => (location.hash = `#/insta/${e.target.value}`));

  const canvases = Object.fromEntries([...body.querySelectorAll('canvas[data-kind]')].map((c) => [c.dataset.kind, c]));
  const data = { match, members: s.members };
  Promise.all(posts.map((p) => drawPost(canvases[p.kind], p.kind, data)));

  const caption = () => body.querySelector('#caption').value;
  body.querySelectorAll('[data-share]').forEach((b) =>
    b.addEventListener('click', () =>
      shareImages([{ canvas: canvases[b.dataset.share], filename: fileName(b.dataset.share) }], caption())));
  body.querySelector('#share-all').addEventListener('click', () =>
    shareImages(posts.map((p) => ({ canvas: canvases[p.kind], filename: fileName(p.kind) })), caption()));
  body.querySelector('#copy').addEventListener('click', () => copyText(caption()));
}
