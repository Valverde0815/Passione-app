# 모두의 라커룸 (FC PASSIONE에서 시작한 축구팀 운영 앱)

축구 동호회 FC PASSIONE 운영용 도구입니다. 핵심은 **카톡방에 보낼 문구와
인스타에 올릴 이미지를 버튼 한 번으로 만드는 것**입니다.
빌드 도구나 패키지 설치 없이 HTML/CSS/JavaScript만으로 동작합니다.

## 기능

**여러 팀**이 함께 쓰는 앱입니다. 팀마다 데이터가 분리되고, 같은 사람이 여러 팀에 속할 수 있으며
팀마다 역할(회원/임원)이 따로입니다. 권한은 화면이 아니라 **DB(RLS)에서** 막습니다.

- 팀 가입: 카카오 로그인 → **초대 코드** 또는 **팀 이름 검색** → 이름·등번호로 신청 → 그 팀 임원이 승인
- 새 팀: 누구나 만들 수 있고 만든 사람이 첫 임원 (관리 → 팀 설정에서 초대 코드 공유)
- 인스타 게시물: PPT 틀이 있는 팀(파시오네)만
- 🤝 매칭(임원): 상대 팀 구하는 글 올리기 · 다른 팀 글에 신청 → 수락하면 **두 팀 일정에 경기 자동 추가**,
  연락처는 수락된 두 팀끼리만 공개, 신청·수락·거절 알림

| 탭 | 회원 | 임원 (추가로) |
| --- | --- | --- |
| 📅 일정 | 경기 일정·결과, **참석/미정/불참 응답**(경기 시작 시각까지), 응답자 이름 | 일정 추가(🔔 알림), **기록 입력**, 💬 카톡 문구 |
| 📢 공지 | 공지 보기 | 작성·수정·삭제·고정, 🔔 알림, 💬 카톡 문구 |
| 🛠️ 관리 | — | ✅ 출석 관리(용병·경기 공지 카톡 문구), 💰 회비, 📸 인스타, 👥 회원 관리(가입 승인·임원 지정), 🔔 알림 보내기 |
| 👤 내 정보 | 🔔 알림 켜기, 아이폰 홈 화면 추가 안내 | |

- 로그인: **카카오** (회원·임원 모두). 처음 로그인하면 이름·등번호로 **가입 신청 → 임원 승인** 후 이용.
- 비상용 임원 아이디(`fcpassione`): 첫 화면에는 보이지 않음. 앱 주소 끝에 `#/admin-login`을 붙여 들어가면 "임원 아이디로 로그인"이 나옴 (카카오 장애·앱 심사용).
- 🔔 알림: 새 일정 등록(미응답자) · 매일 밤 10시(미응답자) · 경기 전날 밤 10시('미정'인 사람) · 임원 수동 알림
- 회원이 DB에서 읽을 수 없는 것: 회비, 경기 기록 세부·용병, 인스타 데이터, 다른 회원의 카카오 정보.

### 💬 카톡 / 📸 인스타 버튼 동작

- **휴대폰(HTTPS 주소)**: 공유 창이 뜸 → 카카오톡 → 단톡방 선택 / 인스타그램 선택.
  인스타 공유 시 캡션은 자동 복사되니 붙여넣기만 하면 됩니다.
- **PC 또는 http:// 주소**: 문구는 클립보드로 복사, 이미지는 PNG 다운로드.
- 카톡 단톡방에 **자동으로** 올리는 공식 방법은 없습니다(카카오 API는 단톡방 전송 미지원,
  비공식 봇은 계정 정지 위험). 그래서 "만들기는 자동, 보내기는 버튼 한 번" 방식입니다.
- 문구의 말투·이모지는 `js/messages.js`에서 바꿀 수 있습니다.

## 폰트 규칙

한글은 **KFA 고딕**, 영문·숫자·기호는 **LaLiga Players**를 씁니다 (앱 화면, 인스타 이미지 모두).
`css/fonts.css`에서 글자 단위로 자동으로 나뉩니다. 폰트 파일은 `assets/fonts/`.

## 경기 정보 (운영양식 기준)

경기 ID `PS-YYYYMMDD-01`, 구분(친선/K7/서울시민리그/풋살/자체전), 라운드, 집합·시작·종료 시각, 장소,
유니폼, 상태(예정/진행 확인/개최 미확인/취소). 지난 경기는 일정 탭 아래 **아카이브**에 연도별로 모입니다.

## 인스타 이미지 (PPT 템플릿 기준)

`FC_PASSIONE_경기업로드_템플릿.pptx`의 배경과 글자 위치·크기·색을 그대로 옮겼습니다.

| 종류 | PPT 슬라이드 | 배경 |
| --- | --- | --- |
| 라인업 (리스트형) | 1 | `assets/templates/lineup.png` |
| 경기 결과 WIN / DRAW / LOSS | 6 / 7 / 8 | `assets/templates/result-*.png` |
| 경기 예고 | (PPT에 없음, 같은 배경·색) | `assets/templates/base.png` |

- 글자 위치는 `js/insta/layout.js` (PPT 좌표를 1080×1350 픽셀로 환산한 값)
- 경기 편집 화면에서 **주장(C 뱃지)**, **감독**, **상대 약자**, **상대팀 득점**을 입력
- 대회명 표시(예: `강남구 K7 리그 1R`)는 `layout.js`의 `COMPETITION`에서 바꿈

## 회비

1년에 한 번. 연도별로 회원마다 **납부 완료 / 미납 / 면제(사유)**. 미납자에게 카톡 안내 문구.

## 실행 방법

ES 모듈을 사용하므로 파일을 더블클릭(`file://`)하지 말고 로컬 서버로 여세요.

