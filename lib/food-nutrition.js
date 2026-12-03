// 음식 검색 결과 → 먹은 양에 맞는 영양값 계산, 검색 결과 정렬·표시 문장.
// 화면과 상관없는 순수 계산만 둔다. (식사 입력, 나중에 AI 코치·식단 추천이 같이 쓴다)
//
// 검색 결과 한 개의 모양 (어느 출처든 이 모양으로 맞춘다 → lib/storage 의 searchFoods):
// {
//   source: 'mfds',            // 출처 (mfds = 식약처 식품영양성분 DB, 나중에 다른 API 추가 가능)
//   kind: 'general' | 'franchise' | 'processed',  // 일반 음식 / 프랜차이즈 / 가공식품 (검색 순서도 이 순서)
//   id: '12345',               // 출처 안에서의 id (meal_logs.food_id 로 저장)
//   name: '김치찌개', brand: null | '업체명', category: '찌개류',   // 가공식품의 brand = 제조사
//   basisUnit: 'g' | 'ml',     // 영양값 기준 단위 (100g 또는 100ml 당)
//   per100: { kcal, proteinG, carbsG, fatG },   // 탄수·지방은 null 일 수 있음
//   serving: { amount: 400, unit: 'g' } | null, // 1인분, 가공식품은 1개(포장) 무게 (없으면 null)
// }

import { formatNumber } from './number-input';

export const SERVING_MULTIPLIERS = [0.5, 1, 1.5, 2];
export const DEFAULT_AMOUNT = 100; // 1인분 정보가 없을 때 기본 양

function isNum(n) {
  return n !== null && n !== undefined && Number.isFinite(n);
}
const round1 = (n) => Math.round(n * 10) / 10;

// 단위 표시 (ml 기준 음식은 ml, 나머지는 g)
export function unitOf(food) {
  return food?.basisUnit === 'ml' ? 'ml' : 'g';
}

// 음식 종류 (예전 모양이라 kind 가 없으면 brand 로 판단)
export function kindOf(food) {
  if (food?.kind) return food.kind;
  return food?.brand ? 'franchise' : 'general';
}
const isProcessed = (food) => kindOf(food) === 'processed';

// 기준 양 이름: 가공식품은 "1개(포장)", 나머지는 "1인분"
export function servingName(food) {
  return isProcessed(food) ? '1개(포장)' : '1인분';
}

// 배수 이름: 가공식품은 "0.5개", 나머지는 "0.5인분"
export function multiplierLabel(food, multiplier) {
  return `${formatNumber(multiplier, 1)}${isProcessed(food) ? '개' : '인분'}`;
}

// 1인분(가공식품은 1개 포장) 양 (g 또는 ml). 정보가 없거나 무게 단위가 아니면 null
// 가공식품은 포장 무게 단위가 영양값 기준 단위(g/ml)와 같을 때만 쓴다
export function servingAmount(food) {
  const s = food?.serving;
  if (!s || !isNum(s.amount) || s.amount <= 0) return null;
  const unit = String(s.unit ?? '').trim().toLowerCase();
  if (unit !== 'g' && unit !== 'ml') return null;
  if (isProcessed(food) && unit !== unitOf(food)) return null;
  return s.amount;
}

// 먹은 양(g·ml)에 맞는 영양값 = 100 당 값 × 양 ÷ 100
// 칼로리는 정수, 나머지는 소수 첫째 자리. 100 당 값이 없으면 null.
export function nutritionForAmount(food, amount) {
  const per = food?.per100 ?? {};
  const scale = (v, digits) => {
    if (!isNum(v) || !isNum(amount)) return null;
    const n = (v * amount) / 100;
    return digits === 0 ? Math.round(n) : round1(n);
  };
  return {
    kcal: scale(per.kcal, 0),
    proteinG: scale(per.proteinG, 1),
    carbsG: scale(per.carbsG, 1),
    fatG: scale(per.fatG, 1),
  };
}

// 양 텍스트: "1인분 (400g)" / "0.5인분 (200g)" / 가공식품 "1개 (120g)" / "250g"
export function amountLabel(food, amount, multiplier) {
  const unit = unitOf(food);
  const amountText = `${formatNumber(amount, 1)}${unit}`;
  return isNum(multiplier) ? `${multiplierLabel(food, multiplier)} (${amountText})` : amountText;
}

