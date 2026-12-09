// 푸시 알림 (PWA 웹 푸시)
// - 안드로이드: 크롬에서 바로 가능 (홈 화면 추가 권장)
// - 아이폰: iOS 16.4 이상 + Safari "홈 화면에 추가" 후 홈 아이콘으로 연 앱에서만 가능
import { remote } from './remote.js';
import { VAPID_PUBLIC_KEY } from './config.js';

export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// 앱 시작 때 등록 (캐시는 하지 않음 → 업데이트가 바로 반영됨)
export function registerServiceWorker() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('서비스 워커 등록 실패', e));
}

// 'on' | 'off' | 'denied' | 'ios-install'(홈 화면에 추가 필요) | 'unsupported'
export async function pushState() {
  if (!supported()) return isIOS() && !isStandalone() ? 'ios-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration(); // 등록 실패 시 ready는 끝나지 않으므로 사용 안 함
  if (!reg) return 'unsupported';
  return (await reg.pushManager.getSubscription()) ? 'on' : 'off';
}

function keyBytes(b64) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export async function enablePush() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('알림 권한이 허용되지 않았습니다.');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  const { endpoint, keys } = sub.toJSON();
  await remote.rpc('save_push', { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth });
}

export async function disablePush() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  await remote.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

// 임원: 알림 보내기 (Edge Function send-push). 결과 { users, sent } 또는 { error }
// { action: 'custom', title, body, url } — 회원 전체 / { action: 'new_match', match_id } — 그 경기 미응답자
export async function sendPush(payload) {
  try {
    const { data, error } = await remote.client.functions.invoke('send-push', { body: payload });
    if (error) {
      if (error.context?.status === 404 || error.message.includes('Failed to send')) {
        return { error: '알림 서버(send-push)가 아직 설정되지 않았습니다.' };
      }
      let detail = error.message;
      try { detail = (await error.context.json()).error || detail; } catch { /* 본문 없음 */ }
      return { error: detail };
    }
    return data;
  } catch (e) {
    return { error: e.message };
  }
}
