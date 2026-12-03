// 사진 기록 확인 화면의 계산 모음 (화면과 상관없는 순수 계산).
// AI 는 음식 이름 + 대략의 양만 준다. 영양값은 사용자가 고른 foods 음식 + 양으로
// 기존 lib/food-nutrition.js 함수(nutritionForAmount, amountLabel)로 계산한다.
// 판정·경고 문구 없음.

import { amountLabel, nutritionForAmount, unitOf } from './food-nutrition';
import { formatNumber, toNumber } from './number-input';

export const CANDIDATE_COUNT = 5;
export const PHOTO_MEMO = '사진 기록';

/*
  확인 화면의 한 줄 (item):
  {
    key,                 // 화면용 고유 번호
    ai: { name, amount_g, amount_text, confidence } | null,   // AI 추정 (직접 추가한 줄은 null)
    search: 'loading' | 'done' | 'error',                    // 후보 검색 상태
    candidates: [food],  // foods 검색 결과 (최대 5개)
    food: food | null,   // 고른 음식 (lib/food-nutrition 맨 위의 검색 결과 모양)
    multiplier: number | null, amountInput: '300',           // 양 (ServingPicker 와 같은 방식)
  }
*/

let nextKey = 1;

// AI 결과 한 개 → 확인 화면 한 줄 (후보 검색 전)
export function itemFromAi(ai) {
  return {
    key: nextKey++,
    ai,
    search: 'loading',
    candidates: [],
    food: null,
    multiplier: null,
    amountInput: String(ai.amount_g),
  };
}

// "음식 추가"로 직접 넣는 빈 줄
export function emptyItem() {
  return { key: nextKey++, ai: null, search: 'done', candidates: [], food: null, multiplier: null, amountInput: '' };
}

// "AI 추정: 김치찌개 · 약 300g (한 그릇) · 정확도 보통"
// 단위는 고른 음식 기준 (ml 기준 음식이면 "약 200ml"). 아직 안 골랐으면 g.
export function aiEstimateText(ai, food = null) {
  if (!ai) return null;
  const amount = `약 ${formatNumber(ai.amount_g, 0)}${food ? unitOf(food) : 'g'}`;
  const text = ai.amount_text ? ` (${ai.amount_text})` : '';
  return `AI 추정: ${ai.name} · ${amount}${text} · 정확도 ${ai.confidence}`;
}

// 입력한 양 (숫자, 0 보다 클 때만)
export function itemAmount(item) {
  const n = toNumber(item.amountInput);
  return n !== null && n > 0 ? n : null;
}

// 고른 음식 + 양 → { kcal, proteinG, carbsG, fatG } (음식이나 양이 없으면 null)
export function itemNutrition(item) {
  const amount = itemAmount(item);
  if (!item.food || amount === null) return null;
  return nutritionForAmount(item.food, amount);
}

// 화면 확인용 합계 (계산된 줄만)
export function photoTotals(items) {
  const sum = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, count: 0 };
  for (const item of items) {
    const n = itemNutrition(item);
    if (!n) continue;
    sum.count += 1;
    for (const k of ['kcal', 'proteinG', 'carbsG', 'fatG']) sum[k] += n[k] ?? 0;
  }
  return sum;
}

// 저장할 수 있는 줄: 음식을 골랐고 양이 0보다 큼
export function isItemReady(item) {
  return Boolean(item.food) && itemAmount(item) !== null;
}

// 저장 버튼을 켤지: 저장할 수 있는 줄이 1개 이상
export function canSavePhotoItems(items) {
  return items.some(isItemReady);
}

// 음식을 안 고른 빈 줄이 있는지 (저장할 때 빠진다는 안내용)
export function hasUnchosenItems(items) {
  return items.some((i) => !i.food);
}

// 실제로 저장할 줄: 음식을 안 고른 빈 줄은 뺀다
export function itemsToSave(items) {
  return items.filter((i) => i.food);
}

// 저장 전 확인: 문제가 있으면 안내 문구, 없으면 null
// (음식을 안 고른 빈 줄은 문제로 보지 않고 저장할 때 뺀다. 음식을 골랐는데 양이 없으면 알려 준다)
export function validatePhotoItems(items) {
  const chosen = itemsToSave(items);
  if (!chosen.length) return '저장할 음식이 없어요. 음식을 골라 주세요.';
  if (chosen.some((i) => itemAmount(i) === null)) return '양을 입력하지 않은 줄이 있어요. 양을 넣거나 "빼기"를 눌러 주세요.';
  return null;
}

// 확인 화면 한 줄 → meal_logs 에 저장할 음식 1개 (lib/storage 의 식사 기록 모양)
export function itemToMeal(item, { date, mealType }) {
  const amount = itemAmount(item);
  const food = item.food;
  const n = nutritionForAmount(food, amount);
  return {
    date,
    mealType,
    foodName: food.brand ? `${food.name} (${food.brand})` : food.name,
    amountText: amountLabel(food, amount, item.multiplier),
    kcal: n.kcal,
    proteinG: n.proteinG,
    carbsG: n.carbsG,
    fatG: n.fatG,
    memo: PHOTO_MEMO,
    foodId: food.id,
    amountG: amount,
  };
}
