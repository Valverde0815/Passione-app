// Supabase 연결. 테이블 club_data: 팀(team_id) × 항목(key)마다 한 줄 { data(jsonb), version }
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const TABLE = 'club_data';
let sb = null;

// 인터넷이 약할 때: 마지막으로 받은 내용을 이 기기에 보관해 두었다가 보여줌 (읽기 전용)
const CACHE = 'lr-cache:';
const READ_RPCS = new Set(['my_teams', 'member_schedule', 'team_stats']);
const isNetworkError = (e) => !navigator.onLine || /fetch|network|load failed|timed? ?out/i.test(e?.message || String(e));
function saveCache(key, value) {
  try { localStorage.setItem(CACHE + key, JSON.stringify(value)); } catch { /* 저장 공간 부족 등은 무시 */ }
}
function loadCache(key) {
  try { const raw = localStorage.getItem(CACHE + key); return raw ? JSON.parse(raw) : undefined; } catch { return undefined; }
}
export function clearCache() {
  Object.keys(localStorage).filter((k) => k.startsWith(CACHE)).forEach((k) => localStorage.removeItem(k));
}

// 서버 요청 → 성공하면 보관, 연결 문제로 실패하면 보관본 (없으면 원래 오류)
async function cached(key, load) {
  try {
    const value = await load();
    saveCache(key, value);
    return value;
  } catch (e) {
    const old = isNetworkError(e) ? loadCache(key) : undefined;
    if (old === undefined) throw e;
    remote.markOffline();
    return old;
  }
}

export const remote = {
  enabled: !!(SUPABASE_URL && SUPABASE_ANON_KEY),
  offline: false,

  // 화면 위에 "마지막으로 불러온 내용" 안내. 연결이 돌아오면 사라짐
  markOffline() {
    if (this.offline) return;
    this.offline = true;
    const bar = document.createElement('div');
    bar.className = 'offline-bar';
    bar.textContent = '인터넷 연결이 약해 마지막으로 불러온 내용을 보여주고 있어요';
    document.body.prepend(bar);
    window.addEventListener('online', () => { this.offline = false; bar.remove(); }, { once: true });
  },

  cached,

  async init() {
    if (sb) return;
    // 혼자 쓰기 모드에서는 라이브러리를 아예 받지 않음
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    // pkce: 카카오 로그인 후 ?code=로 돌아옴 (#/일정 같은 화면 주소와 겹치지 않음)
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: 'pkce' } });
    await sb.auth.getSession(); // 카카오에서 돌아온 경우 여기서 로그인 완료
    const url = new URL(location.href);
    // 카카오 로그인 실패 시 ?error_description=... 으로 돌아옴 → 로그인 화면에 표시
    this.authError = url.searchParams.get('error_description') || url.searchParams.get('error') || '';
    if (['code', 'error', 'error_code', 'error_description'].some((k) => url.searchParams.has(k))) {
      ['code', 'error', 'error_code', 'error_description', 'state'].forEach((k) => url.searchParams.delete(k));
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  },

  get client() { return sb; },

  async signInWithKakao() { return this.signInWithOAuth('kakao'); },

  // kakao / apple
  async signInWithOAuth(provider) {
    const { error } = await sb.auth.signInWithOAuth({
      provider,
      options: { redirectTo: location.origin + location.pathname },
    });
    if (error) throw error;
  },

  // 서버 함수 호출 (supabase/member.sql). 실패하면 한국어 메시지 그대로 던짐
  async rpc(name, args) {
    const call = async () => {
      const { data, error } = await sb.rpc(name, args);
      if (error) throw new Error(error.message);
      return data;
    };
    return READ_RPCS.has(name) ? cached(`rpc:${name}:${JSON.stringify(args || {})}`, call) : call();
  },

  from(table) { return sb.from(table); },

  async session() {
    const { data } = await sb.auth.getSession();
    return data.session;
  },

  async signIn(email, password) {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
  },

  async signOut() {
    clearCache();
    await sb.auth.signOut();
  },

  // 지금 보고 있는 팀 (club_data는 팀별로 저장)
  team: null,

  async fetch(keys) {
    return cached(`club:${this.team}:${keys || 'all'}`, async () => {
      let q = sb.from(TABLE).select('key, data, version').eq('team_id', this.team);
      if (keys) q = q.in('key', keys);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    });
  },

  async insert(rows) {
    const { error } = await sb.from(TABLE).upsert(rows.map((r) => ({ ...r, team_id: this.team })),
      { onConflict: 'team_id,key', ignoreDuplicates: true });
    if (error) throw error;
  },

  // 내가 마지막으로 본 version일 때만 덮어씀. 그 사이 누가 고쳤으면 null 반환(충돌)
  async update(key, data, version) {
    const { data: rows, error } = await sb.from(TABLE)
      .update({ data, version: version + 1, updated_at: new Date().toISOString() })
      .eq('team_id', this.team)
      .eq('key', key)
      .eq('version', version)
      .select('version');
    if (error) throw error;
    return rows.length ? rows[0].version : null;
  },
};
