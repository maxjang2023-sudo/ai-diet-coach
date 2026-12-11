// 운동 추천 루틴 계산 (17일차, 18일차에 루틴 만들기 교체). AI 호출 없이 코드로만 계산한다.
// 루틴은 lib/routine-builder.js 가 운동 사전 + 루틴 틀로 그날그날 만든다
//   (data/exercise-dictionary.json, data/routine-templates.json).
// 예전 고정 루틴 data/workout-routines.json 은 예전 기록 참고용으로 남겨 두고 쓰지 않는다.
// 운동 기록 모양은 lib/storage 의 운동 기록:
//   { id, date, sortOrder, category, name, durationMin, memo, sets: [{ setNo, weightKg, reps, durationSec, completed, warmup }] }
// 루틴 = 준비운동(warmup) → (준비·워밍업) → 주운동 → 보조운동·펌핑·마무리 → 코어 → (선택) 마무리 유산소(cardio)
// 첫 번째 주운동만 본 세트 전에 워밍업 1세트. 워밍업 세트는 지난번 기록·다음 제안 계산에서 뺀다.
// 화면과 상관없는 순수 계산만 둔다.

import { isMainExerciseName, isSameExercise, isTimedExerciseName } from './exercise-dictionary';
import {
  LIGHT,
  TIMING,
  WARMUP_SET,
  buildProgram,
  restSecFor,
  slotForExercise,
  programShape,
  templateKeyOfName,
} from './routine-builder';

export { isTimedExerciseName };
export const LIGHT_MARK = '가볍게';
const DEFAULTS = { place: '헬스장', level: '초급', days: 3 };

function isNum(n) {
  return n !== null && n !== undefined && Number.isFinite(n);
}

// 목표 범위: 시간 운동은 초 [최소, 최대], 그 밖은 횟수
export const isTimed = (e) => e.progress === 'sec';
export const targetRange = (e) => (isTimed(e) ? e.sec : e.reps);

// 운동 종류 순서 (가볍게 버전): 준비 → 워밍업 → 주운동 → 보조·펌핑 → 마무리 → 코어 (루틴 틀 순서와 같음)
const KIND_ORDER = { 준비: 0, 워밍업: 1, 주운동: 2, 보조운동: 3, 펌핑: 3, 마무리: 4, 코어: 5 };

// 프로필 → 루틴 설정 (장소·레벨·주 횟수·모드·루틴 스타일·성별·내 헬스장에 없는 기구)
export function settingsOf(profile) {
  return {
    place: profile?.workoutPlace ?? DEFAULTS.place,
    level: profile?.workoutLevel ?? DEFAULTS.level,
    days: profile?.workoutDays ?? DEFAULTS.days,
    mode: profile?.mode ?? null,
    routineStyle: profile?.routineStyle ?? null,
    sex: profile?.sex ?? null,
    split: profile?.workoutSplit ?? '자동',
    customSplit: profile?.workoutCustomSplit ?? [], // 나만의 분할 (33일차)
    minutes: profile?.workoutMinutes ?? 0, // 하루 운동 시간 (33일차, 0 = 제한 없음)
    missingEquipment: profile?.gymMissingEquipment ?? [],
  };
}

/*
  설정 → 그날 루틴 묶음 (lib/routine-builder). 예전 장소 값 '집' 은 '집(덤벨)'.
  - 스타일: 루틴 스타일(자동이면 성별 '여' → 여성 루틴)
  - GLP-1 모드 + 근력 날 5일 이상 → 근력 사이에 유산소·코어 데이 (근력 최대 4일)
  - 보조·코어 등 매번 바뀌는 칸: 그 틀을 date 전까지 완료한 횟수만큼 다음 후보 (logs 로 셈)
  opts: { logs, date(YYYY-MM-DD, 그날 루틴) }
  결과: { place, level, days, style, glp1, keys, routines }
*/
export function programFor(settings = {}, { logs = [], date = null } = {}) {
  const s = {
    ...settings,
    place: settings.place === '집' ? '집(덤벨)' : settings.place ?? DEFAULTS.place,
    level: settings.level ?? DEFAULTS.level,
    days: settings.days ?? DEFAULTS.days,
  };
  const { allKeys } = programShape(s);
  // 코어 칸은 지금까지 완료한 모든 루틴 수로 돌린다 (매일 다른 복근 운동)
  const totalDone = routineSessions(logs).filter((g) => (!date || g.date < date) && (g.doneSets > 0 || g.doneCardio > 0)).length;
  return buildProgram(s, { dateKey: date, doneCounts: templateDoneCounts(allKeys, logs, date), totalDone });
}

