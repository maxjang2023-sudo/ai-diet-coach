// 목표 칼로리·단백질 계산 모음.
// 화면과 상관없는 순수 계산만 둔다. (오늘 기록 탭, 처음 설정, 내 정보, 나중에 AI 코치가 같이 쓴다)
// 숫자만 계산하고 판정은 하지 않는다.

export const ACTIVITY_FACTORS = {
  낮음: 1.2,
  보통: 1.375,
  높음: 1.55,
  '매우 높음': 1.725,
};

// 기본·GLP-1 은 유지 칼로리에서 이만큼 뺀다. 유지기는 빼지 않는다.
export const DEFICIT_KCAL = { 기본: 500, 'GLP-1': 500, 유지기: 0 };

// 목표 칼로리 최소 하한
export const KCAL_FLOOR = { 남: 1500, 여: 1200 };

// 단백질: 목표 체중 1kg 당 g
export const PROTEIN_PER_KG = { min: 1.2, max: 1.6, target: 1.5 };

// 끼니별 칼로리 배분
export const MEAL_SPLIT = [
  { key: 'breakfast', label: '아침', ratio: 0.25 },
  { key: 'lunch', label: '점심', ratio: 0.35 },
  { key: 'dinner', label: '저녁', ratio: 0.3 },
  { key: 'snack', label: '간식', ratio: 0.1 },
];

function isNum(n) {
  return n !== null && n !== undefined && Number.isFinite(n);
}
const roundTo = (n, step) => Math.round(n / step) * step;

// 출생연도로 계산하는 나이 (올해 − 출생연도). 생일 전이면 실제 만 나이보다 1 많을 수 있다.
export function ageFromBirthYear(birthYear, currentYear) {
  return currentYear - birthYear;
}

// 생일이 아직 안 지났다고 보고 계산한 가장 적은 만 나이 (성인 확인에 사용)
export function minimumAgeFromBirthYear(birthYear, currentYear) {
  return currentYear - birthYear - 1;
}

// 계산에 쓸 체중: 가장 최근 매일 기록 체중, 없으면 시작 체중 → { weightKg, source: 'log' | 'start', date }
export function pickCurrentWeight(latestLog, startWeightKg) {
  if (latestLog && isNum(latestLog.weightKg)) {
    return { weightKg: latestLog.weightKg, source: 'log', date: latestLog.date };
  }
  if (isNum(startWeightKg)) return { weightKg: startWeightKg, source: 'start', date: null };
  return null;
}

// 기초대사량 (Mifflin-St Jeor). 남 +5, 여 −161
export function basalMetabolicRate({ sex, weightKg, heightCm, age }) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === '남' ? base + 5 : base - 161;
}

/*
  목표 계산. 값이 모자라면 null.
  input: { sex, birthYear, heightCm, weightKg, goalWeightKg, activityLevel, mode }
  currentYear: 올해 (예: 2026)
  결과:
  {
    age, weightKg,
    bmrKcal,            // 기초대사량 (정수)
    activityFactor,
    maintenanceKcal,    // 유지 칼로리 (정수)
    deficitKcal,        // 뺀 칼로리 (500 또는 0)
    kcalFloor, floorApplied,  // 하한, 하한이 적용됐는지
    targetKcal,         // 목표 칼로리 (10 단위)
    protein: { minG, maxG, targetG },   // 5g 단위
    meals: [{ key, label, ratio, kcal }],  // 끼니별 칼로리 (10 단위)
  }
*/
export function computeTargets(input, currentYear) {
  const { sex, birthYear, heightCm, weightKg, goalWeightKg, activityLevel, mode } = input ?? {};
  const activityFactor = ACTIVITY_FACTORS[activityLevel];
  const deficitKcal = DEFICIT_KCAL[mode];
  if (
    !KCAL_FLOOR[sex] ||
    !activityFactor ||
    deficitKcal === undefined ||
    ![birthYear, heightCm, weightKg, goalWeightKg, currentYear].every(isNum)
  ) {
    return null;
  }

  const age = ageFromBirthYear(birthYear, currentYear);
  const bmr = basalMetabolicRate({ sex, weightKg, heightCm, age });
  const maintenance = bmr * activityFactor;
  const kcalFloor = KCAL_FLOOR[sex];
  const beforeFloor = maintenance - deficitKcal;
  const targetKcal = roundTo(Math.max(beforeFloor, kcalFloor), 10);

  return {
    age,
    weightKg,
    bmrKcal: Math.round(bmr),
    activityFactor,
    maintenanceKcal: Math.round(maintenance),
    deficitKcal,
    kcalFloor,
    floorApplied: beforeFloor < kcalFloor,
    targetKcal,
    protein: {
      minG: roundTo(goalWeightKg * PROTEIN_PER_KG.min, 5),
      maxG: roundTo(goalWeightKg * PROTEIN_PER_KG.max, 5),
      targetG: roundTo(goalWeightKg * PROTEIN_PER_KG.target, 5),
    },
    meals: MEAL_SPLIT.map((m) => ({ ...m, kcal: roundTo(targetKcal * m.ratio, 10) })),
  };
}

// 하루 탄단지 목표 (20일차, 식단 추천에 씀):
//   단백질은 목표 g 그대로, 남은 칼로리(목표 − 단백질 g × 4)를 탄수 65 : 지방 35 로 나눈다 (탄수 4, 지방 9 kcal/g)
export const CARB_FAT_SPLIT = { carbs: 0.65, fat: 0.35 };
export function dailyMacroGoal(targetKcal, proteinG) {
  if (!isNum(targetKcal) || !isNum(proteinG) || targetKcal <= 0) return null;
  const rest = Math.max(0, targetKcal - proteinG * 4);
  return {
    kcal: targetKcal,
    proteinG,
    carbsG: Math.round((rest * CARB_FAT_SPLIT.carbs) / 4),
    fatG: Math.round((rest * CARB_FAT_SPLIT.fat) / 9),
  };
}

// 프로필 + 최근 체중 기록 → computeTargets 결과 (+ 어떤 체중을 썼는지)
export function targetsForProfile(profile, latestLog, currentYear) {
  if (!profile) return null;
  const current = pickCurrentWeight(latestLog, profile.startWeightKg);
  if (!current) return null;
  const targets = computeTargets(
    {
      sex: profile.sex,
      birthYear: profile.birthYear,
      heightCm: profile.heightCm,
      weightKg: current.weightKg,
      goalWeightKg: profile.goalWeightKg,
      activityLevel: profile.activityLevel,
      mode: profile.mode,
    },
    currentYear
  );
  return targets ? { ...targets, weightSource: current.source, weightDate: current.date } : null;
}
