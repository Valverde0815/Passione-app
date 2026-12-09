// FC PASSIONE 푸시 알림 발송 (Supabase Edge Function: send-push)
// 임원 앱에서 공지·투표를 올릴 때 호출 → 알림을 켠 모든 기기로 발송
// 필요한 Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (private/vapid-keys.txt)
// SUPABASE_URL · SUPABASE_ANON_KEY · SUPABASE_SERVICE_ROLE_KEY 는 Supabase가 자동으로 넣어 줌
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const pub = Deno.env.get('VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return json({ error: 'VAPID 키가 Secrets에 없습니다.' }, 500);

  // 1) 보낸 사람이 임원인지 확인 (그 사람의 로그인 토큰으로 is_officer 호출)
  const authHeader = req.headers.get('Authorization') ?? '';
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: isOfficer, error: authErr } = await asUser.rpc('is_officer');
  if (authErr || !isOfficer) return json({ error: '임원만 알림을 보낼 수 있습니다.' }, 403);

  // 2) 내용
  const { title, body, url: path } = await req.json().catch(() => ({}));
  if (!title) return json({ error: '제목이 없습니다.' }, 400);
  const payload = JSON.stringify({ title: String(title).slice(0, 100), body: String(body ?? '').slice(0, 300), url: String(path ?? '') });

  // 3) 구독 목록 (서버 키로 읽음) → 발송, 만료된 구독은 정리
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: subs, error } = await admin.from('push_subscriptions').select('endpoint, p256dh, auth');
  if (error) return json({ error: error.message }, 500);

  webpush.setVapidDetails('https://valverde0815.github.io/Passione-app/', pub, priv);
  let sent = 0;
  const gone: string[] = [];
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(s.endpoint); // 앱 삭제·알림 해제된 기기
      else console.error('push failed', code, (e as Error).message);
    }
  }));
  if (gone.length) await admin.from('push_subscriptions').delete().in('endpoint', gone);

  return json({ sent, failed: (subs?.length ?? 0) - sent - gone.length, removed: gone.length });
});