// 틀 key → 완료 횟수 (date 전까지, 완료 세트 1개 이상 또는 유산소 10분 이상 완료한 루틴 기록)
export function templateDoneCounts(order, logs, date) {
  const counts = {};
  for (const g of routineSessions(logs)) {
    if (date && g.date >= date) continue;
    if (!(g.doneSets > 0 || g.doneCardio > 0)) continue;
    const key = templateKeyOfName(order, g.name);
    if (key) counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

// 유산소·코어 데이 (준비운동 → 유산소 → 코어, 워밍업 세트 없음)
export const CARDIO_CORE = '유산소·코어';
export const isCardioCoreDay = (routine) => routine?.type === CARDIO_CORE;
// 유산소를 몇 분 이상 완료하면 그 루틴을 "한 것"으로 볼지 (준비운동 5분은 안 셈)
const CARDIO_DONE_MIN = 10;

// 기록 메모 "루틴: 전신 B" / "루틴: 전신 B · 가볍게" → '전신 B' (루틴 기록이 아니면 null)
export function routineNameFromMemo(memo) {
  const m = /^루틴:\s*(.+)$/m.exec(memo ?? '');
  if (!m) return null;
  return m[1].replace(new RegExp(`\\s*·\\s*${LIGHT_MARK}\\s*$`), '').trim() || null;
}

// 루틴 기록에 넣는 메모
export function routineMemo(routineName, light) {
  return `루틴: ${routineName}${light ? ` · ${LIGHT_MARK}` : ''}`;
}

// 날짜·순서로 정렬 (오래된 것 → 최근)
function byTime(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const so = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  if (so) return so;
  return String(a.id ?? '').localeCompare(String(b.id ?? ''), undefined, { numeric: true });
}

/*
  루틴 기록 묶음: 같은 날 같은 루틴 메모("루틴: 전신 A")의 운동 기록들
  결과: [{ date, name, logs, doneSets, totalSets, doneCardio }] (오래된 것 → 최근)
    doneSets / totalSets: 근력 본 세트(워밍업 빼고) 중 완료 / 전체
    doneCardio: 완료한 유산소 기록 수 (10분 이상만, 준비운동 5분 제외)
*/
export function routineSessions(logs) {
  const map = new Map();
  for (const e of [...(logs ?? [])].sort(byTime)) {
    const name = routineNameFromMemo(e.memo);
    if (!name) continue;
    const key = `${e.date}|${name}`;
    if (!map.has(key)) map.set(key, { date: e.date, name, logs: [], doneSets: 0, totalSets: 0, doneCardio: 0 });
    const g = map.get(key);
    g.logs.push(e);
    if (e.category !== '근력' && e.completed && (e.durationMin ?? 0) >= CARDIO_DONE_MIN) g.doneCardio += 1;
    const working = (e.sets ?? []).filter((x) => !x.warmup);
    g.totalSets += working.length;
    g.doneSets += working.filter((x) => x.completed).length;
  }
  return [...map.values()]; // byTime 순서로 넣었으므로 마지막 기록 순
}

/*
  다음 루틴: 완료 세트가 1개 이상(또는 유산소 10분 이상 완료) 있는 가장 최근 루틴 기록의 다음 순서. 없으면 첫 번째(A).
  - 루틴 시작만 하고 세트를 하나도 완료 안 한 기록은 건너뜀 (그 루틴을 다시 추천)
  - today 를 주면 오늘 기록은 보지 않는다 → 오늘 한 루틴의 다음 순서는 내일부터 추천
  - 마지막 루틴이 지금 묶음에 없는 이름이면(설정을 바꾼 경우) 첫 번째부터
  결과: { routine, index, lastName, lastDate }
*/
// 33일차: 분할을 고른 경우 = 마지막으로 한 부위의 다음 부위 (쉬는 날은 순서가 밀리지 않음)
//   부위 안의 틀(상체 A/B 등)은 그 부위를 완료한 횟수만큼 번갈아. '유산소·코어'는 순서에 안 들어감
//   결과에 partIndex: 추천 부위 (program.parts 위치)
const doneBefore = (logs, today) =>
  routineSessions(logs).filter((g) => (g.doneSets > 0 || g.doneCardio > 0) && (!today || g.date < today));
const nameOfKey = (program, key) => program.routines.find((r) => r.key === key)?.name;

// 부위 하나 → 오늘 할 루틴 (부위 안의 틀은 완료한 횟수만큼 번갈아)
export function routineForPart(program, part, logs, { today } = {}) {
  if (!part) return null;
  const names = part.keys.map((k) => nameOfKey(program, k));
  const count = doneBefore(logs, today).filter((g) => names.includes(g.name)).length;
  const key = part.keys[count % part.keys.length];
  return program.routines.find((r) => r.key === key) ?? null;
}

export function nextRoutine(program, logs, { today } = {}) {
  const done = doneBefore(logs, today);
  let partIndex = 0;
  let last = null;
  if (program.split) {
    const rotation = program.parts.filter((p) => !p.extra);
    const partOf = (name) => rotation.findIndex((p) => p.keys.some((k) => nameOfKey(program, k) === name));
    last = [...done].reverse().find((g) => partOf(g.name) >= 0) ?? null;
    partIndex = last ? (partOf(last.name) + 1) % rotation.length : 0;
  } else {
    const names = program.keys.map((k) => nameOfKey(program, k));
    last = [...done].reverse().find((g) => names.includes(g.name)) ?? null;
    const index = last ? (names.indexOf(last.name) + 1) % names.length : 0;
    partIndex = Math.max(0, program.parts.findIndex((p) => p.keys.includes(program.keys[index])));
  }
  const routine = routineForPart(program, program.parts[partIndex], logs, { today });
  return { routine, index: partIndex, partIndex, lastName: last?.name ?? null, lastDate: last?.date ?? null };
}

// 화면 한 줄: "헬스장 · 초급 · 3분할 · 주 4회 · 60분"
export function programLabel(program, minutes = 0) {
  const parts = [program.place, program.level, program.split, `주 ${program.days}회`, minutes ? `${minutes}분` : ''];
  return parts.filter(Boolean).join(' · ') + (program.glp1 ? ' · GLP-1 (근력 최대 4일)' : '');
}

/*
  휴식 시간(초) — 운동 수정 화면의 휴식 타이머
  - 루틴 기록(메모 "루틴: 전신 A")이면 그 루틴의 그 운동 휴식 초 (내 설정의 루틴 묶음에서 찾고, 없으면 모든 묶음에서)
  - 루틴이 아니면: 루틴 데이터에 주운동으로 나오는 이름이면 90초, 그 밖은 60초
*/
export const DEFAULT_REST = { main: 90, other: 60 };

/*
  휴식 시간(초) — 운동 수정 화면의 휴식 타이머
  - 루틴 기록(메모 "루틴: 전신 A")이면: 그 루틴 틀에서 이 운동이 들어가는 칸의 종류(주운동·보조·코어…)로 휴식 초 (장소·레벨 규칙)
  - 루틴이 아니면: 운동 사전에서 주운동으로 쓰이는 운동이면 90초, 그 밖은 60초
*/
export function restSecondsFor({ name, memo }, settings = {}) {
  const routineName = routineNameFromMemo(memo);
  if (routineName) {
    const s = { ...settings, place: settings.place ?? DEFAULTS.place, level: settings.level ?? DEFAULTS.level };
    const { allKeys } = programShape({ ...s, days: s.days ?? DEFAULTS.days });
    const key = templateKeyOfName(allKeys, routineName);
    const slot = key ? slotForExercise(key, name, s.place) : null;
    if (slot) return restSecFor(slot, s);
  }
  return isMainExerciseName(name) ? DEFAULT_REST.main : DEFAULT_REST.other;
}

// 오늘 루틴 기록 (가장 나중에 시작한 것, 완료 0개여도). 없으면 null → { name, doneSets, totalSets, logs }
export function todaySession(logs, today) {
  const list = routineSessions(logs).filter((g) => g.date === today);
  return list.length ? list[list.length - 1] : null;
}

// 같은 운동의 가장 최근 기록 (완료한 본 세트가 하나라도 있는 것만. 미리 채워만 두고 안 한 기록은 건너뜀)
//   이름이 바뀐 운동: 운동 사전의 이름 또는 다른 이름(aliases) 중 하나라도 같으면 같은 운동 (예: 데드리프트 → 컨벤셔널 데드리프트)
export function lastRecordOf(name, logs) {
  const list = (logs ?? []).filter((e) => isSameExercise(e.name, name) && (e.sets ?? []).some((s) => s.completed && !s.warmup));
  if (!list.length) return null;
  return list.sort(byTime)[list.length - 1];
}

const roundTo = (n, step) => Math.round(n / step) * step;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/*
  운동 하나의 오늘 제안 (워밍업 세트는 빼고 본 세트로만 판단)
  - 무게로 진행(progress 'weight'):
      지난번 모든 본 세트를 완료했고 모두 횟수 범위 위쪽 끝 이상 → 지난번 무게(완료 세트 중 가장 무거운 것) + stepKg, 횟수 = 범위 아래쪽
      아니면 → 같은 무게, 횟수 = 지난번 가장 적은 횟수 + 1 (범위 안으로)
      처음 하는 운동 → 무게 비움, 횟수 = 범위 아래쪽
  - 횟수로 진행(progress 'reps', 홈트·맨몸·코어):
      다 채움 → 지난번 가장 적은 횟수 + stepReps / 아니면 → 지난번 가장 적은 횟수 (범위 아래쪽 이상) / 처음 → 범위 아래쪽
      무게는 지난번에 쓴 무게(덤벨 등)가 있으면 그대로
  - 시간으로 진행(progress 'sec', 플랭크 등): 횟수와 같은 규칙을 초로. 다 채움 → +stepSec(5초)
  결과: { weightKg, reps, sec, filled, first, last: { date, sets(본 세트) } | null }
    시간 운동은 reps = null, sec = 제안 초. 그 밖은 sec = null.
    filled: 지난번 다 채움 (true/false, 처음이면 null)
*/
export function suggestFor(exercise, logs) {
  const timed = isTimed(exercise);
  const [lo, hi] = targetRange(exercise);
  const pack = (weightKg, value, filled, first, last) =>
    timed ? { weightKg, reps: null, sec: value, filled, first, last } : { weightKg, reps: value, sec: null, filled, first, last };

  const last = lastRecordOf(exercise.name, logs);
  if (!last) return pack(null, lo, null, true, null);

  const sets = (last.sets ?? []).filter((s) => !s.warmup);
  const valueOf = (s) => (timed ? s.durationSec : s.reps);
  const done = sets.filter((s) => s.completed);
  const doneValues = done.map(valueOf).filter(isNum);
  const minValue = doneValues.length ? Math.min(...doneValues) : null;
  const weights = done.map((s) => s.weightKg).filter(isNum);
  const lastWeight = weights.length ? Math.max(...weights) : null;
  const filled = sets.length > 0 && sets.every((s) => s.completed && isNum(valueOf(s)) && valueOf(s) >= hi);
  const lastInfo = { date: last.date, sets };

  if (exercise.progress === 'reps' || timed) {
    const step = timed ? exercise.stepSec ?? 5 : exercise.stepReps ?? 2;
    const base = minValue ?? lo;
    return pack(lastWeight, filled ? base + step : Math.max(lo, base), filled, false, lastInfo);
  }

  if (!isNum(lastWeight)) return pack(null, lo, filled, false, lastInfo);
  if (filled) return pack(roundTo(lastWeight + (exercise.stepKg ?? 2.5), 0.5), lo, filled, false, lastInfo);
  return pack(lastWeight, clamp((minValue ?? lo - 1) + 1, lo, hi), filled, false, lastInfo);
}

// 첫 번째 주운동의 워밍업 1세트: 제안 무게의 약 50% (2.5kg 단위) × 10~15회. 무게가 비어 있으면 무게도 비움
export function warmupSetFor(suggestion) {
  const w = WARMUP_SET;
  const kg = isNum(suggestion.weightKg) ? roundTo((suggestion.weightKg * w.percent) / 100, w.roundKg) : null;
  return { weightKg: kg && kg > 0 ? kg : null, reps: w.reps, percent: w.percent };
}

/*
  가볍게 버전 (GLP-1 모드용): 같은 루틴에서 세트 −1(최소 1), 주운동 먼저, 유산소는 걷기
  자동으로 바꾸지 않는다. 화면에서 고를 때만 쓴다.
*/
export function lightRoutine(routine) {
  const light = LIGHT;
  const rank = (e) => KIND_ORDER[e.kind] ?? 1;
  const exercises = routine.exercises
    .map((e, i) => ({ e, i }))
    .sort((a, b) => rank(a.e) - rank(b.e) || a.i - b.i)
    .map(({ e }) => ({ ...e, sets: Math.max(light.minSets, e.sets + light.setsDelta) }));
  // 유산소·코어 데이는 유산소가 그날의 중심이라 그대로 꼭 함 (가볍게 = 걷기 20분)
  return { ...routine, exercises, cardio: { ...light.cardio, optional: routine.cardio?.optional ?? true }, light: true };
}

// 가볍게 버전을 선택지로 보여 줄지: GLP-1 모드 + 오늘 메스꺼움 또는 피로 2 이상
export function showLightOption(mode, todayRecord) {
  if (mode !== 'GLP-1') return false;
  const se = todayRecord?.sideEffects ?? {};
  return (se.nausea ?? 0) >= 2 || (se.fatigue ?? 0) >= 2;
}

/*
  운동 시간에 맞추기 (33일차). minutes: 하루 운동 시간(분, 0 = 제한 없음). 유산소(선택)는 빼고 계산
  - 길면: 덜 중요한 종목부터 뺀다 (보조 → 종아리·준비 → 코어 → 주운동, 같으면 뒤에서부터). 최소 2종목
  - 남으면: 더 할 수 있는 종목(extras)을 시간 안에서 앞에서부터 더한다
  뺀 종목은 extras 맨 앞으로 → 루틴 화면 "+ 종목 추가"로 다시 넣을 수 있다
*/
const DROP_RANK = { 보조운동: 1, 펌핑: 1, 마무리: 1, 준비: 2, 워밍업: 2, 코어: 3, 주운동: 4 };

// 종목 하나 넣기: 코어 앞에 (코어면 맨 뒤)
function insertExercise(list, e) {
  if (e.kind === '코어') return [...list, e];
  const i = list.findIndex((x) => x.kind === '코어');
  return i < 0 ? [...list, e] : [...list.slice(0, i), e, ...list.slice(i)];
}

export function fitRoutine(routine, minutes) {
  if (!routine || !minutes || isCardioCoreDay(routine)) return routine;
  const est = (exercises) => estimateMinutes({ ...routine, exercises }, { withCardio: false });
  let exercises = [...routine.exercises];
  let extras = [...(routine.extras ?? [])];
  while (exercises.length > 2 && est(exercises) > minutes) {
    let drop = 0;
    exercises.forEach((e, i) => {
      if ((DROP_RANK[e.kind] ?? 1) <= (DROP_RANK[exercises[drop].kind] ?? 1)) drop = i;
    });
    extras = [exercises[drop], ...extras];
    exercises = exercises.filter((_, i) => i !== drop);
  }
  while (extras.length && est(insertExercise(exercises, extras[0])) <= minutes) {
    exercises = insertExercise(exercises, extras[0]);
    extras = extras.slice(1);
  }
  return { ...routine, exercises, extras, fitMinutes: minutes };
}

// "+ 종목 추가": 더 할 수 있는 종목 n개를 넣은 루틴
export function withExtras(routine, n) {
  if (!routine || !n) return routine;
  let exercises = routine.exercises;
  const extras = routine.extras ?? [];
  for (const e of extras.slice(0, n)) exercises = insertExercise(exercises, e);
  return { ...routine, exercises, extras: extras.slice(n) };
}

// 예상 시간(분): 준비운동 + 워밍업 1세트 + 세트 수 × (한 세트 시간 + 휴식) + 마무리 유산소. 5분 단위로 반올림
//   한 세트 시간: 횟수 운동은 workSec(40초), 시간 운동은 최대 초 (한쪽씩이면 × 2)
export function estimateMinutes(routine, { withCardio = true } = {}) {
  const t = TIMING;
  const work = t.workSec ?? 40;
  const setSec = (e) => (isTimed(e) ? e.sec[1] * (e.perSide ? 2 : 1) : work);
  let sec = routine.exercises.reduce((n, e) => n + e.sets * (setSec(e) + e.restSec), 0);
  if (routine.exercises.some((e) => e.kind === '주운동') && !routine.noWarmupSet) sec += work + (t.warmupSetRestSec ?? 60); // 첫 주운동 워밍업 1세트
  const warmup = routine.warmup ? routine.warmup.minutes : 0;
  const cardio = withCardio && routine.cardio ? routine.cardio.minutes : 0;
  return Math.max(5, Math.round((sec / 60 + warmup + cardio) / 5) * 5);
}

/*
  루틴 화면용 계획 전체
  결과: { routine, light, items: [{ exercise, suggestion, warmupSet }], strengthMinutes, totalMinutes }
    strengthMinutes: 유산소 빼고 (준비운동 포함), totalMinutes: 마무리 유산소 포함
*/
export function buildPlan(routine, logs) {
  return {
    routine,
    light: Boolean(routine.light),
    items: routine.exercises.map((exercise, i) => {
      const suggestion = suggestFor(exercise, logs);
      const firstMain = routine.exercises.findIndex((e) => e.kind === '주운동');
      // 첫 번째 주운동만 워밍업 1세트 (시간 운동이면 없음)
      //   유산소·코어 데이(noWarmupSet)는 없음
      const warmupSet = i === firstMain && !isTimed(exercise) && !routine.noWarmupSet ? warmupSetFor(suggestion) : null;
      return { exercise, suggestion, warmupSet };
    }),
    strengthMinutes: estimateMinutes(routine, { withCardio: false }),
    totalMinutes: estimateMinutes(routine, { withCardio: true }),
  };
}

/*
  "이 루틴으로 기록 시작" → 저장할 운동 기록들 (lib/storage saveExerciseLog 모양)
  순서: 준비운동 → 운동들 (첫 종목은 워밍업 1세트 + 본 세트) → 마무리 유산소(고른 경우)
  제안 무게·횟수(시간 운동은 초)로 세트를 미리 채움 (완료 false). 메모 "루틴: 전신 B"
*/
export function entriesForPlan(plan, dateKey, { withCardio = true } = {}) {
  const memo = routineMemo(plan.routine.name, plan.light);
  const cardioEntry = (c) => ({
    date: dateKey,
    category: c.category ?? '유산소',
    name: c.name,
    durationMin: c.minutes,
    distanceKm: null,
    memo,
    completed: false, // 루틴으로 미리 만든 유산소는 미완료 → 운동 목록·수정 화면에서 완료 체크
    sets: [],
  });
  const entries = [];
  // 꼭 하는 유산소(optional false, 유산소·코어 데이)는 고르기와 상관없이 넣는다
  const cardio = plan.routine.cardio && (withCardio || plan.routine.cardio.optional === false) ? plan.routine.cardio : null;
  if (plan.routine.warmup) entries.push(cardioEntry(plan.routine.warmup));
  if (cardio && plan.routine.cardioFirst) entries.push(cardioEntry(cardio)); // 유산소·코어 데이: 유산소 → 코어
  for (const { exercise, suggestion, warmupSet } of plan.items) {
    const main = Array.from({ length: exercise.sets }, () => ({
      weightKg: suggestion.weightKg,
      reps: suggestion.reps,
      durationSec: suggestion.sec,
      completed: false,
      warmup: false,
    }));
    const warm = warmupSet
      ? [{ weightKg: warmupSet.weightKg, reps: warmupSet.reps[0], durationSec: null, completed: false, warmup: true }]
      : [];
    entries.push({
      date: dateKey,
      category: exercise.category ?? '근력',
      name: exercise.name,
      durationMin: null,
      distanceKm: null,
      memo,
      completed: false, // 근력은 세트 완료(✓)로 센다
      sets: [...warm, ...main],
    });
  }
  if (cardio && !plan.routine.cardioFirst) entries.push(cardioEntry(cardio));
  return entries;
}

// 화면 표시용: "10~12회", "20~30초", "8~10회(한쪽)", "90초"
export const repsText = (e) => {
  const [lo, hi] = targetRange(e);
  return `${lo === hi ? lo : `${lo}~${hi}`}${isTimed(e) ? '초' : '회'}${e.perSide ? '(한쪽)' : ''}`;
};
export const KIND_LABEL = { 준비: '준비', 워밍업: '워밍업', 주운동: '주운동', 보조운동: '보조', 펌핑: '펌핑', 마무리: '마무리', 코어: '코어' };

// 오늘 제안 한 줄 (숫자만)
//   처음 · 무게로 진행: "처음" (무게 고르는 법은 화면 위 안내 줄에)
//   처음 · 횟수/시간: "처음 · 10회" / "처음 · 20초"
//   그 밖: "42.5kg × 10회" / "17회" / "6kg × 17회" / "35초"
export function suggestionText(exercise, s) {
  const side = exercise.perSide ? '(한쪽)' : '';
  const value = isTimed(exercise) ? `${s.sec}초${side}` : `${s.reps}회${side}`;
  if (s.first && exercise.progress === 'weight') return '처음';
  const w = isNum(s.weightKg) ? `${Math.round(s.weightKg * 10) / 10}kg × ` : '';
  return `${s.first ? '처음 · ' : ''}${w}${value}`;
}

// 워밍업 한 줄: "워밍업 1세트 · 20kg × 10~15회" / 무게를 모르면 "워밍업 1세트 · 본 세트 무게의 약 50% × 10~15회"
export function warmupText(warmupSet, exercise) {
  const [lo, hi] = warmupSet.reps;
  if (exercise.progress !== 'weight' && !isNum(warmupSet.weightKg)) return `워밍업 1세트 · ${lo}~${hi}회`;
  const w = isNum(warmupSet.weightKg) ? `${Math.round(warmupSet.weightKg * 10) / 10}kg` : `본 세트 무게의 약 ${warmupSet.percent}%`;
  return `워밍업 1세트 · ${w} × ${lo}~${hi}회`;
}
export const restText = (e) => `${e.restSec}초`; // 휴식은 항상 초 (60초, 90초, 120초…)

// 루틴 화면 맨 위 안내 줄 (숫자만)
//   1) 주운동 목표 강도(틀의 rpe 값) → "3~4회 더 할 수 있을 때 멈추기" (더 할 수 있는 횟수 = 10 − RPE. 화면에 RPE 라는 말은 안 씀)
//   2) 지난 기록 없는 운동이 하나라도 있을 때만: 처음 하는 운동 무게 고르는 법
export const FIRST_TIME_GUIDE = '처음 하는 운동: 모든 세트를 정해진 횟수만큼 바른 동작으로 할 수 있는 무게로 시작';
// 무게가 없는 루틴 (집(맨몸), 유산소·코어 데이)
export const FIRST_TIME_GUIDE_NO_WEIGHT = '처음 하는 운동: 모든 세트를 정해진 횟수만큼 바른 동작으로 할 수 있는 횟수로 시작';
export function guideLines(plan, { place } = {}) {
  const noWeight = place === '집(맨몸)' || isCardioCoreDay(plan.routine);
  const lines = [];
  const rpe = (plan.items.find((it) => it.exercise.kind === '주운동') ?? plan.items[0])?.exercise.rpe;
  if (rpe) lines.push(`세트마다 ${10 - rpe[1]}~${10 - rpe[0]}회 더 할 수 있을 때 멈추기`);
  if (plan.items.some((it) => it.suggestion.first)) lines.push(noWeight ? FIRST_TIME_GUIDE_NO_WEIGHT : FIRST_TIME_GUIDE);
  return lines;
}
