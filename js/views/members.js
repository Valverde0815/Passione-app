// 회원 관리 (임원): 카카오 가입 신청 승인·거절, 명단 연결, 임원 지정
import { remote } from '../remote.js';
import { store, escapeHtml, activeMembers, uid } from '../store.js';
import { me } from '../me.js';
import { cleanName } from '../players.js';
import { toast, LOADING } from '../ui.js';

const ROLE = { pending: '승인 대기', member: '회원', officer: '임원', rejected: '거절' };

export async function renderMembers(app) {
  if (!app.querySelector('.members-admin')) app.innerHTML = LOADING;
  const { data: rows, error } = await remote.from('team_members').select('*').eq('team_id', me.team.id).order('created_at');
  if (error) {
    app.innerHTML = `<p class="empty">회원 정보를 불러오지 못했습니다.<br>${escapeHtml(error.message)}</p>`;
    return;
  }
  const myId = (await remote.session())?.user.id;
  const profiles = rows.map((r) => ({ ...r, id: r.user_id })); // 아래 코드는 id = 사용자 id
  const roster = activeMembers().slice().sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const byId = Object.fromEntries(store.get().members.map((m) => [m.id, m]));
  const linked = new Set(profiles.filter((p) => p.member_id && p.role !== 'rejected').map((p) => p.member_id));

  // 신청 이름·등번호로 명단에서 추천
  const guess = (p) => {
    const nm = (p.req_name || '').replace(/\s/g, '');
    const num = String(p.req_number || '').trim();
    const same = roster.filter((m) => cleanName(m.name).replace(/\s/g, '') === nm || m.name.replace(/\s/g, '') === nm);
    return (num && same.find((m) => String(m.number) === num)) || (same.length === 1 ? same[0] : null)
      || (num && roster.find((m) => String(m.number) === num && m.name.includes(nm.slice(0, 2)))) || null;
  };
  const select = (p, selected) => `
    <select data-link="${p.id}" style="width:100%">
      <option value="">명단에서 선택…</option>
      <option value="__new">＋ 명단에 새 회원으로 추가 (${escapeHtml(p.req_name || '')}${p.req_number ? ` #${escapeHtml(p.req_number)}` : ''})</option>
      ${roster.map((m) => `<option value="${m.id}" ${m.id === selected ? 'selected' : ''}>
        ${m.number !== '' && m.number != null ? `#${m.number} ` : ''}${escapeHtml(m.name)}${linked.has(m.id) && m.id !== p.member_id ? ' (이미 연결됨)' : ''}</option>`).join('')}
    </select>`;
  const who = (p) => `
    <div class="title">${escapeHtml(p.member_id ? byId[p.member_id]?.name || '(명단에 없음)' : p.req_name || '')}
      <span class="badge ${p.role === 'officer' ? 'red' : ''}">${ROLE[p.role]}</span>${p.id === myId ? '<span class="meta"> 나</span>' : ''}</div>
    <div class="meta">카카오: ${escapeHtml(p.kakao_name || '-')} · 신청: ${escapeHtml(p.req_name || '-')}${p.req_number ? ` #${escapeHtml(p.req_number)}` : ''}</div>`;

  const pending = profiles.filter((p) => p.role === 'pending');
  const approved = profiles.filter((p) => p.role === 'member' || p.role === 'officer')
    .sort((a, b) => (a.role === b.role ? 0 : a.role === 'officer' ? -1 : 1));
  const rejected = profiles.filter((p) => p.role === 'rejected');

  app.innerHTML = `
    <div class="members-admin">
      <p class="meta"><a href="#/admin">← 관리</a></p>
      <h2>가입 신청 <span class="meta">${pending.length}명</span></h2>
      ${pending.map((p) => `
        <div class="card" data-id="${p.id}">
          ${who(p)}
          ${select(p, guess(p)?.id || (roster.length ? '' : '__new'))}
          <div class="row" style="margin-top:8px">
            <button data-approve>승인</button>
            <button class="ghost" data-reject>거절</button>
          </div>
        </div>`).join('') || '<p class="empty">새 신청이 없습니다.</p>'}

      <h2>회원 <span class="meta">${approved.length}명</span></h2>
      ${approved.map((p) => `
        <details class="card" data-id="${p.id}">
          <summary>${who(p)}</summary>
          ${select(p, p.member_id)}
          <div class="row" style="margin-top:8px">
            <button class="ghost" data-relink>연결 변경</button>
            ${p.role === 'officer' ? '<button class="ghost" data-role="member">회원으로 변경</button>' : '<button class="ghost" data-role="officer">임원으로 지정</button>'}
            <button class="ghost" data-reject>내보내기</button>
          </div>
        </details>`).join('') || '<p class="empty">승인된 카카오 회원이 없습니다.</p>'}

      ${rejected.length ? `
        <details class="archive">
          <summary>거절·내보낸 계정 · ${rejected.length}</summary>
          ${rejected.map((p) => `
            <div class="card" data-id="${p.id}">
              ${who(p)}
              <div class="row" style="margin-top:8px"><button class="ghost" data-delete>기록 삭제 (다시 신청 가능)</button></div>
            </div>`).join('')}
        </details>` : ''}
    </div>`;

  const update = async (id, patch) => {
    const { error: err } = await remote.from('team_members').update({ ...patch, updated_at: new Date().toISOString() })
      .eq('team_id', me.team.id).eq('user_id', id);
    if (err) toast(`저장하지 못했습니다: ${err.message}`);
    renderMembers(app);
  };
  // 선택한 명단 회원 id. "새 회원으로 추가"면 신청 이름·등번호로 명단에 넣고 그 id
  const linkOf = (card, p) => {
    const v = card.querySelector('[data-link]')?.value;
    if (v !== '__new') return v;
    const id = uid();
    const num = String(p.req_number || '').trim();
    store.update((st) => st.members.push({ id, name: p.req_name || p.kakao_name || '이름 없음', number: /^\d+$/.test(num) ? +num : '' }));
    return id;
  };

  app.querySelectorAll('[data-id]').forEach((card) => {
    const id = card.dataset.id;
    const p = profiles.find((x) => x.id === id);
    card.querySelector('[data-approve]')?.addEventListener('click', () => {
      const mid = linkOf(card, p);
      if (!mid) return toast('명단에서 누구인지 선택해 주세요.');
      if (linked.has(mid) && !confirm('이 회원은 이미 다른 카카오 계정과 연결되어 있습니다. 그래도 연결할까요?')) return;
      update(id, { member_id: mid, role: 'member' });
    });
    card.querySelector('[data-relink]')?.addEventListener('click', () => {
      const mid = linkOf(card, p);
      if (!mid) return toast('명단에서 누구인지 선택해 주세요.');
      update(id, { member_id: mid });
    });
    card.querySelector('[data-role]')?.addEventListener('click', (e) => {
      const role = e.target.dataset.role;
      if (role === 'member' && id === myId && !confirm('내 임원 권한을 해제하면 관리 기능을 쓸 수 없게 됩니다. 계속할까요?')) return;
      if (role === 'officer' && !confirm(`${byId[p.member_id]?.name || p.req_name} 님을 임원으로 지정할까요? 회비·인스타·회원 관리를 모두 쓸 수 있게 됩니다.`)) return;
      update(id, { role });
    });
    card.querySelector('[data-reject]')?.addEventListener('click', () => {
      if (!confirm(p.role === 'pending' ? '이 신청을 거절할까요?' : '이 계정을 내보낼까요? 더 이상 앱을 이용할 수 없습니다.')) return;
      update(id, { role: 'rejected' });
    });
    card.querySelector('[data-delete]')?.addEventListener('click', async () => {
      const { error: err } = await remote.from('team_members').delete().eq('team_id', me.team.id).eq('user_id', id);
      if (err) toast(`삭제하지 못했습니다: ${err.message}`);
      renderMembers(app);
    });
  });
}
