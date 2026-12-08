// 카톡/인스타로 "보내기" 공용 기능.
// - 휴대폰(HTTPS 또는 localhost): 공유 시트가 떠서 카카오톡·인스타그램을 고를 수 있음
// - 그 외: 클립보드에 복사 → 단톡방에 붙여넣기

export async function shareText(text) {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return; // 사용자가 취소
    }
  }
  copyText(text);
}

export async function shareImage(canvas, filename, caption = '') {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      // 인스타는 공유로 넘어온 캡션을 무시하므로 캡션은 미리 복사해 둠
      if (caption) copyText(caption, true);
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  // 공유가 안 되는 환경(PC 등)에서는 다운로드
  const a = document.createElement('a');
  a.download = filename;
  a.href = URL.createObjectURL(blob);
  a.click();
  URL.revokeObjectURL(a.href);
}

// HTTP(비보안) 환경에서도 동작하도록 execCommand 방식 사용
export function copyText(text, silent = false) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* 무시 */ }
  ta.remove();
  if (!silent) {
    if (ok) alert('복사했습니다. 카톡방에 붙여넣기 하세요.');
    else prompt('아래 내용을 길게 눌러 복사하세요.', text);
  }
}
