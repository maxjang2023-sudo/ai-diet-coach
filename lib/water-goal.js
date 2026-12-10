// 하루 물 섭취 참고량 (최소량) 계산.
//   마실 양(ml) = 체중(kg) × 30 − 목표 칼로리(kcal) × 0.53   (식사에 들어 있는 물만큼 뺌)
//   최소 1200ml, 최대 2500ml, 0.1L(100ml) 단위로 반올림
// 체중은 목표 칼로리 계산에 쓴 것과 같은 값 (lib/nutrition-targets.js 의 targets.weightKg)

export const WATER_PER_KG_ML = 30;
export const WATER_PER_KCAL_ML = 0.53;
export const WATER_MIN_ML = 1200;
export const WATER_MAX_ML = 2500;

// (체중 kg, 목표 칼로리 kcal) → ml. 숫자가 없으면 null
export function waterGoalMl(weightKg, targetKcal) {
  if (!Number.isFinite(weightKg) || !Number.isFinite(targetKcal)) return null;
  const raw = weightKg * WATER_PER_KG_ML - targetKcal * WATER_PER_KCAL_ML;
  const clamped = Math.min(WATER_MAX_ML, Math.max(WATER_MIN_ML, raw));
  return Math.round(clamped / 100) * 100;
}

// computeTargets / targetsForProfile 결과 → ml (목표를 계산할 수 없으면 null)
export function waterGoalForTargets(targets) {
  if (!targets) return null;
  return waterGoalMl(targets.weightKg, targets.targetKcal);
}
