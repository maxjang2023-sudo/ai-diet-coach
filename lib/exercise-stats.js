// 운동 볼륨·세트 요약·하루/주간 집계 계산 모음.
// 화면과 상관없는 순수 계산만 둔다. (운동 탭과 나중에 AI 코치가 같이 쓴다)
// 입력 entry 는 lib/storage 의 운동 기록 모양:
//   { id, date, sortOrder, category, name, durationMin, distanceKm, rpe, memo,
//     sets: [{ setNo, weightKg, reps, durationSec, completed, warmup }] }
// 워밍업 세트(warmup: true)는 세트 수·완료 세트·볼륨 계산에서 모두 뺀다.
// 계산할 값이 없으면 null.

import { addDays, startOfWeek } from './date';

export const CATEGORIES = ['근력', '유산소', '하이록스', '기타'];
export const STRENGTH = '근력';

function isNum(n) {
  return n !== null && n !== undefined && Number.isFinite(n);
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// 숫자 목록의 합 (값이 하나도 없으면 null)
function sumOrNull(values) {
  const nums = values.filter(isNum);
  return nums.length ? round2(nums.reduce((a, b) => a + b, 0)) : null;
}

// 본 세트만 (워밍업 세트 빼기)
export function workingSets(sets) {
  return (sets ?? []).filter((s) => !s.warmup);
}

// 세트 하나의 볼륨 = 무게 × 횟수. 완료한 본 세트만 센다. (무게나 횟수가 없으면 null, 워밍업도 null)
export function setVolume(set) {
  if (set.warmup || !set.completed || !isNum(set.weightKg) || !isNum(set.reps)) return null;
  return round2(set.weightKg * set.reps);
}

// 세트 목록의 볼륨 합계 (완료한 세트만)
export function setsVolume(sets) {
  return sumOrNull((sets ?? []).map(setVolume));
}

// 운동 한 개의 볼륨
export function exerciseVolume(entry) {
  return setsVolume(entry.sets);
}

/*
  세트 목록 요약 (목록 표시·"지난번" 표시에 사용)
  { setCount, completedCount, minWeightKg, maxWeightKg, minReps, maxReps, minSec, maxSec, volumeKg, warmupCount }
  세트 수·무게·횟수·시간은 본 세트만. warmupCount = 워밍업 세트 수
*/
export function summarizeSets(sets) {
  const all = sets ?? [];
  const list = workingSets(all);
  const weights = list.map((s) => s.weightKg).filter(isNum);
  const reps = list.map((s) => s.reps).filter(isNum);
  const secs = list.map((s) => s.durationSec).filter(isNum);
  return {
    warmupCount: all.length - list.length,
    minSec: secs.length ? Math.min(...secs) : null,
    maxSec: secs.length ? Math.max(...secs) : null,
    setCount: list.length,
    completedCount: list.filter((s) => s.completed).length,
    minWeightKg: weights.length ? Math.min(...weights) : null,
    maxWeightKg: weights.length ? Math.max(...weights) : null,
    minReps: reps.length ? Math.min(...reps) : null,
    maxReps: reps.length ? Math.max(...reps) : null,
    volumeKg: setsVolume(list),
  };
}

export const CARDIO_CATEGORIES = ['유산소', '하이록스'];

/*
  "한 운동"으로 세는지 (그날 요약·주간 리포트·AI 코치·저녁 알림이 모두 이 기준을 쓴다)
  - 근력: 완료(✓)한 본 세트가 1개 이상 (워밍업 세트 빼고). 미리 채우기만 한 루틴 운동은 안 셈
  - 유산소·하이록스·기타: 기록의 완료 표시(completed)가 켜져 있을 때. 직접 추가한 운동은 저장하면 완료
*/
export function isDoneExercise(entry) {
  if (entry.category === STRENGTH) return workingSets(entry.sets).some((s) => s.completed);
  return entry.completed !== false;
}
export const doneExercises = (entries) => (entries ?? []).filter(isDoneExercise);

/*
  하루 요약 (entries: 그날 운동들). 완료한 운동만 센다 (isDoneExercise)
  {
    count,                  // 운동 개수
    didStrength,            // 근력운동을 했는지
    strengthCompletedSets,  // 근력 운동의 완료 체크한 세트 수 합계 (근력 운동이 없으면 null)
    cardioDurationMin,      // 유산소·하이록스 시간 합계 (없으면 null)
    totalVolumeKg,          // 완료 세트 볼륨 합계
    totalDurationMin,       // 모든 운동 시간 합계
  }
*/
export function summarizeExerciseDay(allEntries) {
  const entries = doneExercises(allEntries);
  const strength = entries.filter((e) => e.category === STRENGTH);
  return {
    count: entries.length,
    didStrength: strength.length > 0,
    strengthCompletedSets: strength.length
      ? strength.reduce((n, e) => n + workingSets(e.sets).filter((s) => s.completed).length, 0)
      : null,
    cardioDurationMin: sumOrNull(
      entries.filter((e) => CARDIO_CATEGORIES.includes(e.category)).map((e) => e.durationMin)
    ),
    totalVolumeKg: sumOrNull(entries.map(exerciseVolume)),
    totalDurationMin: sumOrNull(entries.map((e) => e.durationMin)),
  };
}

/*
  주간 요약: dateKey 가 속한 주(월~일)
  { from, to, strengthDays, exerciseDays, totalVolumeKg, totalDurationMin }
  strengthDays: 근력운동을 한 날 수 (같은 날 여러 개여도 1일). 완료한 운동만 센다 (isDoneExercise)
*/
export function summarizeExerciseWeek(entries, dateKey) {
  const from = startOfWeek(dateKey);
  const to = addDays(from, 6);
  const inWeek = doneExercises(entries).filter((e) => e.date >= from && e.date <= to);
  return {
    from,
    to,
    strengthDays: new Set(inWeek.filter((e) => e.category === STRENGTH).map((e) => e.date)).size,
    exerciseDays: new Set(inWeek.map((e) => e.date)).size,
    totalVolumeKg: sumOrNull(inWeek.map(exerciseVolume)),
    totalDurationMin: sumOrNull(inWeek.map((e) => e.durationMin)),
  };
}
