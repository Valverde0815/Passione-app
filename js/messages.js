// 카톡방에 보낼 문구 모음. 말투·이모지는 여기서 바꾸면 됩니다.
import { formatDate, matchLabel } from './store.js';

const won = (n) => Number(n).toLocaleString('ko-KR') + '원';

export function noticeMsg(n) {
  return `📢 [FC PASSIONE 공지]\n${n.title}\n\n${n.body}`;
}

export function matchMsg(m) {
  const head = m.type === '훈련' ? '팀 훈련' : `${m.type}전 vs ${m.opponent || '상대 미정'}`;
  return [
    `⚽ [FC PASSIONE 일정 안내]`,
    `${head}`,
    `🗓 ${formatDate(m.date)} ${m.time}`,
    `📍 ${m.place}`,
    ``,
    `참석 여부 댓글(또는 투표)로 알려 주세요! ✅ 참석 / ❌ 불참`,
  ].join('\n');
}

export function resultMsg(m) {
  const { us, them } = m.result;
  const word = us > them ? '승리 🎉' : us < them ? '패배' : '무승부';
  return `⚽ [경기 결과]\n${formatDate(m.date)} vs ${m.opponent || '상대팀'}\nFC PASSIONE ${us} : ${them} ${word}\n\n모두 수고하셨습니다!`;
}

export function attendanceMsg(m, members, att) {
  const pick = (v) => members.filter((mb) => att[mb.id] === v).map((mb) => mb.name);
  const yes = pick('yes');
  const maybe = pick('maybe');
  const none = members.filter((mb) => !att[mb.id]).map((mb) => mb.name);
  return [
    `✅ [${formatDate(m.date)} ${matchLabel(m)} 참석 현황]`,
    `참석 ${yes.length}명: ${yes.join(', ') || '-'}`,
    maybe.length ? `미정 ${maybe.length}명: ${maybe.join(', ')}` : '',
    none.length ? `\n아직 응답 안 한 분: ${none.join(', ')}\n확인 부탁드려요 🙏` : '',
  ].filter(Boolean).join('\n');
}

export function duesMsg(month, dues, unpaidNames) {
  const [y, mo] = month.split('-').map(Number);
  return [
    `💰 [${y}년 ${mo}월 회비 안내]`,
    `금액: ${won(dues.amount)}`,
    `기한: ${mo}월 ${dues.dueDay}일까지`,
    `계좌: ${dues.account}`,
    ``,
    unpaidNames.length
      ? `미납: ${unpaidNames.join(', ')}님\n확인 후 입금 부탁드립니다 🙏`
      : `전원 납부 완료! 감사합니다 👏`,
  ].join('\n');
}
