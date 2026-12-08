// ─────────────────────────────────────────────────────────────
// 인스타 이미지 레이아웃 설정
//
// 고정 틀(템플릿) 이미지를 assets/templates/ 에 넣으면 배경으로 사용됩니다.
//   result.png  → 경기 결과
//   lineup.png  → 라인업
//   preview.png → 경기 예고
// 파일이 없으면 기본 배경을 그립니다.
//
// 글자 위치(x, y: 픽셀), 크기, 색은 틀에 맞게 아래 숫자만 고치면 됩니다.
// align: 'left' | 'center' | 'right'
// ─────────────────────────────────────────────────────────────

export const SIZE = { w: 1080, h: 1350 }; // 인스타 세로 피드(4:5)

export const FONT = '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
export const RED = '#c8102e';

export const LAYOUT = {
  result: {
    template: 'assets/templates/result.png',
    title:     { x: 540, y: 230, size: 80, color: '#fff', bold: true, text: 'FULL TIME' },
    date:      { x: 540, y: 320, size: 40, color: '#bbb' },
    home:      { x: 290, y: 470, size: 48, color: '#fff', bold: true, maxWidth: 420 },
    away:      { x: 790, y: 470, size: 48, color: '#fff', bold: true, maxWidth: 420 },
    score:     { x: 540, y: 640, size: 220, color: '#fff', bold: true },
    outcome:   { x: 540, y: 800, size: 72, color: RED, bold: true },
    scorers:   { x: 540, y: 920, size: 42, color: '#ddd', lineHeight: 62, maxLines: 6 },
    mom:       { x: 540, y: 1290, size: 38, color: '#fff', bold: true },
  },
  lineup: {
    template: 'assets/templates/lineup.png',
    title:     { x: 540, y: 120, size: 64, color: '#fff', bold: true, text: 'STARTING XI' },
    sub:       { x: 540, y: 190, size: 36, color: '#bbb' },          // 날짜 · 상대 · 포메이션
    pitch:     { x: 90, y: 240, w: 900, h: 860, drawLines: true },   // 템플릿에 경기장이 있으면 drawLines: false
    player:    { size: 34, color: '#fff', bold: true, dot: 30, dotColor: RED },
    subs:      { x: 540, y: 1180, size: 34, color: '#ddd', label: 'SUBS', maxWidth: 960 },
  },
  preview: {
    template: 'assets/templates/preview.png',
    title:     { x: 540, y: 230, size: 80, color: '#fff', bold: true, text: 'MATCH DAY' },
    date:      { x: 540, y: 380, size: 64, color: '#fff', bold: true },
    place:     { x: 540, y: 460, size: 40, color: '#bbb' },
    home:      { x: 540, y: 660, size: 84, color: '#fff', bold: true },
    vs:        { x: 540, y: 780, size: 64, color: RED, bold: true },
    away:      { x: 540, y: 900, size: 84, color: '#fff', bold: true, maxWidth: 960 },
  },
  notice: {
    template: 'assets/templates/notice.png',
    title:     { x: 540, y: 230, size: 80, color: '#fff', bold: true, text: 'NOTICE' },
    heading:   { x: 540, y: 420, size: 72, color: '#fff', bold: true, maxWidth: 920 },
    body:      { x: 540, y: 560, size: 44, color: '#ddd', lineHeight: 66, maxWidth: 880 },
  },
};

export const TEAM_NAME = 'FC PASSIONE';
export const HANDLE = '@fc_passione'; // 실제 인스타 계정으로 바꾸세요
