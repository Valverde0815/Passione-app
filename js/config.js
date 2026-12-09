// Supabase 연결 정보 (Supabase 대시보드 → Project Settings → API)
// 비워 두면 "혼자 쓰기" 모드: 데이터가 이 브라우저에만 저장됩니다.
// anon key는 공개돼도 되는 키입니다. 데이터는 임원 로그인 + supabase/setup.sql의 권한 규칙으로 보호됩니다.
export const SUPABASE_URL = 'https://shpmzxlrkzkfyyewhjse.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_WFgS2_XdrJbuDAexu89yfw_qlXHvxVb';

// 아이디 로그인: '@' 없이 아이디만 입력하면 뒤에 이 주소를 붙여 로그인합니다.
// 예) seungchan → seungchan@fcpassione.app  (실제 메일은 오가지 않음. 이메일 전체를 입력해도 로그인 가능)
// Supabase에서 임원 계정을 만들 때도 "아이디@fcpassione.app" 형식으로 만드세요.
export const ID_DOMAIN = 'fcpassione.app';

// 푸시 알림 공개 키 (VAPID). 공개돼도 되는 값입니다. 짝이 되는 비공개 키는 Supabase Secrets에만 둡니다.
export const VAPID_PUBLIC_KEY = 'BBl0ysNSSIC5Ttdo-LQrwULAiQkvnndKQfyMsLQLe5cLGeVxTVSfE2yD8AeI1VLwUfdeMsiPmQbxAAQicahG-wg';

// 앱 이름 (로그인 화면). 스토어에 올릴 이름이 정해지면 여기와 manifest.webmanifest, index.html의 <title>을 바꾸세요.
export const APP_NAME = 'FC PASSIONE';

// Apple 로그인: 앱스토어 출시 때 필수 (카카오 로그인을 제공하므로).
// Supabase → Authentication → Providers → Apple 설정을 마친 뒤 true로 바꾸세요.
export const APPLE_LOGIN = false;
