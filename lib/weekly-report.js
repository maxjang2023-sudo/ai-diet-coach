// 주간 리포트 계산 (한 주 = 월요일 ~ 일요일).
// 화면과 상관없는 순수 계산만 둔다. AI 안 씀. 판정·경고 없이 숫자와 사실만.
// 입력 모양은 lib/storage 의 기록 모양 (매일 기록 records, 식사 meals, 운동 exercises).
// 값이 없으면 null, "기록한 날" 수는 days 로 함께 돌려준다.

import { addDays, startOfWeek } from './date';
import { CARDIO_CATEGORIES, doneExercises, STRENGTH } from './exercise-stats';
import { injectionDatesBetween } from './injection-schedule';
import { formatSigned } from './number-input';
import { averageWeightBetween, difference, round1, weightEntries } from './weight-stats';

export const WEEK_DAYS = 7;

export const SIDE_EFFECTS = [
  { key: 'nausea', label: '메스꺼움' },
  { key: 'constipation', label: '변비' },
  { key: 'diarrhea', label: '설사' },
  { key: 'vomiting', label: '구토' },
  { key: 'heartburn', label: '속쓰림' },
  { key: 'fatigue', label: '피로' },
];

function isNum(n) {
  return n !== null && n !== undefined && Number.isFinite(n);
}

const round2 = (n) => Math.round(n * 100) / 100;

// 숫자 목록 평균 → { average, days } (값이 없으면 average null)
function averageOf(values) {
  const nums = values.filter(isNum);
  return { average: nums.length ? round1(nums.reduce((a, b) => a + b, 0) / nums.length) : null, days: nums.length };
}

function sumOrNull(values) {
  const nums = values.filter(isNum);
  return nums.length ? round2(nums.reduce((a, b) => a + b, 0)) : null;
}

// 그 날짜가 속한 주 → { from: 월요일, to: 일요일 }
export function weekRange(dateKey) {
  const from = startOfWeek(dateKey);
  return { from, to: addDays(from, 6) };
}

const inWeek = (list, from, to) => (list ?? []).filter((x) => x.date >= from && x.date <= to);

/*
  한 주 요약
  {
    from, to,
    weight:   { average, days, first: { date, weight } | null, last: { date, weight } | null },
    kcal:     { average, days },          // 식사를 기록한 날만 평균
    protein:  { average, days },          // 식사 기록 합계, 그날 식사 기록이 없으면 매일 기록에 직접 적은 값
    exercise: { strengthDays, cardioMin, cardioKm, count, days },
    water:    { average, days },  sleep: { average, days },
    sideEffects: [{ key, label, average, days }],   // 항목별 0~3 평균
    injectionDates: ['2026-12-01', ...],   // 💉 표시 날짜 (lib/injection-schedule 의 showInjectionOn 규칙)
  }
*/
// profile·today: 주사 날짜를 내 정보의 주사 주기로 정하는 데 씀 (없으면 예전 체크 그대로)
export function summarizeWeek({ from, to, records, meals, exercises, profile = null, today = to }) {
  const weekRecords = inWeek(records, from, to);
  const weekMeals = inWeek(meals, from, to);
  const weekExercises = doneExercises(inWeek(exercises, from, to)); // 완료한 운동만 (루틴 미리 채우기만 한 것은 빼기)

  // 체중
  const entries = weightEntries(weekRecords);
  const weightAvg = averageWeightBetween(entries, from, to);

  // 날짜별 식사 합계
  const mealDays = new Map(); // date → { kcal: [], protein: [] }
  for (const m of weekMeals) {
    const d = mealDays.get(m.date) ?? { kcal: [], protein: [] };
    d.kcal.push(m.kcal);
    d.protein.push(m.proteinG);
    mealDays.set(m.date, d);
  }
  const kcalByDay = [...mealDays.values()].map((d) => sumOrNull(d.kcal));
  const recordByDate = new Map(weekRecords.map((r) => [r.date, r]));
  const proteinByDay = [];
  for (let i = 0; i < WEEK_DAYS; i += 1) {
    const date = addDays(from, i);
    if (mealDays.has(date)) proteinByDay.push(sumOrNull(mealDays.get(date).protein));
    else proteinByDay.push(recordByDate.get(date)?.proteinG ?? null);
  }

  // 운동
  const cardio = weekExercises.filter((e) => CARDIO_CATEGORIES.includes(e.category));
  const exercise = {
    strengthDays: new Set(weekExercises.filter((e) => e.category === STRENGTH).map((e) => e.date)).size,
    cardioMin: sumOrNull(cardio.map((e) => e.durationMin)),
    cardioKm: sumOrNull(cardio.map((e) => e.distanceKm)),
    count: weekExercises.length,
    days: new Set(weekExercises.map((e) => e.date)).size,
  };

  return {
    from,
    to,
    weight: {
      average: weightAvg.average,
      days: weightAvg.count,
      first: entries.length ? entries[0] : null,
      last: entries.length ? entries[entries.length - 1] : null,
    },
    kcal: averageOf(kcalByDay),
    protein: averageOf(proteinByDay),
    exercise,
    water: averageOf(weekRecords.map((r) => r.waterL)),
    sleep: averageOf(weekRecords.map((r) => r.sleepHours)),
    sideEffects: SIDE_EFFECTS.map((s) => ({
      ...s,
      ...averageOf(weekRecords.map((r) => r.sideEffects?.[s.key])),
    })),
    injectionDates: injectionDatesBetween(from, to, weekRecords, profile, today),
  };
}

