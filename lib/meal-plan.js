// 식사 합계·끼니별 권장 칼로리 계산 모음.
// 화면과 상관없는 순수 계산만 둔다. (식사 탭, 오늘 기록 탭, 나중에 AI 코치·식단 추천이 같이 쓴다)
// 입력 meals 는 lib/storage 의 식사 기록 모양:
//   { id, date, mealType: '아침'|'점심'|'저녁'|'간식', foodName, amountText, kcal, proteinG, carbsG, fatG, memo }
// 계산할 값이 없으면 null. 판정은 하지 않는다.

import { MEAL_SPLIT } from './nutrition-targets';

export const MEAL_TYPES = MEAL_SPLIT.map((m) => m.label); // ['아침', '점심', '저녁', '간식']

function isNum(n) {
  return n !== null && n !== undefined && Number.isFinite(n);
}
const round1 = (n) => Math.round(n * 10) / 10;
const roundTo10 = (n) => Math.round(n / 10) * 10;

// 숫자 목록의 합 (값이 하나도 없으면 null)
function sumOrNull(values) {
  const nums = values.filter(isNum);
  return nums.length ? round1(nums.reduce((a, b) => a + b, 0)) : null;
}

// 음식들의 합계 → { count, kcal, proteinG, carbsG, fatG } (입력된 값만 더함, 하나도 없으면 null)
export function mealTotals(meals) {
  const list = meals ?? [];
  return {
    count: list.length,
    kcal: sumOrNull(list.map((m) => m.kcal)),
    proteinG: sumOrNull(list.map((m) => m.proteinG)),
    carbsG: sumOrNull(list.map((m) => m.carbsG)),
    fatG: sumOrNull(list.map((m) => m.fatG)),
  };
}

// 끼니별로 나누기 → { 아침: [...], 점심: [...], 저녁: [...], 간식: [...] }
export function groupByMealType(meals) {
  const groups = Object.fromEntries(MEAL_TYPES.map((t) => [t, []]));
  for (const m of meals ?? []) {
    (groups[m.mealType] ?? (groups[m.mealType] = [])).push(m);
  }
  return groups;
}

/*
  끼니별 권장 칼로리 ("먹은 만큼 다음 끼니 자동 조정")
  - 기본 배분: MEAL_SPLIT (아침 25 / 점심 35 / 저녁 30 / 간식 10 %)
  - 음식이 하나라도 있는 끼니 = 먹은 끼니 → 실제 먹은 칼로리로 확정
  - 남은 칼로리(목표 − 먹은 합계)를 아직 안 먹은 끼니들에 원래 비율대로 다시 나눔 (10 단위)
  - 남은 칼로리가 0 이하면 안 먹은 끼니 권장은 null ("—")
  targetKcal 이 없으면(null) 권장·기본 배분은 모두 null

  결과: {
    targetKcal, eatenKcal, remainingKcal,
    meals: [{ key, label, ratio, baseKcal, eaten, eatenKcal, recommendedKcal }]
  }
*/
export function planMealTargets(targetKcal, meals) {
  const groups = groupByMealType(meals);
  const hasTarget = isNum(targetKcal);

  const rows = MEAL_SPLIT.map((m) => {
    const foods = groups[m.label] ?? [];
    const eaten = foods.length > 0;
    return {
      key: m.key,
      label: m.label,
      ratio: m.ratio,
      baseKcal: hasTarget ? roundTo10(targetKcal * m.ratio) : null,
      eaten,
      eatenKcal: eaten ? mealTotals(foods).kcal ?? 0 : null,
    };
  });

  const eatenKcal = round1(rows.reduce((sum, r) => sum + (r.eatenKcal ?? 0), 0));
  const remainingKcal = hasTarget ? round1(targetKcal - eatenKcal) : null;
  const remainingRatio = rows.filter((r) => !r.eaten).reduce((sum, r) => sum + r.ratio, 0);

  return {
    targetKcal: hasTarget ? targetKcal : null,
    eatenKcal,
    remainingKcal,
    meals: rows.map((r) => {
      let recommendedKcal;
      if (r.eaten) recommendedKcal = r.eatenKcal; // 먹은 끼니는 실제로 확정
      else if (!hasTarget || remainingKcal <= 0 || remainingRatio <= 0) recommendedKcal = null;
      else recommendedKcal = roundTo10((remainingKcal * r.ratio) / remainingRatio);
      return { ...r, recommendedKcal };
    }),
  };
}
