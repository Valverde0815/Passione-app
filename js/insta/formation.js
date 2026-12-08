// 포메이션 문자열("4-2-3-1")을 슬롯 목록과 경기장 좌표로 바꿉니다.
// 좌표: x 0(왼쪽)~1(오른쪽), y 0(상대 골문)~1(우리 골문)

export const COMMON_FORMATIONS = ['4-4-2', '4-3-3', '4-2-3-1', '4-1-4-1', '3-5-2', '3-4-3', '5-3-2'];

export function parseFormation(str) {
  if (!/^\d(-\d)+$/.test(str || '')) return null;
  const lines = str.split('-').map(Number);
  if (lines.reduce((a, b) => a + b, 0) !== 10) return null;
  return lines;
}

export function formationSlots(str) {
  const lines = parseFormation(str);
  if (!lines) return [];
  const slots = [{ label: 'GK', x: 0.5, y: 0.9 }];
  const top = 0.14;
  const bottom = 0.7;
  lines.forEach((count, li) => {
    const y = lines.length === 1 ? bottom : bottom - (bottom - top) * (li / (lines.length - 1));
    const role = li === 0 ? 'DF' : li === lines.length - 1 ? 'FW' : 'MF';
    for (let i = 0; i < count; i++) {
      slots.push({ label: `${role} ${i + 1}`, x: (i + 1) / (count + 1), y });
    }
  });
  return slots;
}
