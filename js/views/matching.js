// 대전 상대 찾기 (임원): 매칭글 올리기 · 다른 팀 글에 신청 · 우리 글 신청 수락/거절
// 수락되면 두 팀 일정에 경기가 자동으로 추가됨 (supabase/matching.sql)
import { remote } from '../remote.js';
import { me } from '../me.js';
import { store, escapeHtml, formatDate } from '../store.js';
import { sendPush } from '../push.js';
import { regionPicker, bindRegionPickers } from '../regions.js';
import { toast, LOADING } from '../ui.js';

const FORMATS = ['축구', '풋살'];
const LEVELS = ['무관', '상', '중', '하'];
const REQ = { pending: '대기 중', accepted: '수락됨', declined: '거절됨', cancelled: '취소' };
const LAST_CONTACT = 'passione-match-contact';

const when = (p) => `${formatDate(String(p.date))}${p.time ? ` ${p.time}` : ''}${p.end_time ? `~${p.end_time}` : ''}`;
const where = (p) => [p.region, p.has_field === false ? '구장 미확보' : p.place].filter(Boolean).join(' · ');
const tags = (p) => `<span class="badge red">${escapeHtml(p.format)}</span><span class="badge">실력 ${escapeHtml(p.level)}</span>`;

export async function renderMatching(app) {
  if (!app.querySelector('.matching')) app.innerHTML = LOADING;
  let board;
  try {
    board = await remote.rpc('match_board', { p_team: me.team.id });
  } catch (e) {
    app.innerHTML = `<p class="empty">매칭 게시판을 불러오지 못했습니다.<br>${escapeHtml(e.message)}</p>`;
    return;
  }
  const contact = localStorage.getItem(LAST_CONTACT) || '';
  const filter = app.querySelector('#filter')?.value || '';
  const open = board.open.filter((p) => !filter || `${p.region} ${p.place} ${p.team}`.includes(filter));

  app.innerHTML = `
    <div class="matching">
      ${!me.team.region || !(me.team.kits || []).length ? `
        <p class="warn-box">상대 팀이 볼 수 있게 <a href="#/team">팀 설정</a>에서 <b>연고지와 유니폼 색</b>을 먼저 등록해 주세요.</p>` : ''}
      <details class="archive" id="new">
        <summary>＋ 매칭글 올리기 (상대 팀 구해요)</summary>
        <form class="card" id="post-form">
          <div class="row">
            <label>날짜<input type="date" name="date" required /></label>
            <label>시작<input type="time" name="time" required /></label>
            <label>종료<input type="time" name="end_time" /></label>
          </div>
          <p class="meta">매칭이 되면 일정 카드에서 두 팀이 각자 입을 옷색을 정합니다.</p>
          <div class="row">
            <label>종류<select name="format">${FORMATS.map((x) => `<option>${x}</option>`).join('')}</select></label>
            <label>실력<select name="level">${LEVELS.map((x) => `<option>${x}</option>`).join('')}</select></label>
          </div>
          <label>경기 지역 (시·도 → 시·군·구)</label>
          ${regionPicker('region', me.team.region || '', { required: true })}
          <label class="check"><input type="checkbox" name="has_field" checked /> 구장 확보함</label>
          <input name="place" placeholder="구장 이름 (예: 성내유수지)" maxlength="60" />
          <input name="fee" placeholder="비용 (예: 구장비 반반, 무료)" maxlength="60" />
          <label>우리 팀 가능한 옷색<input name="kits" value="${escapeHtml((me.team.kits || []).join(', '))}" placeholder="예: 검정, 흰색" maxlength="60" required style="width:100%;margin-top:4px" /></label>
          <textarea name="memo" placeholder="하고 싶은 말 (나이대, 인원, 유니폼 색 등)" maxlength="500"></textarea>
          <input name="contact" placeholder="연락처 (수락된 팀에게만 공개)" value="${escapeHtml(contact)}" maxlength="60" required />
          <button type="submit">올리기</button>
          <p class="meta" id="post-msg"></p>
        </form>
      </details>

      ${board.ours.length ? `
        <h2>우리 팀 매칭글</h2>
        ${board.ours.map((p) => `
          <div class="card">
            <div class="meta">${tags(p)} ${{ open: '모집 중', matched: '✅ 매칭 완료', closed: '내림' }[p.status]}</div>
            <div class="title">${when(p)}</div>
            <div class="meta">📍 ${escapeHtml(where(p))}${p.fee ? ` · 💰 ${escapeHtml(p.fee)}` : ''}${p.kits ? ` · 👕 ${escapeHtml(p.kits)}` : ''}</div>
            ${p.requests.length ? p.requests.map((r) => `
              <div class="request">
                <div><b>${escapeHtml(r.team)}</b> <span class="meta">${REQ[r.status]}</span></div>
                <div class="meta">🏠 ${escapeHtml(r.team_region || '-')} · 👕 ${escapeHtml((r.team_kits || []).join(', ') || '옷색 미등록')}</div>
                ${r.message ? `<div class="body">${escapeHtml(r.message)}</div>` : ''}
                ${r.contact ? `<div class="contact">📞 ${escapeHtml(r.contact)}</div>` : ''}
                ${r.status === 'pending' && p.status === 'open' ? `
                  <div class="row" style="margin-top:6px">
                    <button data-accept="${r.id}" data-team="${escapeHtml(r.team)}">수락</button>
                    <button class="ghost" data-decline="${r.id}">거절</button>
                  </div>` : ''}
              </div>`).join('') : '<p class="meta">아직 신청이 없습니다.</p>'}
            ${p.status === 'open' ? `<button class="ghost" data-close="${p.id}" style="margin-top:8px;width:100%">글 내리기</button>` : ''}
          </div>`).join('')}` : ''}

      ${board.applied.length ? `
        <h2>우리 팀이 한 신청</h2>
        ${board.applied.map((r) => `
          <div class="card">
            <div class="meta">${escapeHtml(r.format)} · ${REQ[r.status]}</div>
            <div class="title">vs ${escapeHtml(r.team)} · ${when(r)}</div>
            <div class="meta">📍 ${escapeHtml([r.region, r.place].filter(Boolean).join(' · '))}${r.kits ? ` · 상대 옷색 👕 ${escapeHtml(r.kits)}` : ''}</div>
            ${r.contact ? `<div class="contact">📞 ${escapeHtml(r.contact)} <span class="meta">(상대 팀 연락처)</span></div>` : ''}
            ${r.status === 'pending' ? `<button class="ghost" data-cancel="${r.id}" style="margin-top:8px;width:100%">신청 취소</button>` : ''}
          </div>`).join('')}` : ''}

      <h2>상대 구하는 팀 <span class="meta">${board.open.length}</span></h2>
      <input id="filter" placeholder="지역(예: 강남구)·구장·팀 이름으로 거르기" value="${escapeHtml(filter)}" style="width:100%;margin-bottom:10px" />
      ${open.map((p) => `
        <div class="card">
          <div class="meta">${tags(p)} ${p.requests ? `신청 ${p.requests}팀` : ''}</div>
          <div class="title">${escapeHtml(p.team)} · ${when(p)}</div>
          <div class="meta">📍 ${escapeHtml(where(p))}${p.fee ? ` · 💰 ${escapeHtml(p.fee)}` : ''}</div>
          <div class="meta">🏠 연고지 ${escapeHtml(p.team_region || '-')} · 👕 ${escapeHtml(p.kits || (p.team_kits || []).join(', ') || '옷색 미정')}</div>
          ${p.memo ? `<div class="body">${escapeHtml(p.memo)}</div>` : ''}
          ${p.mine && p.mine.status !== 'cancelled' ? `<p class="meta" style="margin-top:8px">우리 팀 신청: <b>${REQ[p.mine.status]}</b></p>` : `
            <details class="quick">
              <summary>🤝 경기 신청하기</summary>
              <form data-apply="${p.id}">
                <textarea name="message" placeholder="인사와 우리 팀 소개 (실력, 인원, 유니폼 색 등)" maxlength="300"></textarea>
                <input name="contact" placeholder="연락처 (수락되면 상대 팀에게만 공개)" value="${escapeHtml(contact)}" maxlength="60" required />
                <button type="submit">신청</button>
              </form>
            </details>`}
        </div>`).join('') || '<p class="empty">지금 상대를 구하는 다른 팀이 없습니다.<br>위에서 매칭글을 올려 보세요.</p>'}
    </div>`;

  const reload = () => renderMatching(app);
  const run = async (fn, ok) => { try { const r = await fn(); ok?.(r); reload(); } catch (e) { toast(e.message); } };
  const notify = (payload) => sendPush({ team_id: me.team.id, ...payload }).then((r) => r.error && console.warn(r.error));

  app.querySelector('#filter').addEventListener('change', reload);
  bindRegionPickers(app);

  const form = app.querySelector('#post-form');
  form.has_field.addEventListener('change', () => { form.place.disabled = !form.has_field.checked; });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    localStorage.setItem(LAST_CONTACT, f.contact.trim());
    run(() => remote.rpc('create_match_post', { p_team: me.team.id, p: { ...f, has_field: form.has_field.checked } }));
  });

  app.querySelectorAll('[data-apply]').forEach((f) =>
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      localStorage.setItem(LAST_CONTACT, f.contact.value.trim());
      run(() => remote.rpc('request_match', { p_team: me.team.id, p_post: f.dataset.apply, p_message: f.message.value.trim(), p_contact: f.contact.value.trim() }),
        (rid) => notify({ action: 'match_request', request_id: rid }));
    }));

  app.querySelectorAll('[data-accept]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!confirm(`${b.dataset.team} 팀과 경기를 확정할까요?\n두 팀 일정에 경기가 추가되고, 다른 신청은 거절됩니다.`)) return;
      run(async () => {
        const r = await remote.rpc('decide_match_request', { p_team: me.team.id, p_request: b.dataset.accept, p_accept: true });
        await store.pull(); // 일정에 추가된 경기 반영
        return r;
      }, () => {
        notify({ action: 'match_decided', request_id: b.dataset.accept });
        toast('매칭 완료! 일정에 경기가 추가됐습니다. 상대 팀 연락처는 이 화면에서 볼 수 있어요.');
      });
    }));
  app.querySelectorAll('[data-decline]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!confirm('이 신청을 거절할까요?')) return;
      run(() => remote.rpc('decide_match_request', { p_team: me.team.id, p_request: b.dataset.decline, p_accept: false }),
        () => notify({ action: 'match_decided', request_id: b.dataset.decline }));
    }));
  app.querySelectorAll('[data-close]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!confirm('이 매칭글을 내릴까요? 대기 중인 신청은 거절 처리됩니다.')) return;
      run(() => remote.rpc('close_match_post', { p_team: me.team.id, p_post: b.dataset.close }));
    }));
  app.querySelectorAll('[data-cancel]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!confirm('신청을 취소할까요?')) return;
      run(() => remote.rpc('cancel_match_request', { p_team: me.team.id, p_request: b.dataset.cancel }));
    }));
}