```bash
cd passione-app
python3 serve.py
```

브라우저에서 http://localhost:8000 접속.

### 휴대폰에서 쓰기 (권장: GitHub Pages)

휴대폰의 공유 창은 HTTPS에서만 동작합니다. GitHub 저장소에 올린 뒤
Settings → Pages → Branch 선택 → Save 하면 `https://<아이디>.github.io/passione-app/`
주소가 생깁니다. 휴대폰에서 열고 "홈 화면에 추가"하면 앱처럼 쓸 수 있습니다.

## 구조

```
index.html          화면 틀 + 하단 탭
css/style.css       스타일 (모바일 우선)
js/app.js           해시 라우터 (#/schedule, #/attendance, ...)
js/config.js        Supabase 연결 정보 (비우면 혼자 쓰기 모드)
js/store.js         데이터 저장 + 동기화 + 공용 헬퍼
js/remote.js        Supabase 통신
supabase/setup.sql  DB 테이블·권한 설정 (임원 데이터)
supabase/member.sql 회원 기능: 프로필·공지·투표·푸시 테이블, 권한 규칙, 서버 함수
supabase/functions/send-push/  푸시 알림 발송 (Edge Function)
supabase/notifications.sql 알림 내역 (위쪽 🔔)
js/me.js            로그인한 사람의 역할
js/push.js          푸시 알림 켜기/끄기/보내기
sw.js, manifest.webmanifest  홈 화면 앱(PWA) + 알림 받기
js/messages.js      카톡 문구 템플릿
js/share.js         공유 시트 / 클립보드 복사 / 이미지 공유
js/views/*.js       화면별 코드 (match.js = 경기 기록 입력)
js/insta/layout.js  인스타 이미지 글자 위치·크기·색 설정
js/insta/render.js  인스타 이미지 그리기
js/players.js       경기 기록 속 선수(명단 회원/용병) 찾기·표시
css/fonts.css       KFA 고딕 + LaLiga 폰트 설정
private/            (커밋 안 됨) 회원 데이터가 든 가져오기 SQL 등
assets/templates/   인스타 고정 틀 PNG
```

## 임원끼리 데이터 공유하기 (Supabase, 무료)

`js/config.js`가 비어 있으면 **혼자 쓰기 모드**(이 브라우저에만 저장, 예시 데이터)로 동작합니다.
설정하면 **공유 모드**: 임원 로그인, 모두가 같은 데이터를 봅니다.

1. https://supabase.com 가입 → New project (Region: Northeast Asia (Seoul))
2. SQL Editor → `supabase/setup.sql` 내용 붙여넣기 → 임원 이메일 적기(소문자) → Run
3. Authentication → Users → Add user → 임원별 이메일/비밀번호 생성 (Auto Confirm 체크)
4. Project Settings → API의 Project URL, anon public key를 `js/config.js`에 입력

- 로그인은 **아이디**로: `honggildong` 입력 → 내부적으로 `honggildong@fcpassione.app` (`js/config.js`의 `ID_DOMAIN`)
- 임원 추가 (아이디는 영문 소문자·숫자):
  1. SQL Editor: `insert into officers (email) values ('honggildong@fcpassione.app');`
  2. Authentication → Users → Add user: 같은 주소 + 비밀번호, Auto Confirm 체크
- 두 명이 동시에 고쳐도 서로 덮어쓰지 않도록 충돌 시 최신 데이터에 다시 적용합니다.
- 앱으로 돌아올 때마다 최신 데이터를 받아 옵니다.

## 회원 기능 설정 (한 번만)

1. **SQL**: Supabase → SQL Editor에서 순서대로 실행 (여러 번 실행해도 안전)
   `supabase/setup.sql` → `supabase/member.sql` → `supabase/teams.sql` → `supabase/matching.sql` → `supabase/kits.sql` → `supabase/extras.sql` → `supabase/geo.sql` → `supabase/notifications.sql`
2. **첫 임원 지정**: 본인 카카오로 앱 로그인 → 가입 신청 →
   다른 브라우저(또는 로그아웃 후)에서 `fcpassione`로 로그인 → 관리 → 회원 관리 → 승인 → **임원으로 지정**
3. **푸시 알림** (선택)
   - Edge Functions → Deploy a new function → Via Editor → 이름 `send-push` →
     `supabase/functions/send-push/index.ts` 내용 붙여넣기 → Deploy
   - 함수 설정(Details)에서 **Verify JWT(Enforce JWT verification) 끄기** — 함수가 직접 임원인지 확인함
   - Edge Functions → Secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET` (값은 `private/vapid-keys.txt`, 저장소에 없음)
   - SQL Editor: `private/cron.sql` 실행 → 매일 밤 10시 알림 예약 (형식은 `supabase/cron.sql`)
   - (투표 기능은 화면에서 뺐습니다. member.sql의 polls 테이블은 쓰이지 않고 남아 있습니다.)

## 스토어 출시

`STORE.md` 참고 (플레이스토어 먼저 권장, 앱스토어는 Apple 로그인·네이티브 알림 등 추가 작업 필요).

## 현재 한계 / 다음 단계

- 임원 간 권한 구분은 없습니다 (임원이면 모두 수정 가능).
- 아이폰 푸시는 iOS 16.4 이상 + 홈 화면에 추가한 앱에서만 됩니다 (애플 제한).
- 앱 아이콘(`assets/icons/`)은 임시 디자인입니다. 팀 로고 PNG를 주면 교체할 수 있습니다.
- 초기화하려면 브라우저 개발자 도구 콘솔에서 `localStorage.removeItem('passione-data-v1')`.
