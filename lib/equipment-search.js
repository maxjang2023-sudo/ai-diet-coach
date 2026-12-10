// 기구 검색 글자 (기구 화면 lib/gym-equipment.js, 종목 검색 lib/exercise-dictionary.js 가 같이 쓴다)
import equipmentData from '../data/gym-equipment.json';

const squash = (s) => (s ?? '').replace(/[\s·&/.-]+/g, '').toLowerCase();

// 브랜드를 다르게 부르는 이름
const BRAND_WORDS = {
  해머스트렝스: '해머 헤머 해머스트랭스 hammer strength',
  파나타: '파나타 panatta',
  아스날: '아스널 arsenal',
  뉴텍: '뉴택 newtech',
  렉스코: 'lexco',
  디랙스: '디렉스 드랙스 drax',
};

// 기구 하나 → 검색할 낱말 묶음 (낱말 사이가 붙어서 엉뚱하게 맞지 않게 줄바꿈으로 나눔)
export function equipmentSearchText(e) {
  const brands = Object.entries(e.brands ?? {}).flatMap(([b, product]) => [b, ...(BRAND_WORDS[b] ?? '').split(' '), product]);
  return [e.name, ...(e.examples ?? []), ...brands].map(squash).join('\n');
}

// 검색어를 붙여 쓴 것이 들어 있거나, 띄어 쓴 낱말이 모두 들어 있으면 맞음
export function matchesWords(text, query) {
  const whole = squash(query);
  if (!whole) return false;
  if (text.includes(whole)) return true;
  const words = query.trim().split(/\s+/).map(squash).filter(Boolean);
  return words.length > 1 && words.every((w) => text.includes(w));
}

// 브랜드로 찾은 운동 이름: "해머 하이로우" → 하이 로우 머신
const ITEMS = equipmentData.equipment.filter((e) => e.brands).map((e) => ({ names: e.examples ?? [], text: equipmentSearchText(e) }));
export const exercisesByBrandWords = (query) => ITEMS.filter((i) => matchesWords(i.text, query)).flatMap((i) => i.names);
