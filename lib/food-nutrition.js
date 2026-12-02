// 음식 검색 결과 → 먹은 양에 맞는 영양값 계산, 검색 결과 정렬·표시 문장.
// 화면과 상관없는 순수 계산만 둔다. (식사 입력, 나중에 AI 코치·식단 추천이 같이 쓴다)
//
// 검색 결과 한 개의 모양 (어느 출처든 이 모양으로 맞춘다 → lib/storage 의 searchFoods):
// {
//   source: 'mfds',            // 출처 (mfds = 식약처 식품영양성분 DB, 나중에 다른 API 추가 가능)
//   id: '12345',               // 출처 안에서의 id (meal_logs.food_id 로 저장)
//   name: '김치찌개', brand: null | '업체명', category: '찌개류',
//   basisUnit: 'g' | 'ml',     // 영양값 기준 단위 (100g 또는 100ml 당)
//   per100: { kcal, proteinG, carbsG, fatG },   // 탄수·지방은 null 일 수 있음
//   serving: { amount: 400, unit: 'g' } | null, // 1인분 (없으면 null)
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

// 1인분 양 (g 또는 ml). 1인분 정보가 없거나 무게 단위가 아니면 null
export function servingAmount(food) {
  const s = food?.serving;
  if (!s || !isNum(s.amount) || s.amount <= 0) return null;
  const unit = String(s.unit ?? '').trim().toLowerCase();
  return unit === 'g' || unit === 'ml' ? s.amount : null;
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

// 양 텍스트: "1인분 (400g)" / "0.5인분 (200g)" / "250g"
export function amountLabel(food, amount, multiplier) {
  const unit = unitOf(food);
  const amountText = `${formatNumber(amount, 1)}${unit}`;
  return isNum(multiplier) ? `${formatNumber(multiplier, 1)}인분 (${amountText})` : amountText;
}

// 결과 한 줄 설명: "1인분 400g · 244kcal" / "100g당 61kcal"
export function describeServing(food) {
  const unit = unitOf(food);
  const serving = servingAmount(food);
  if (serving !== null) {
    const { kcal } = nutritionForAmount(food, serving);
    return `1인분 ${formatNumber(serving, 1)}${unit}${kcal !== null ? ` · ${formatNumber(kcal, 0)}kcal` : ''}`;
  }
  const kcal = food?.per100?.kcal;
  return isNum(kcal) ? `100${unit}당 ${formatNumber(kcal, 0)}kcal` : `100${unit} 기준`;
}

// 고른 음식의 처음 양: 1인분이 있으면 1인분, 없으면 100
export function defaultPortion(food) {
  const serving = servingAmount(food);
  return serving !== null ? { amount: serving, multiplier: 1 } : { amount: DEFAULT_AMOUNT, multiplier: null };
}

// 검색 결과 정렬: 일반 음식(brand 없음) 먼저 → 이름이 검색어로 시작하는 것 → 이름 짧은 순 → 가나다
export function sortFoodResults(foods, query) {
  const q = (query ?? '').trim().toLowerCase();
  const rank = (f) => [
    f.brand ? 1 : 0,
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
