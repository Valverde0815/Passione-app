# FC PASSIONE 회원용 웹앱

축구 동호회 FC PASSIONE 운영용 도구입니다. 핵심은 **카톡방에 보낼 문구와
인스타에 올릴 이미지를 버튼 한 번으로 만드는 것**입니다.
빌드 도구나 패키지 설치 없이 HTML/CSS/JavaScript만으로 동작합니다.

## 기능

| 탭 | 내용 |
| --- | --- |
| 📅 일정 | 일정 추가/삭제, **기록 입력**(상대팀·스코어·득점/도움·포메이션·라인업·교체·MOM), 💬 카톡 문구 |
| ✅ 출석 | 참석/미정/불참 체크, 💬 참석 현황 + 미응답자 카톡 문구 |
| 📢 공지 | 작성/삭제/고정, 💬 공지 카톡 문구 |
| 💰 회비 | 월별 납부 체크, 금액·기한·계좌 설정, 💬 미납자 안내 카톡 문구 |
| 📸 인스타 | 경기 결과·라인업·예고·공지 이미지(1080×1350)와 캡션. 결과+라인업 2장 한 번에 저장 |

### 💬 카톡 / 📸 인스타 버튼 동작

- **휴대폰(HTTPS 주소)**: 공유 창이 뜸 → 카카오톡 → 단톡방 선택 / 인스타그램 선택.
  인스타 공유 시 캡션은 자동 복사되니 붙여넣기만 하면 됩니다.
- **PC 또는 http:// 주소**: 문구는 클립보드로 복사, 이미지는 PNG 다운로드.
- 카톡 단톡방에 **자동으로** 올리는 공식 방법은 없습니다(카카오 API는 단톡방 전송 미지원,
  비공식 봇은 계정 정지 위험). 그래서 "만들기는 자동, 보내기는 버튼 한 번" 방식입니다.
- 문구의 말투·이모지는 `js/messages.js`에서 바꿀 수 있습니다.

## 인스타 고정 틀(템플릿) 쓰기

1. 디자인해 둔 틀을 1080×1350 PNG로 내보내서 `assets/templates/`에 넣습니다.
   - `result.png` 경기 결과 / `lineup.png` 라인업 / `preview.png` 경기 예고 / `notice.png` 공지
   - 틀에는 배경·로고 등 **고정 요소만** 두고, 바뀌는 글자(스코어, 이름 등)는 비워 두세요.
2. `js/insta/layout.js`에서 각 글자의 위치(x, y)·크기·색을 틀에 맞게 조정합니다.
   틀에 경기장 그림이 있으면 `lineup.pitch.drawLines`를 `false`로 하고 `x, y, w, h`를 그 경기장 영역에 맞추세요.
3. 파일이 없으면 기본 검정/빨강 배경으로 그려집니다.

## 실행 방법

ES 모듈을 사용하므로 파일을 더블클릭(`file://`)하지 말고 로컬 서버로 여세요.

```bash
cd passione-app
python3 -m http.server 8000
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
supabase/setup.sql  DB 테이블·권한 설정
js/messages.js      카톡 문구 템플릿
js/share.js         공유 시트 / 클립보드 복사 / 이미지 공유
js/views/*.js       화면별 코드 (match.js = 경기 기록 입력)
js/insta/layout.js  인스타 이미지 글자 위치·크기·색 설정
js/insta/render.js  인스타 이미지 그리기
assets/templates/   인스타 고정 틀 PNG
```

## 임원끼리 데이터 공유하기 (Supabase, 무료)

`js/config.js`가 비어 있으면 **혼자 쓰기 모드**(이 브라우저에만 저장, 예시 데이터)로 동작합니다.
설정하면 **공유 모드**: 임원 로그인, 모두가 같은 데이터를 봅니다.

1. https://supabase.com 가입 → New project (Region: Northeast Asia (Seoul))
2. SQL Editor → `supabase/setup.sql` 내용 붙여넣기 → 임원 이메일 적기(소문자) → Run
3. Authentication → Users → Add user → 임원별 이메일/비밀번호 생성 (Auto Confirm 체크)
4. Project Settings → API의 Project URL, anon public key를 `js/config.js`에 입력

- 임원 추가: setup.sql의 `insert into officers ...` 줄에 이메일 추가 후 다시 Run + 3번
- 두 명이 동시에 고쳐도 서로 덮어쓰지 않도록 충돌 시 최신 데이터에 다시 적용합니다.
- 앱으로 돌아올 때마다 최신 데이터를 받아 옵니다.

## 현재 한계 / 다음 단계

- 회원이 직접 출석을 누르는 기능은 없습니다 (임원만 로그인).
- 임원 간 권한 구분은 없습니다 (임원이면 모두 수정 가능).
- 초기화하려면 브라우저 개발자 도구 콘솔에서 `localStorage.removeItem('passione-data-v1')`.
