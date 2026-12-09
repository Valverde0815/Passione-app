// 경기 장소 → 좌표 (카카오 장소 검색, send-push 함수의 place_search). 임원 화면에서만 씀
// m.geo = { q: 찾을 때 쓴 장소 글자, name, addr, lat, lng }  /  못 찾으면 { q, none: true }
import { sendPush } from './push.js';
import { me } from './me.js';
import { store } from './store.js';
import { coordsOf } from './weather.js';

export async function searchPlace(query) {
  const near = coordsOf(me.team.region);
  const r = await sendPush({ action: 'place_search', team_id: me.team.id, query, near });
  if (r.error) throw new Error(r.error);
  return r.places || [];
}

export const setGeo = (matchId, geo) => store.update((st) => {
  const m = st.matches.find((x) => x.id === matchId);
  if (m) m.geo = geo;
});

const FIELD = /풋살|축구|구장|운동장|경기장|스타디움|체육공원|체육관|파크|피치|그라운드|유수지/;
const tried = new Set(); // 이번 접속에서 이미 찾아본 경기 (실패해도 계속 부르지 않게)

// 다가오는 경기 중 장소 좌표가 없거나 장소 글자가 바뀐 경기 → 첫 번째 검색 결과로 자동 지정
export async function autoLocate(matches) {
  let changed = false;
  for (const m of matches) {
    const q = (m.place || '').trim();
    if (!q || m.status === 'cancelled' || m.geo?.q === q || tried.has(m.id + q)) continue;
    tried.add(m.id + q);
    try {
      const places = await searchPlace(q);
      // 검색 결과 중 경기장 같은 곳을 먼저 (예: '동대문 토모' → 토모짐보다 토모풋살파크)
      const p = places.find((x) => FIELD.test(x.name)) || places[0];
      setGeo(m.id, p ? { q, ...p } : { q, none: true });
      changed = true;
    } catch (e) {
      console.warn('장소 검색 실패', e.message);
      return changed; // 키 미설정 등: 나머지도 실패할 테니 멈춤
    }
  }
  return changed;
}
