// Supabase 연결. 테이블 club_data: 항목(key)마다 한 줄 { key, data(jsonb), version }
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const TABLE = 'club_data';
let sb = null;

export const remote = {
  enabled: !!(SUPABASE_URL && SUPABASE_ANON_KEY),

  async init() {
    if (sb) return;
    // 혼자 쓰기 모드에서는 라이브러리를 아예 받지 않음
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  },

  async session() {
    const { data } = await sb.auth.getSession();
    return data.session;
  },

  async signIn(email, password) {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
  },

  async signOut() {
    await sb.auth.signOut();
  },

  async fetch(keys) {
    let q = sb.from(TABLE).select('key, data, version');
    if (keys) q = q.in('key', keys);
    const { data, error } = await q;
    if (error) throw error;
    return data;
  },

  async insert(rows) {
    const { error } = await sb.from(TABLE).upsert(rows, { onConflict: 'key', ignoreDuplicates: true });
    if (error) throw error;
  },

  // 내가 마지막으로 본 version일 때만 덮어씀. 그 사이 누가 고쳤으면 null 반환(충돌)
  async update(key, data, version) {
    const { data: rows, error } = await sb.from(TABLE)
      .update({ data, version: version + 1, updated_at: new Date().toISOString() })
      .eq('key', key)
      .eq('version', version)
      .select('version');
    if (error) throw error;
    return rows.length ? rows[0].version : null;
  },
};
