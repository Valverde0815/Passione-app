# FC PASSIONE 회원용 웹앱

축구 동호회 FC PASSIONE 회원용 웹앱의 기본 뼈대입니다.
빌드 도구나 패키지 설치 없이 HTML/CSS/JavaScript만으로 동작합니다.

## 기능

| 탭 | 내용 |
| --- | --- |
| 📅 일정 | 경기·훈련 일정 추가/삭제, 경기 결과(스코어) 입력 |
| ✅ 출석 | 경기별 참석/미정/불참 체크, 집계, 회원 추가 |
| 📢 공지 | 공지 작성/삭제, 상단 고정 |
| 📸 인스타 | 경기 예고·결과·참석 명단·공지 이미지(1080×1350 PNG)와 캡션 생성 |

## 실행 방법

ES 모듈을 사용하므로 파일을 더블클릭(`file://`)하지 말고 로컬 서버로 여세요.

```bash
cd passione-app
python3 -m http.server 8000
```

브라우저에서 http://localhost:8000 접속.
같은 와이파이의 휴대폰에서는 `http://<PC의 IP>:8000` 으로 접속할 수 있습니다.

## 구조

```
index.html          화면 틀 + 하단 탭
css/style.css       스타일 (모바일 우선)
js/app.js           해시 라우터 (#/schedule, #/attendance, ...)
js/store.js         데이터 저장 (localStorage) + 공용 헬퍼
js/views/*.js       화면별 코드
```

## 현재 한계 / 다음 단계

- **데이터가 각 브라우저에만 저장됩니다** (localStorage). 회원끼리 출석을 공유하려면
  서버/DB가 필요합니다. `js/store.js`만 교체하면 되도록 분리해 두었습니다
  (예: Supabase, Firebase).
- 로그인/권한 없음 — 누구나 일정·공지를 수정할 수 있습니다.
- 초기화하려면 브라우저 개발자 도구 콘솔에서 `localStorage.removeItem('passione-data-v1')`.
