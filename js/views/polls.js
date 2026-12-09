// 투표: 회원은 참여·결과 보기, 임원은 만들기·마감·삭제 (기본 기명)
import { remote } from '../remote.js';
import { me } from '../me.js';
import { escapeHtml } from '../store.js';
import { sendPush } from '../push.js';

const when = (iso) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export async function renderPolls(app) {
  if (!app.querySelector('.polls')) app.innerHTML = '<p class="empty">불러오는 중…</p>';
  let polls;
  try {
    polls = await remote.rpc('poll_board');
  } catch (e) {
    app.innerHTML = `<p class="empty">투표를 불러오지 못했습니다.<br>${escapeHtml(e.message)}</p>`;
    return;
  }
  const open = polls.filter((p) => !p.closed);
  const done = polls.filter((p) => p.closed);

  const card = (p) => {
    const total = p.voters || 0;
    const mine = p.mine || [];
    const max = Math.max(1, ...p.results.map((r) => r.count));
    return `
      <form class="card poll" data-poll="${p.id}">
        <div class="meta">
          <span class="badge ${p.closed ? '' : 'red'}">${p.closed ? '마감' : '진행 중'}</span>
          ${p.multi ? '복수 선택 · ' : ''}${p.anonymous ? '익명' : '기명'} · ${total}명 참여
          ${p.closes_at ? ` · ${p.closed ? '' : '마감 '}${when(p.closes_at)}${p.closed ? ' 마감' : ''}` : ''}
        </div>
        <div class="title">${escapeHtml(p.title)}</div>
        ${p.description ? `<div class="body meta">${escapeHtml(p.description)}</div>` : ''}
        ${p.options.map((o, i) => {
          const r = p.results[i];
          return `
          <label class="poll-opt ${mine.includes(i) ? 'mine' : ''}">
            <span class="poll-bar" style="width:${(r.count / max) * 100}%"></span>
            ${p.closed ? '' : `<input type="${p.multi ? 'checkbox' : 'radio'}" name="choice" value="${i}" ${mine.includes(i) ? 'checked' : ''} />`}
            <span class="poll-text">${escapeHtml(o)}</span>
            <b>${r.count}</b>
          </label>
          ${r.names?.length ? `<p class="meta poll-names">${r.names.map(escapeHtml).join(', ')}</p>` : ''}`;
        }).join('')}
        ${p.closed ? '' : `
          <div class="row">
            <button type="submit">${mine.length ? '다시 투표' : '투표하기'}</button>
            ${mine.length ? '<button type="button" class="ghost" data-cancel>투표 취소</button>' : ''}
          </div>`}
        ${me.officer ? `
          <div class="row" style="margin-top:6px">
            ${p.closed ? '' : '<button type="button" class="ghost" data-close>마감하기</button>'}
            <button type="button" class="ghost" data-del>삭제</button>
          </div>` : ''}
      </form>`;
  };

  app.innerHTML = `
    <div class="polls">
      ${me.officer ? `
        <details class="archive" id="new-wrap">
          <summary>+ 투표 만들기</summary>
          <form class="card" id="poll-form">
            <input name="title" placeholder="제목 (예: 12월 회식 날짜)" required />
            <textarea name="description" placeholder="설명 (선택)"></textarea>
            <textarea name="options" placeholder="선택지 — 한 줄에 하나씩" style="min-height:110px" required></textarea>
            <label>마감 시각 (비우면 직접 마감할 때까지)<input type="datetime-local" name="closes_at" style="width:100%;margin-top:4px" /></label>
            <label class="check"><input type="checkbox" name="multi" /> 복수 선택</label>
            <label class="check"><input type="checkbox" name="anonymous" /> 익명 (누가 뭘 골랐는지 숨김)</label>
            <label class="check"><input type="checkbox" name="push" checked /> 회원들에게 푸시 알림 보내기</label>
            <button type="submit">올리기</button>
            <p class="meta" id="msg"></p>
          </form>
        </details>` : ''}
      <h2>진행 중인 투표</h2>
      ${open.map(card).join('') || '<p class="empty">진행 중인 투표가 없습니다.</p>'}
      ${done.length ? `
        <details class="archive">
          <summary>마감된 투표 · ${done.length}</summary>
          ${done.map(card).join('')}
        </details>` : ''}
    </div>`;

  const reload = () => renderPolls(app);
  const fail = (e) => alert(e.message || e);

  app.querySelectorAll('form.poll').forEach((f) => {
    const id = f.dataset.poll;
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const choices = [...f.querySelectorAll('[name=choice]:checked')].map((x) => +x.value);
      if (!choices.length) return alert('선택지를 골라 주세요.');
      try { await remote.rpc('vote_poll', { p_poll: id, p_choices: choices }); reload(); } catch (x) { fail(x); }
    });
    f.querySelector('[data-cancel]')?.addEventListener('click', async () => {
      try { await remote.rpc('vote_poll', { p_poll: id, p_choices: [] }); reload(); } catch (x) { fail(x); }
    });
    f.querySelector('[data-close]')?.addEventListener('click', async () => {
      if (!confirm('이 투표를 마감할까요?')) return;
      const { error } = await remote.from('polls').update({ closed: true }).eq('id', id);
      if (error) fail(error); else reload();
    });
    f.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (!confirm('이 투표를 삭제할까요? 응답도 모두 지워집니다.')) return;
      const { error } = await remote.from('polls').delete().eq('id', id);
      if (error) fail(error); else reload();
    });
  });

  const form = app.querySelector('#poll-form');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = app.querySelector('#msg');
    const options = form.options.value.split('\n').map((x) => x.trim()).filter(Boolean);
    if (options.length < 2) { msg.textContent = '선택지를 두 개 이상 적어 주세요.'; return; }
    const row = {
      title: form.title.value.trim(),
      description: form.description.value.trim(),
      options,
      multi: form.multi.checked,
      anonymous: form.anonymous.checked,
      closes_at: form.closes_at.value ? new Date(form.closes_at.value).toISOString() : null,
    };
    form.querySelector('[type=submit]').disabled = true;
    msg.textContent = '저장 중…';
    const { error } = await remote.from('polls').insert(row);
    if (error) {
      msg.textContent = `저장하지 못했습니다: ${error.message}`;
      form.querySelector('[type=submit]').disabled = false;
      return;
    }
    if (form.push.checked) {
      const r = await sendPush({ title: `🗳️ 투표: ${row.title}`, body: options.join(' / ').slice(0, 120), url: '#/polls' });
      if (r.error) alert(`투표는 올렸지만 알림은 보내지 못했습니다.\n${r.error}`);
    }
    reload();
  });
}
