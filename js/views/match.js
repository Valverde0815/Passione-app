// 매치 기록 입력: 상대팀, 스코어, 용병, 선발, 교체, 득점/도움, MOM
// 선수는 이름이나 등번호로 입력 → 명단(또는 이 경기 용병)의 선수로 연결됩니다.
import { store, uid, formatDate, escapeHtml, matchLabel, MATCH_TYPES, LEAGUE_TYPES, MATCH_STATUS } from '../store.js';
import { resolvePlayer, resolveList, playerLabel, refText, sameRef } from '../players.js';
import { FORMATIONS, formationSlots } from '../insta/layout.js';
import { toast } from '../ui.js';

// 포메이션 배치 칸의 선택값 <-> 선수 참조
const refKey = (ref) => (ref?.m ? `m:${ref.m}` : ref?.g ? `g:${ref.g}` : '');
const keyRef = (key) => (key.startsWith('m:') ? { m: key.slice(2) } : key.startsWith('g:') ? { g: key.slice(2) } : null);

// "3412", "3 4 1 2" → "3-4-1-2"
const normFormation = (text) => String(text).replace(/\D/g, '').split('').join('-');

export function renderMatch(app, matchId) {
  const s = store.get();
  const match = s.matches.find((m) => m.id === matchId);
  if (!match) {
    app.innerHTML = '<p class="empty">경기를 찾을 수 없습니다. <a href="#/schedule">일정으로</a></p>';
    return;
  }

  const rec = match.record || {};
  const guests = structuredClone(rec.guests || []);
  const toText = (ref) => refText(ref, s.members, guests);
  const listText = (refs) => (refs || []).map(toText).filter(Boolean).join(', ');

  // 저장 전까지는 draft(입력한 글자 그대로)에서 편집
  const draft = {
    date: match.date, type: match.type || '친선', round: match.round || '',
    meet: match.meet || '', time: match.time || '', end: match.end || '',
    place: match.place || '', uniform: match.uniform || '', status: match.status || 'planned',
    opponent: match.opponent || '',
    us: match.result?.us ?? '',
    them: match.result?.them ?? '',
    guests,
    starters: listText(rec.starters),
    subs: listText(rec.subs),
    goals: (rec.goals || []).map((g) => ({ scorer: toText(g.scorer), assist: toText(g.assist), minute: g.minute ?? '' })),
    mom: toText(rec.mom),
    captain: toText(rec.captain),
    formation: rec.formation || '',
    customFormation: !!rec.formation && !FORMATIONS.includes(rec.formation),
    slots: (rec.slots || []).map(refKey),
    // 감독: 이 경기에 없으면 가장 최근 경기의 감독을 기본값으로
    coach: rec.coach ?? ([...s.matches].sort((a, b) => b.date.localeCompare(a.date)).find((m) => m.record?.coach)?.record.coach || ''),
    oppShort: match.oppShort || '',
    oppGoals: (rec.oppGoals || []).map((g) => ({ minute: g.minute ?? '', name: g.name || '' })),
  };

  const att = s.attendance[match.id] || {};
  const attendees = s.members.filter((mb) => att[mb.id] === 'yes');

  const one = (text, opts) => resolvePlayer(text, s.members, draft.guests, opts);
  const list = (text) => resolveList(text, s.members, draft.guests);
  const label = (ref) => playerLabel(ref, s.members, draft.guests);

  // ---- 미리보기 (입력할 때마다 갱신, 입력칸은 건드리지 않음) ----
  const missChip = (tok) =>
    `<button type="button" class="chip bad" data-addguest="${escapeHtml(tok)}">${escapeHtml(tok)} · 용병으로 추가</button>`;

  function listPreview(text) {
    const { refs, missing } = list(text);
    return refs.map((r) => `<span class="chip ok">${escapeHtml(label(r))}</span>`).join('')
      + missing.map(missChip).join('')
      + (refs.length ? `<span class="meta"> ${refs.length}명</span>` : '');
  }

  function onePreview(text, opts) {
    if (!String(text).trim()) return '';
    const ref = one(text, opts);
    return ref ? `<span class="chip ok">${escapeHtml(label(ref))}</span>` : missChip(text.trim());
  }

  function updatePreviews() {
    root.querySelector('[data-preview="starters"]').innerHTML = listPreview(draft.starters);
    root.querySelector('[data-preview="subs"]').innerHTML = listPreview(draft.subs);
    root.querySelector('[data-preview="mom"]').innerHTML = onePreview(draft.mom);
    root.querySelector('[data-preview="captain"]').innerHTML = onePreview(draft.captain);
    renderSlots();
    draft.goals.forEach((g, i) => {
      root.querySelector(`[data-preview="goal-${i}"]`).innerHTML =
        onePreview(g.scorer, { allowOwnGoal: true }) + (g.assist.trim() ? ' 도움 ' + onePreview(g.assist) : '');
    });
    const us = draft.us === '' ? null : Number(draft.us);
    const goalCount = draft.goals.filter((g) => g.scorer.trim()).length;
    const st = list(draft.starters).refs;
    const dup = list(draft.subs).refs.filter((r) => st.some((x) => sameRef(x, r)));
    root.querySelector('#warn').innerHTML = [
      us !== null && goalCount !== us ? `득점 기록 ${goalCount}개 / 스코어 ${us}골 — 개수가 다릅니다.` : '',
      draft.them !== '' && draft.oppGoals.length && draft.oppGoals.length !== Number(draft.them)
        ? `상대 득점 기록 ${draft.oppGoals.length}개 / 상대 스코어 ${draft.them}골 — 개수가 다릅니다.` : '',
      (() => {
        const cap = draft.captain.trim() && one(draft.captain);
        return cap && !st.some((x) => sameRef(x, cap)) ? '주장이 선발 명단에 없습니다.' : '';
      })(),
      ...slotWarnings(st),
      dup.length ? `선발과 교체에 모두 있는 선수: ${dup.map(label).join(', ')}` : '',
    ].filter(Boolean).map((t) => `<p>${escapeHtml(t)}</p>`).join('');
  }

  // 포메이션 배치: 포지션마다 선발 중 한 명을 고름
  function renderSlots() {
    const box = root.querySelector('#slots');
    const slots = formationSlots(draft.formation);
    if (!slots) {
      box.innerHTML = draft.customFormation ? '<p class="meta">줄마다 인원을 적어 주세요 (골키퍼 빼고 합 10명, 예: 3-4-1-2 또는 3412)</p>' : '';
      return;
    }
    const starters = list(draft.starters).refs;
    // 선발 칸에 아직 없는 용병도 고를 수 있게 (고르면 선발에 자동으로 들어감)
    const bench = draft.guests.filter((g) => g.name && !starters.some((ref) => ref.g === g.id)).map((g) => ({ g: g.id }));
    const option = (ref, i) => `<option value="${refKey(ref)}" ${refKey(ref) === draft.slots[i] ? 'selected' : ''}>${escapeHtml(label(ref))}</option>`;
    box.innerHTML = `
      <button type="button" class="ghost" id="auto-slots">선발 입력 순서대로 채우기 (GK → 수비 → 미드 → 공격)</button>
      ${slots.map((sl, i) => `
        <div class="row" style="align-items:center">
          <span class="meta" style="flex:0 0 48px">${sl.role}</span>
          <select data-slot="${i}">
            <option value="">-</option>
            ${starters.map((ref) => option(ref, i)).join('')}
            ${bench.length ? `<optgroup label="용병 (고르면 선발에 추가)">${bench.map((ref) => option(ref, i)).join('')}</optgroup>` : ''}
          </select>
        </div>`).join('')}`;
  }

  function slotWarnings(starters) {
    const slots = formationSlots(draft.formation);
    if (!slots) return [];
    const keys = slots.map((_, i) => draft.slots[i] || '');
    const filled = keys.filter(Boolean);
    const out = [];
    if (filled.length < slots.length) out.push(`포메이션 배치: ${slots.length - filled.length}자리가 비어 있습니다.`);
    if (new Set(filled).size !== filled.length) out.push('포메이션 배치: 같은 선수가 두 자리에 있습니다.');
    if (filled.some((k) => !starters.some((r) => refKey(r) === k))) out.push('포메이션 배치: 선발 명단에 없는 선수가 있습니다.');
    return out;
  }

  const root = document.createElement('div');

  function render() {
    root.innerHTML = `
      <p><a href="#/schedule">← 일정</a></p>
      <h2>${formatDate(match.date)} ${escapeHtml(matchLabel(match))} 기록</h2>

      <datalist id="players">
        ${s.members.filter((mb) => !mb.left).map((mb) => `<option value="${mb.number ?? ''} ${escapeHtml(mb.name)}">`).join('')}
        ${draft.guests.map((g) => `<option value="${escapeHtml(g.name)}">`).join('')}
      </datalist>

      <p class="meta">경기 ID ${escapeHtml(match.id)}</p>
      <div class="card" style="display:grid;gap:8px">
        <div class="row">
          <label>날짜 <input data-f="date" type="date" value="${draft.date}" /></label>
          <label>구분 <select data-f="type">${MATCH_TYPES.map((x) => `<option ${x === draft.type ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          ${LEAGUE_TYPES.includes(draft.type) ? `<label>라운드 <input data-f="round" type="number" min="1" value="${escapeHtml(draft.round)}" /></label>` : ''}
        </div>
        <div class="row">
          <label>집합 <input data-f="meet" type="time" value="${draft.meet}" /></label>
          <label>시작 <input data-f="time" type="time" value="${draft.time}" /></label>
          <label>종료 <input data-f="end" type="time" value="${draft.end}" /></label>
        </div>
        <label>장소 <input data-f="place" value="${escapeHtml(draft.place)}" style="width:100%" /></label>
        <label>유니폼 <input data-f="uniform" value="${escapeHtml(draft.uniform)}" placeholder="상의 / 하의 / 스타킹" style="width:100%" /></label>
        <label>상태 <select data-f="status">${Object.entries(MATCH_STATUS).map(([k, v]) => `<option value="${k}" ${k === draft.status ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      </div>

      <h2>상대팀 · 결과</h2>
      <div class="card" style="display:grid;gap:8px">
        <div class="row">
          <label style="flex:3">상대팀 <input data-f="opponent" value="${escapeHtml(draft.opponent)}" style="width:100%" /></label>
          <label style="flex:1">상대 약자 <input data-f="oppShort" value="${escapeHtml(draft.oppShort)}" maxlength="4" placeholder="자동" style="width:100%" /></label>
        </div>
        <div class="row">
          <label>우리 <input data-f="us" type="number" min="0" value="${draft.us}" /></label>
          <label>상대 <input data-f="them" type="number" min="0" value="${draft.them}" /></label>
        </div>
      </div>

      <h2>용병</h2>
      <div class="card" style="display:grid;gap:8px">
        ${draft.guests.map((g, i) => `
          <div class="row">
            <input data-guest="${i}" data-k="name" value="${escapeHtml(g.name)}" placeholder="이름" />
            <input data-guest="${i}" data-k="pos" value="${escapeHtml(g.pos || '')}" placeholder="포지션" style="max-width:110px" />
            <input data-guest="${i}" data-k="number" type="number" min="0" max="999" value="${g.number ?? ''}" placeholder="번호" style="max-width:80px" />
            <button type="button" class="ghost" data-del-guest="${i}" style="flex:0">✕</button>
          </div>`).join('') || '<p class="meta">명단에 없는 선수는 여기에 추가하세요. 아래에서 명단에 없는 이름을 누르면 바로 추가됩니다.</p>'}
        <button type="button" class="ghost" id="add-guest">+ 용병 추가</button>
      </div>

      <h2>선발</h2>
      <div class="card" style="display:grid;gap:8px">
        <textarea data-f="starters" placeholder="등번호나 이름을 쉼표로 구분 (예: 1, 4, 7, 김민수)">${escapeHtml(draft.starters)}</textarea>
        <div data-preview="starters" class="chips"></div>
        <div class="row">
          <label>주장 (C) <input data-f="captain" list="players" value="${escapeHtml(draft.captain)}" placeholder="등번호나 이름" style="width:100%" /></label>
          <label>감독 <input data-f="coach" value="${escapeHtml(draft.coach)}" placeholder="이름" style="width:100%" /></label>
        </div>
        <div data-preview="captain" class="chips"></div>
        <label>라인업 형식
          <select data-formation style="width:100%">
            <option value="">리스트형 (포메이션 없음)</option>
            ${FORMATIONS.map((f) => `<option ${!draft.customFormation && f === draft.formation ? 'selected' : ''}>${f}</option>`).join('')}
            <option value="custom" ${draft.customFormation ? 'selected' : ''}>직접 입력…</option>
          </select>
        </label>
        ${draft.customFormation ? `<input data-custom-formation inputmode="numeric" value="${escapeHtml(draft.formation)}" placeholder="예: 3-4-1-2 또는 3412" />` : ''}
        <div id="slots" style="display:grid;gap:6px"></div>
      </div>

      <h2>교체</h2>
      <div class="card" style="display:grid;gap:8px">
        <textarea data-f="subs" placeholder="등번호나 이름을 쉼표로 구분">${escapeHtml(draft.subs)}</textarea>
        <div data-preview="subs" class="chips"></div>
        ${attendees.length ? '<button type="button" class="ghost" id="fill-subs">출석 체크 참석자 중 선발 아닌 사람으로 채우기</button>' : ''}
      </div>

      <h2>득점</h2>
      <div class="card" style="display:grid;gap:10px">
        ${draft.goals.map((g, i) => `
          <div>
            <div class="row">
              <input data-goal="${i}" data-k="scorer" list="players" placeholder="득점자 (번호/이름, 자책골)" value="${escapeHtml(g.scorer)}" />
              <input data-goal="${i}" data-k="minute" type="number" min="1" max="130" placeholder="분" value="${g.minute}" style="max-width:70px" />
              <input data-goal="${i}" data-k="assist" list="players" placeholder="도움 (선택)" value="${escapeHtml(g.assist)}" />
              <button type="button" class="ghost" data-del-goal="${i}" style="flex:0">✕</button>
            </div>
            <div data-preview="goal-${i}" class="chips"></div>
          </div>`).join('')}
        <button type="button" class="ghost" id="add-goal">+ 골 추가</button>
      </div>

      <h2>상대팀 득점</h2>
      <div class="card" style="display:grid;gap:10px">
        ${draft.oppGoals.map((g, i) => `
          <div class="row">
            <input data-ogoal="${i}" data-k="minute" type="number" min="1" max="130" placeholder="분" value="${g.minute}" style="max-width:70px" />
            <input data-ogoal="${i}" data-k="name" placeholder="득점자 이름 (모르면 비워 두기)" value="${escapeHtml(g.name)}" />
            <button type="button" class="ghost" data-del-ogoal="${i}" style="flex:0">✕</button>
          </div>`).join('')}
        <button type="button" class="ghost" id="add-ogoal">+ 상대 골 추가</button>
      </div>

      <h2>MOM</h2>
      <div class="card" style="display:grid;gap:8px">
        <input data-f="mom" list="players" value="${escapeHtml(draft.mom)}" placeholder="등번호나 이름" />
        <div data-preview="mom" class="chips"></div>
      </div>

      <div id="warn" class="warn"></div>
      <div class="row">
        <button type="button" id="save">저장</button>
        <button type="button" id="save-insta" class="ghost">저장 후 인스타 만들기 →</button>
      </div>
      <p style="margin-top:24px"><button type="button" id="delete" class="ghost">이 경기 삭제</button></p>
    `;
    updatePreviews();
  }

  // ---- 이벤트 (root에 한 번만 연결) ----
  root.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.f) {
      draft[el.dataset.f] = el.value;
      if (el.dataset.f === 'type') { render(); return; } // 라운드 칸 표시/숨김
    }
    else if (el.dataset.goal) draft.goals[el.dataset.goal][el.dataset.k] = el.value;
    else if (el.dataset.guest) draft.guests[el.dataset.guest][el.dataset.k] = el.value.trim();
    else if (el.dataset.ogoal) draft.oppGoals[el.dataset.ogoal][el.dataset.k] = el.value;
    else if (el.dataset.formation != null) {
      draft.customFormation = el.value === 'custom';
      if (!draft.customFormation) draft.formation = el.value;
      render();
      if (draft.customFormation) root.querySelector('[data-custom-formation]').focus();
      return;
    }
    else if (el.dataset.customFormation != null) draft.formation = normFormation(el.value);
    else if (el.dataset.slot) {
      draft.slots[+el.dataset.slot] = el.value;
      const ref = keyRef(el.value);
      if (ref?.g && !list(draft.starters).refs.some((r) => sameRef(r, ref))) {
        draft.starters = [draft.starters.trim().replace(/,$/, ''), toText(ref)].filter(Boolean).join(', ');
        root.querySelector('[data-f="starters"]').value = draft.starters;
      }
    }
    else return;
    updatePreviews();
  });

  root.addEventListener('click', (e) => {
    const el = e.target.closest('button');
    if (!el) return;
    if (el.dataset.addguest != null) {
      const tok = el.dataset.addguest;
      const num = tok.match(/^#?(\d+)\s+/);
      draft.guests.push({ id: uid(), name: tok.replace(/^#?\d+\s+/, ''), number: num ? num[1] : '' });
      render();
    } else if (el.dataset.delGuest != null) {
      draft.guests.splice(+el.dataset.delGuest, 1);
      render();
    } else if (el.dataset.delGoal != null) {
      draft.goals.splice(+el.dataset.delGoal, 1);
      render();
    } else if (el.id === 'add-guest') {
      draft.guests.push({ id: uid(), name: '', number: '' });
      render();
    } else if (el.dataset.delOgoal != null) {
      draft.oppGoals.splice(+el.dataset.delOgoal, 1);
      render();
    } else if (el.id === 'add-ogoal') {
      draft.oppGoals.push({ minute: '', name: '' });
      render();
    } else if (el.id === 'add-goal') {
      draft.goals.push({ scorer: '', assist: '', minute: '' });
      render();
    } else if (el.id === 'auto-slots') {
      draft.slots = list(draft.starters).refs.slice(0, formationSlots(draft.formation).length).map(refKey);
      updatePreviews();
    } else if (el.id === 'fill-subs') {
      const st = list(draft.starters).refs;
      draft.subs = attendees.filter((mb) => !st.some((r) => r.m === mb.id)).map((mb) => `${mb.number} ${mb.name}`).join(', ');
      render();
    } else if (el.id === 'delete') {
      if (!confirm('이 경기를 삭제할까요? 출석과 기록도 함께 지워집니다.')) return;
      store.update((st) => {
        st.matches = st.matches.filter((m) => m.id !== match.id);
        delete st.attendance[match.id];
      });
      location.hash = '#/schedule';
    } else if (el.id === 'save') {
      if (save()) toast('저장했습니다.');
    } else if (el.id === 'save-insta') {
      if (save()) location.hash = `#/insta/${match.id}`;
    }
  });

  function save() {
    if (!draft.date) { toast('날짜를 입력해 주세요.'); return false; }
    const guestsClean = draft.guests.filter((g) => g.name);
    const starters = list(draft.starters);
    const subs = list(draft.subs);
    const goals = draft.goals.filter((g) => g.scorer.trim()).map((g) => ({
      scorer: one(g.scorer, { allowOwnGoal: true }),
      assist: g.assist.trim() ? one(g.assist) : null,
      minute: g.minute === '' ? null : +g.minute,
      raw: g,
    }));
    const mom = draft.mom.trim() ? one(draft.mom) : null;
    const captain = draft.captain.trim() ? one(draft.captain) : null;

    const missing = [
      ...starters.missing, ...subs.missing,
      ...goals.filter((g) => !g.scorer).map((g) => g.raw.scorer),
      ...goals.filter((g) => g.raw.assist.trim() && !g.assist).map((g) => g.raw.assist),
      ...(draft.mom.trim() && !mom ? [draft.mom] : []),
      ...(draft.captain.trim() && !captain ? [draft.captain] : []),
    ];
    if (missing.length) {
      toast(`명단에 없는 선수가 있습니다: ${missing.join(', ')}\n\n이름/번호를 고치거나 빨간 칸을 눌러 용병으로 추가해 주세요.`);
      return false;
    }

    const slots = formationSlots(draft.formation);
    if (draft.customFormation && draft.formation && !slots) {
      toast('포메이션을 확인해 주세요. 줄마다 인원을 적고 합이 10명이어야 합니다 (예: 3-4-1-2).', { error: true });
      return false;
    }

    store.update((st) => {
      const m = st.matches.find((x) => x.id === match.id);
      Object.assign(m, {
        date: draft.date, type: draft.type, round: LEAGUE_TYPES.includes(draft.type) ? draft.round : '',
        meet: draft.meet, time: draft.time, end: draft.end,
        place: draft.place.trim(), uniform: draft.uniform.trim(), status: draft.status,
      });
      m.opponent = draft.type === '자체전' ? '' : draft.opponent.trim();
      m.result = draft.us === '' || draft.them === '' ? undefined : { us: +draft.us, them: +draft.them };
      m.record = {
        guests: guestsClean,
        starters: starters.refs,
        subs: subs.refs,
        goals: goals.map(({ scorer, assist, minute }) => ({ scorer, assist, minute })),
        mom,
        captain,
        formation: slots ? draft.formation : '',
        slots: slots ? slots.map((_, i) => keyRef(draft.slots[i] || '')) : [],
        coach: draft.coach.trim(),
        oppGoals: draft.oppGoals.filter((g) => g.minute !== '' || g.name.trim())
          .map((g) => ({ minute: g.minute === '' ? null : +g.minute, name: g.name.trim() })),
      };
      m.oppShort = draft.oppShort.trim();
    });
    return true;
  }

  app.innerHTML = '';
  app.appendChild(root);
  render();
}
