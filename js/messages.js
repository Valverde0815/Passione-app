// 카톡방에 보낼 문구 모음. 말투·이모지는 여기서 바꾸면 됩니다.
import { formatDate, matchLabel, typeLabel } from './store.js';
import { scorerLines, playerLabel, playerInfo, cleanName } from './players.js';
import { competitionLabel } from './insta/render.js';
import { me } from './me.js';

// 카톡 문구 속 우리 팀 이름 (파시오네는 예전 문구 그대로)
const teamName = () => (me.team?.insta ? '파시오네' : me.team?.name || '우리 팀');

const won = (n) => Number(n).toLocaleString('ko-KR') + '원';

// "20:00" → "오후 8:00"
function korTime(hm) {
  if (!hm) return '';
  const [h, mi] = hm.split(':').map(Number);
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(mi).padStart(2, '0')}`;
}

// 경기 전 카톡 공지 (출전 선수 = 출석 '참석', 용병 = 이 경기 용병)
export function matchNotice(m, members, att = {}) {
  const dt = new Date(m.date + 'T00:00:00');
  const w = ['일', '월', '화', '수', '목', '금', '토'][dt.getDay()];
  const what = m.type === '자체전' ? '자체전' : `${m.type === '친선' ? '경기' : typeLabel(m)} vs ${m.opponent || '상대 미정'}`;
  const players = members.filter((mb) => !mb.left && att[mb.id] === 'yes')
    .map((mb) => cleanName(mb.name)).sort((a, b) => a.localeCompare(b, 'ko'));
  const guests = (m.record?.guests || []).filter((g) => g.name)
    .map((g) => (g.pos ? `${g.name} (${g.pos})` : g.name));
  const time = m.time ? `${korTime(m.time)}${m.end ? ` - ${korTime(m.end)}` : ''}` : '시간 미정';

  const sections = [
    `⚽ ${dt.getMonth() + 1}/${dt.getDate()}(${w}) ${what}`,
    `📅 일시\n${dt.getMonth() + 1}월 ${dt.getDate()}일 (${w}) ${time}${m.meet ? `\n집합 ${korTime(m.meet)}` : ''}`,
    `📍 장소\n${m.place || '미정'}`,
    m.uniform ? `👕 유니폼\n${m.uniform}${m.oppUniform ? ` (상대: ${m.oppUniform})` : ''}` : '',
    `👥 출전 선수\n${players.join('\n') || '-'}`,
    guests.length ? `👤 용병\n${guests.join('\n')}` : '',
    `👉 현재 인원: 총 ${players.length + guests.length}명`,
  ];
  return sections.filter(Boolean).join('\n\n');
}

export function resultMsg(m, members) {
  const { us, them } = m.result;
  const word = us > them ? '승리 🎉' : us < them ? '패배' : '무승부';
  const goals = (m.record?.goals || []).length ? `\n⚽ ${scorerLines(m.record, members, 99, { clean: true }).join('\n⚽ ')}` : '';
  return `⚽ [경기 결과]\n${formatDate(m.date)} ${typeLabel(m)} ${matchLabel(m)}\n${teamName()} ${us} : ${them} ${m.opponent || '상대팀'} ${word}${goals}\n\n모두 수고하셨습니다!`;
}

const TAGS = '#FCPASSIONE #파시오네 #축구 #강남 #K7';

// 등번호 순 (번호 없는 용병은 뒤)
function byNumber(refs, members, guests) {
  const num = (ref) => {
    const p = playerInfo(ref, members, guests);
    return p && p.number !== '' && p.number != null ? +p.number : 999;
  };
  return [...(refs || [])].sort((a, b) => num(a) - num(b));
}

// 인스타 캡션 (매치 게시물) — 사람 이름만 (등번호·A/B·별명 표시 없음)
export function matchCaption(m, members) {
  const r = m.record || {};
  const guests = r.guests || [];
  const name = (ref) => playerLabel(ref, members, guests, { clean: true });
  const comp = competitionLabel(m);
  const opp = m.type === '자체전' ? '' : m.opponent || '상대팀';
  const lines = [];

  if (m.result) {
    const { us, them } = m.result;
    lines.push('⚽ FULL TIME', comp, opp ? `FC PASSIONE ${us} - ${them} ${opp}` : `자체전 ${us} - ${them}`);
  } else {
    lines.push('⚽ MATCH DAY', comp, opp ? `FC PASSIONE vs ${opp}` : '자체전');
  }
  lines.push('', `🗓 ${formatDate(m.date)}${m.time ? ` ${m.time}` : ''}${m.place ? `  📍 ${m.place}` : ''}`);

  if (r.goals?.length) {
    lines.push('', '⚽ 득점', ...scorerLines(r, members, 99, { clean: true }));
  }
  if (r.starters?.length) {
    lines.push('', `👥 선발${r.formation ? ` (${r.formation})` : ''}`, byNumber(r.starters, members, guests).map(name).join(', '));
    const extra = [r.captain ? `주장 ${name(r.captain)}` : '', r.coach ? `감독 ${r.coach}` : ''].filter(Boolean).join(' · ');
    if (extra) lines.push(extra);
  }
  if (r.subs?.length) lines.push('', `🔄 교체`, byNumber(r.subs, members, guests).map(name).join(', '));
  if (r.mom) lines.push('', `🏅 MOM ${name(r.mom)}`);
  lines.push('', TAGS);
  return lines.join('\n');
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

export function duesMsg(year, dues, unpaidNames) {
  const deadline = dues.deadline
    ? (() => { const [, mo, da] = dues.deadline.split('-').map(Number); return `${mo}월 ${da}일까지`; })()
    : '';
  return [
    `💰 [${year}년 ${me.team?.name || ''} 회비 안내]`,
    dues.amount ? `금액: ${won(dues.amount)} (연 1회)` : '',
    deadline ? `기한: ${deadline}` : '',
    dues.account ? `계좌: ${dues.account}` : '',
    ``,
    unpaidNames.length
      ? `미납: ${unpaidNames.join(', ')}님\n확인 후 입금 부탁드립니다 🙏`
      : `전원 납부 완료! 감사합니다 👏`,
  ].filter((l, i) => l !== '' || i === 4).join('\n');
}