// 결과 한 줄 설명: "1인분 400g · 244kcal" / "1개(포장) 120g · 500kcal" / "100g당 61kcal"
export function describeServing(food) {
  const unit = unitOf(food);
  const serving = servingAmount(food);
  if (serving !== null) {
    const { kcal } = nutritionForAmount(food, serving);
    return `${servingName(food)} ${formatNumber(serving, 1)}${unit}${kcal !== null ? ` · ${formatNumber(kcal, 0)}kcal` : ''}`;
  }
  const kcal = food?.per100?.kcal;
  return isNum(kcal) ? `100${unit}당 ${formatNumber(kcal, 0)}kcal` : `100${unit} 기준`;
}

// 고른 음식의 처음 양: 1인분이 있으면 1인분, 없으면 100
export function defaultPortion(food) {
  const serving = servingAmount(food);
  return serving !== null ? { amount: serving, multiplier: 1 } : { amount: DEFAULT_AMOUNT, multiplier: null };
}

// ───────────── 화면 표시용 이름 정리 (DB 값은 그대로 두고 보여줄 때만) ─────────────

const CORP_WORDS = /\(주\)|㈜|\(유\)|주식회사/g;
const tidy = (s) =>
  s
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\(\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// 제조사 표시: (주) ㈜ 주식회사 (유) 빼기, 띄어 쓴 "OO공장" 으로 끝나면 그 부분도 빼기
//   "(주)농심" → "농심", "서울우유협동조합 양주신공장" → "서울우유협동조합"
export function displayBrand(brand) {
  if (!brand) return brand ?? null;
  const short = tidy(brand.replace(CORP_WORDS, '')).replace(/\s+\S*공장$/, '').trim();
  return short || brand;
}

// 저장된 음식 이름 표시: 끝의 "(제조사)" 부분만 정리
//   "신라면 ((주)농심)" → "신라면 (농심)", "수수쌈장 (주식회사 푸드젝트)" → "수수쌈장 (푸드젝트)"
export function displayFoodName(text) {
  if (!text) return text ?? '';
  const m = text.match(/^(.*?) \((.*)\)$/);
  if (!m) return text;
  const brand = displayBrand(m[2]);
  return brand ? `${m[1]} (${brand})` : m[1];
}

// 여러 제조사 → 공통 앞부분 (띄어쓰기는 무시하고 비교, 2글자 미만이면 첫 번째 제조사)
//   ["서울우유협동조합안산공장", "서울우유협동조합 거창공장"] → "서울우유협동조합"
function commonBrand(brands) {
  const shown = brands.filter(Boolean).map(displayBrand);
  if (shown.length === 0) return null;
  const first = shown[0];
  const bare = shown.map((b) => b.replace(/\s+/g, ''));
  let len = 0;
  while (len < bare[0].length && bare.every((b) => b[len] === bare[0][len])) len += 1;
  if (len === bare[0].length && bare.every((b) => b.length === len)) return first; // 모두 같은 이름
  if (len < 2) return first;
  // first 에서 띄어쓰기를 빼고 len 글자까지 자르기 (띄어쓰기 모양은 first 를 따름)
  let out = '';
  let count = 0;
  for (const ch of first) {
    if (count === len) break;
    out += ch;
    if (!/\s/.test(ch)) count += 1;
  }
  return out.trim() || first;
}

// 검색 결과에서 같은 제품은 하나만 (공장만 다른 가공식품 등)
//   종류 + 식품명 + 기준 단위 + 100g(ml)당 칼로리 + 1개(1인분) 중량이 모두 같으면 같은 제품으로 본다.
//   정렬된 목록에서 처음 나온 것을 남기고, 제조사는 공통 앞부분으로 보여준다.
export function dedupeFoodResults(foods) {
  const groups = new Map();
  for (const f of foods) {
    const key = [
      kindOf(f),
      (f.name ?? '').replace(/\s+/g, ' ').trim().toLowerCase(),
      unitOf(f),
      f.per100?.kcal ?? '',
      servingAmount(f) ?? '',
    ].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  return [...groups.values()].map((list) =>
    list.length === 1 ? list[0] : { ...list[0], brand: commonBrand(list.map((f) => f.brand)) },
  );
}

// 검색 결과 정렬: 일반 음식 → 프랜차이즈 → 가공식품,
//   같은 종류 안에서는 이름이 검색어로 시작하는 것 → 이름 짧은 순 → 가나다
const KIND_ORDER = { general: 0, franchise: 1, processed: 2 };
export function sortFoodResults(foods, query) {
  const q = (query ?? '').trim().toLowerCase();
  const rank = (f) => [
    KIND_ORDER[kindOf(f)] ?? 1,
    (f.name ?? '').toLowerCase().startsWith(q) ? 0 : 1,
    (f.name ?? '').length,
  ];
  return [...foods].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i += 1) {
      if (ra[i] !== rb[i]) return ra[i] - rb[i];
    }
    return (a.name ?? '').localeCompare(b.name ?? '', 'ko');
  });
}
