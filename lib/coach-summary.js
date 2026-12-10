// AI 코치에게 보낼 "오늘 요약" 만들기.
// 숫자 계산은 전부 여기서 하고, AI(Edge Function ai-coach)에는 계산 결과만 보낸다.
// 판정("좋다/나쁘다")은 하지 않는다. 값이 없으면 null.
// 이름·메모 같은 개인 글은 보내지 않는다.

import { addDays, startOfWeek } from './date';
import { summarizeExerciseDay, summarizeExerciseWeek } from './exercise-stats';
import { showInjectionOn } from './injection-schedule';
import { groupByMealType, mealTotals, MEAL_TYPES } from './meal-plan';
import { loadDailyRecords, loadExerciseLogs, loadMeals } from './storage';
import { averageWeightBetween, difference, round1, weightEntries } from './weight-stats';

const SIDE_EFFECT_LABELS = {
  nausea: '메스꺼움',
  constipation: '변비',
  diarrhea: '설사',
  vomiting: '구토',
  heartburn: '속쓰림',
  fatigue: '피로',
};

function isNum(n) {
  return n !== null && n !== undefined && Number.isFinite(n);
}

// a − b (둘 중 하나라도 없으면 null)
function minus(a, b) {
  return isNum(a) && isNum(b) ? round1(a - b) : null;
}

/*
  오늘 요약 만들기 (순수 계산)
  입력:
    dateKey: 'YYYY-MM-DD' (요약할 날)
    profile: useProfile() 의 profile
    targets: targetsForProfile() 결과 (없으면 null)
    records: dateKey 포함 최근 14일 매일 기록
    meals:   dateKey 의 식사 기록
    exercises: dateKey 가 속한 주(월요일)부터 dateKey 까지 운동 기록
  결과 (AI 에 그대로 보내는 모양):
  {
    date, mode,
    nutrition: { targetKcal, targetProteinG, intakeKcal, intakeProteinG, proteinSource,
                 remainingKcal, remainingProteinG, mealsLogged: { 아침: true, ... } },
    weight: { todayKg, avg7dKg, avg7dCount, prevAvg7dKg, avg7dChangeKg },
    exercise: { strengthToday, strengthDaysThisWeek, cardioMinToday, cardioMinThisWeek },
    glp1?: { sideEffectScores: { 메스꺼움: 1, ... }, sideEffectMaxScore, injectionDay }   // GLP-1 모드만
  }
*/
export function buildCoachSummary({ dateKey, profile, targets, records, meals, exercises }) {
  const todayRecord = (records ?? []).find((r) => r.date === dateKey) ?? null;

  // ── 식사 ──
  const todayMeals = (meals ?? []).filter((m) => m.date === dateKey);
  const totals = mealTotals(todayMeals);
  const groups = groupByMealType(todayMeals);
  const hasMeals = totals.count > 0;
  // 단백질: 식사 기록이 있으면 식사 합계, 없으면 매일 기록에 직접 적은 값 (오늘 목표 카드와 같은 규칙)
  const intakeProteinG = hasMeals ? totals.proteinG : todayRecord?.proteinG ?? null;
  const targetKcal = targets?.targetKcal ?? null;
  const targetProteinG = targets?.protein?.targetG ?? null;

  // ── 체중: 최근 7일 평균 vs 그 전 7일 평균 ──
  const entries = weightEntries(records ?? []);
  const recent = averageWeightBetween(entries, addDays(dateKey, -6), dateKey);
  const previous = averageWeightBetween(entries, addDays(dateKey, -13), addDays(dateKey, -7));

  // ── 운동 ──
  const weekFrom = startOfWeek(dateKey);
  const weekEntries = (exercises ?? []).filter((e) => e.date >= weekFrom && e.date <= dateKey);
  const day = summarizeExerciseDay(weekEntries.filter((e) => e.date === dateKey));
  const week = summarizeExerciseWeek(weekEntries, dateKey);

  const summary = {
    date: dateKey,
    mode: profile?.mode ?? null,
    nutrition: {
      targetKcal,
      targetProteinG,
      intakeKcal: hasMeals ? totals.kcal : null,
      intakeProteinG,
      proteinSource: hasMeals ? '식사 기록 합계' : intakeProteinG !== null ? '직접 입력' : null,
      remainingKcal: hasMeals ? minus(targetKcal, totals.kcal ?? 0) : null,
      remainingProteinG: minus(targetProteinG, intakeProteinG),
      mealsLogged: Object.fromEntries(MEAL_TYPES.map((t) => [t, (groups[t] ?? []).length > 0])),
    },
    weight: {
      todayKg: todayRecord?.weightKg ?? null,
      avg7dKg: recent.average,
      avg7dCount: recent.count,
      prevAvg7dKg: previous.average,
      avg7dChangeKg: difference(previous.average, recent.average),
    },
    exercise: {
      strengthToday: day.didStrength,
      strengthDaysThisWeek: week.strengthDays,
      cardioMinToday: day.cardioDurationMin,
      cardioMinThisWeek: summarizeExerciseDay(weekEntries).cardioDurationMin,
    },
  };

  // ── GLP-1 모드일 때만 ──
  if (profile?.mode === 'GLP-1') {
    const se = todayRecord?.sideEffects ?? {};
    const scores = {};
    for (const [key, label] of Object.entries(SIDE_EFFECT_LABELS)) {
      if (isNum(se[key])) scores[label] = se[key];
    }
    const values = Object.values(scores);
    summary.glp1 = {
      sideEffectScores: scores,
      sideEffectMaxScore: values.length ? Math.max(...values) : null,
      // 💉 표시와 같은 규칙 (내 정보의 주사 주기 기준). 주기도 기록도 없으면 null
      injectionDay:
        todayRecord || profile?.injectionBaseDate
          ? showInjectionOn(dateKey, todayRecord?.injection, profile, dateKey)
          : null,
    };
  }

  return summary;
}

// 필요한 기록을 불러와서 오늘 요약을 만든다.
export async function loadCoachSummary({ dateKey, profile, targets }) {
  const [records, meals, exercises] = await Promise.all([
    loadDailyRecords({ from: addDays(dateKey, -13), to: dateKey }),
    loadMeals({ from: dateKey, to: dateKey }),
    loadExerciseLogs({ from: startOfWeek(dateKey), to: dateKey }),
  ]);
  return buildCoachSummary({ dateKey, profile, targets, records, meals, exercises });
}
