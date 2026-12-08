// 매치 기록 입력: 스코어, 득점자/도움, 포메이션, 선발 라인업, 교체, MOM
import { store, formatDate, escapeHtml, matchLabel } from '../store.js';
import { COMMON_FORMATIONS, formationSlots } from '../insta/formation.js';

const emptyRecord = () => ({ formation: '4-3-3', lineup: [], subs: [], goals: [], mom: '' });

export function renderMatch(app, matchId) {
  const s = store.get();
  const match = s.matches.find((m) => m.id === matchId);
  if (!match) {
    app.innerHTML = '<p class="empty">경기를 찾을 수 없습니다. <a href="#/schedule">일정으로</a></p>';
    return;
  }

  // 저장 전까지는 draft에서 편집
  const draft = {
    opponent: match.opponent || '',
    us: match.result?.us ?? '',
    them: match.result?.them ?? '',
    ...structuredClone(match.record || emptyRecord()),
  };

  const att = s.attendance[match.id] || {};
  const attendees = s.members.filter((mb) => att[mb.id] === 'yes').map((mb) => mb.name);

  function render() {
    const slots = formationSlots(draft.formation);
    const goalWarn = draft.us !== '' && draft.goals.length !== Number(draft.us);

    app.innerHTML = `
      <p><a href="#/schedule">← 일정</a></p>
      <h2>${formatDate(match.date)} ${escapeHtml(matchLabel(match))} 기록</h2>

      <datalist id="players">
        ${s.members.map((mb) => `<option value="${escapeHtml(mb.name)}">`).join('')}
      </datalist>

      <div class="card" style="display:grid;gap:8px">
        <label>상대팀 <input data-f="opponent" value="${escapeHtml(draft.opponent)}" style="width:100%" /></label>
        <div class="row" style="align-items:end">
          <label>우리 <input data-f="us" type="number" min="0" value="${draft.us}" /></label>
          <label>상대 <input data-f="them" type="number" min="0" value="${draft.them}" /></label>
        </div>
      </div>

      <h2>득점</h2>
      <div class="card" style="display:grid;gap:8px">
        ${draft.goals.map((g, i) => `
          <div class="row">
            <input data-g="${i}" data-k="scorer" list="players" placeholder="득점자 (자책골 가능)" value="${escapeHtml(g.scorer)}" />
            <input data-g="${i}" data-k="minute" type="number" min="1" max="130" placeholder="분" value="${g.minute ?? ''}" style="max-width:70px" />
            <input data-g="${i}" data-k="assist" list="players" placeholder="도움 (선택)" value="${escapeHtml(g.assist)}" />
            <button class="ghost" data-del-goal="${i}" style="flex:0">✕</button>
          </div>`).join('')}
        <button class="ghost" id="add-goal">+ 골 추가</button>
        ${goalWarn ? `<p class="meta" style="color:#c8102e">득점 ${draft.goals.length}개 / 스코어 ${draft.us}골 — 개수가 다릅니다.</p>` : ''}
      </div>

      <h2>라인업</h2>
      <div class="card" style="display:grid;gap:8px">
        <label>포메이션
          <input data-f="formation" list="formations" value="${escapeHtml(draft.formation)}" placeholder="예: 4-2-3-1" style="width:100%" />
        </label>
        <datalist id="formations">${COMMON_FORMATIONS.map((f) => `<option value="${f}">`).join('')}</datalist>
        ${slots.length ? slots.map((sl, i) => `
          <div class="row" style="align-items:center">
            <span style="flex:0 0 56px" class="meta">${sl.label}</span>
            <input data-slot="${i}" list="players" value="${escapeHtml(draft.lineup[i] || '')}" placeholder="선수 이름" />
          </div>`).join('') : '<p class="meta">포메이션은 필드 플레이어 합이 10이 되게 입력하세요 (예: 4-4-2).</p>'}
        <label>교체 명단 (쉼표로 구분)
          <input data-f="subs" value="${escapeHtml(draft.subs.join(', '))}" style="width:100%" />
        </label>
        ${attendees.length ? '<button class="ghost" id="fill-subs">출석 체크 참석자 중 선발 아닌 사람으로 교체 채우기</button>' : ''}
        <label>MOM <input data-f="mom" list="players" value="${escapeHtml(draft.mom)}" style="width:100%" /></label>
      </div>

      <div class="row">
        <button id="save">저장</button>
        <button id="save-insta" class="ghost">저장 후 인스타 만들기 →</button>
      </div>
    `;

    // 입력값은 즉시 draft에 반영 (다시 그려도 안 사라지게)
    app.querySelectorAll('[data-f]').forEach((el) =>
      el.addEventListener('input', () => {
        const k = el.dataset.f;
        draft[k] = k === 'subs' ? el.value.split(',').map((x) => x.trim()).filter(Boolean) : el.value;
        if (k === 'formation' || k === 'us') rerenderKeepFocus(el);
      }));
    app.querySelectorAll('[data-g]').forEach((el) =>
      el.addEventListener('input', () => {
        draft.goals[el.dataset.g][el.dataset.k] = el.dataset.k === 'minute' && el.value ? +el.value : el.value;
      }));
    app.querySelectorAll('[data-slot]').forEach((el) =>
      el.addEventListener('input', () => { draft.lineup[el.dataset.slot] = el.value.trim(); }));

    app.querySelector('#add-goal').addEventListener('click', () => {
      draft.goals.push({ scorer: '', assist: '', minute: '' });
      render();
    });
    app.querySelectorAll('[data-del-goal]').forEach((b) =>
      b.addEventListener('click', () => { draft.goals.splice(+b.dataset.delGoal, 1); render(); }));

    app.querySelector('#fill-subs')?.addEventListener('click', () => {
      const starters = new Set(draft.lineup.filter(Boolean));
      draft.subs = attendees.filter((n) => !starters.has(n));
      render();
    });

    app.querySelector('#save').addEventListener('click', () => { save(); alert('저장했습니다.'); });
    app.querySelector('#save-insta').addEventListener('click', () => {
      save();
      location.hash = `#/insta/${match.id}`;
    });
  }

  // 포메이션/스코어처럼 화면 구조가 바뀌는 입력은 다시 그리되 커서 위치 유지
  function rerenderKeepFocus(el) {
    const key = el.dataset.f;
    const pos = el.selectionStart;
    render();
    const again = app.querySelector(`[data-f="${key}"]`);
    again.focus();
    try { again.setSelectionRange(pos, pos); } catch { /* number input */ }
  }

  function save() {
    const slots = formationSlots(draft.formation);
    store.update((st) => {
      const m = st.matches.find((x) => x.id === match.id);
      m.opponent = draft.opponent.trim();
      m.result = draft.us === '' || draft.them === '' ? undefined : { us: +draft.us, them: +draft.them };
      m.record = {
        formation: draft.formation,
        lineup: draft.lineup.slice(0, slots.length || 11),
        subs: draft.subs,
        goals: draft.goals.filter((g) => g.scorer.trim()),
        mom: draft.mom.trim(),
      };
    });
  }

  render();
}