/*
  지난주 대비 변화 (두 주 모두 값이 있는 것만)
  → [{ key, text }]  예: [{ key: 'weight', text: '체중 -0.8kg' }, ...]
*/
export function weekChanges(current, previous) {
  const out = [];
  const add = (key, label, a, b, unit, decimals) => {
    const diff = difference(a, b);
    if (diff === null) return;
    const value = decimals === 0 ? Math.round(b - a) : diff;
    out.push({ key, text: `${label} ${formatSigned(value, decimals)}${unit}` });
  };
  add('weight', '체중', previous.weight.average, current.weight.average, 'kg', 1);
  add('kcal', '칼로리', previous.kcal.average, current.kcal.average, 'kcal', 0);
  add('protein', '단백질', previous.protein.average, current.protein.average, 'g', 0);
  // 운동은 기록이 없으면 0 이므로 항상 비교
  add('strength', '근력운동', previous.exercise.strengthDays, current.exercise.strengthDays, '회', 0);
  add('cardio', '유산소', previous.exercise.cardioMin ?? 0, current.exercise.cardioMin ?? 0, '분', 0);
  add('water', '물', previous.water.average, current.water.average, 'L', 1);
  add('sleep', '수면', previous.sleep.average, current.sleep.average, '시간', 1);
  return out;
}

/*
  주간 리포트 전체
  weekStart: 그 주 월요일, today: 오늘(서울 기준)
  records / meals / exercises: 지난주 월요일 ~ 이번 주 일요일 기록
  → { current, previous, changes, inProgress }
*/
export function buildWeeklyReport({ weekStart, today, records, meals, exercises, profile = null }) {
  const current = summarizeWeek({ from: weekStart, to: addDays(weekStart, 6), records, meals, exercises, profile, today });
  const prevStart = addDays(weekStart, -7);
  const previous = summarizeWeek({ from: prevStart, to: addDays(prevStart, 6), records, meals, exercises, profile, today });
  return {
    current,
    previous,
    changes: weekChanges(current, previous),
    inProgress: today >= current.from && today <= current.to,
  };
}

// 그 주 체중 평균 - 전주 체중 평균 (알림용 숫자 1개). 값이 없으면 null.
export function weekWeightChange(records, weekStart) {
  const entries = weightEntries(records ?? []);
  const cur = averageWeightBetween(entries, weekStart, addDays(weekStart, 6)).average;
  const prevStart = addDays(weekStart, -7);
  const prev = averageWeightBetween(entries, prevStart, addDays(prevStart, 6)).average;
  return difference(prev, cur);
}
