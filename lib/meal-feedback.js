// 식후 피드백 ("방금 기록한 끼니" 카드) 계산.
// 화면과 상관없는 순수 계산만 둔다. AI 안 씀. 판정·경고 문구 없이 숫자와 사실만.
// 끼니 합계·재배분은 lib/meal-plan.js, 목표는 lib/nutrition-targets.js 결과를 그대로 쓴다.

import { groupByMealType, mealTotals, planMealTargets } from './meal-plan';
import { formatNumber } from './number-input';

function isNum(n) {
  return n !== null && n !== undefined && Number.isFinite(n);
}

// "620kcal · 단백질 32g · 탄수화물 70g · 지방 18g" (입력된 값만)
function nutrientText(totals) {
  const parts = [];
  if (isNum(totals.kcal)) parts.push(`${formatNumber(totals.kcal, 0)}kcal`);
  if (isNum(totals.proteinG)) parts.push(`단백질 ${formatNumber(totals.proteinG, 0)}g`);
  if (isNum(totals.carbsG)) parts.push(`탄수화물 ${formatNumber(totals.carbsG, 0)}g`);
  if (isNum(totals.fatG)) parts.push(`지방 ${formatNumber(totals.fatG, 0)}g`);
  return parts.join(' · ');
}

// 남은 양 한 조각. 목표를 넘었으면 "목표 대비 +120kcal" 처럼 숫자로만.
function remainingText(label, eaten, goal, unit, prefix) {
  if (!isNum(goal)) return null;
  const rest = Math.round(goal - (eaten ?? 0));
  if (rest >= 0) return `${prefix}남은 ${label} ${formatNumber(rest, 0)}${unit}`;
  return `${label} 목표 대비 +${formatNumber(-rest, 0)}${unit}`;
}

/*
  식후 피드백
  입력: mealType ('점심' 등), meals: 그날 식사 기록 전체, targets: targetsForProfile() 결과 (없으면 null)
  결과:
  {
    mealType,
    mealLine:      '점심 620kcal · 단백질 32g · 탄수화물 70g · 지방 18g',
    todayLines:    ['칼로리 1,040 / 2,300kcal', '단백질 42 / 135g'],
    remainingLine: '오늘 남은 칼로리 1,260kcal · 남은 단백질 93g' | null,
                   (넘었으면 '칼로리 목표 대비 +120kcal')
    nextMealsLine: '저녁 권장 약 820kcal · 간식 약 270kcal' | null,
  }
*/
export function buildMealFeedback({ mealType, meals, targets }) {
  const list = meals ?? [];
  const mealFoods = groupByMealType(list)[mealType] ?? [];
  const mealSum = mealTotals(mealFoods);
  const day = mealTotals(list);
  const kcalGoal = targets?.targetKcal ?? null;
  const proteinGoal = targets?.protein?.targetG ?? null;

  const mealNutrients = nutrientText(mealSum);
  const mealLine = mealNutrients ? `${mealType} ${mealNutrients}` : `${mealType} (영양 정보 없음)`;

  const fmt = (n) => (isNum(n) ? formatNumber(n, 0) : '—');
  const todayLines = [
    `칼로리 ${fmt(day.kcal)}${isNum(kcalGoal) ? ` / ${fmt(kcalGoal)}` : ''}kcal`,
    `단백질 ${fmt(day.proteinG)}${isNum(proteinGoal) ? ` / ${fmt(proteinGoal)}` : ''}g`,
  ];

  const remaining = [
    remainingText('칼로리', day.kcal, kcalGoal, 'kcal', '오늘 '),
    remainingText('단백질', day.proteinG, proteinGoal, 'g', ''),
  ].filter(Boolean);

  // 아직 안 먹은 끼니의 권장 칼로리 (기존 재배분 함수 그대로)
  const plan = planMealTargets(kcalGoal, list);
  const next = plan.meals
    .filter((m) => !m.eaten && isNum(m.recommendedKcal))
    .map((m, i) => `${m.label} ${i === 0 ? '권장 ' : ''}약 ${formatNumber(m.recommendedKcal, 0)}kcal`);

  return {
    mealType,
    mealLine,
    todayLines,
    remainingLine: remaining.length ? remaining.join(' · ') : null,
    nextMealsLine: next.length ? next.join(' · ') : null,
  };
}
