/*
  루틴 만들기 (18일차). AI 호출 없이 코드로만.
  원본 데이터 (사람이 고치는 파일, 맨 위 _설명 참고):
    - data/exercise-dictionary.json : 운동 사전 (lib/exercise-dictionary.js)
    - data/routine-templates.json   : 후보 그룹(groups) · 루틴 틀(templates) · 주 횟수별 순서(programs) · 세트 규칙(prescriptions)

  틀(template)의 칸(slot)마다 후보 그룹에서 종목을 하나씩 골라 그날 루틴을 만든다.
    - fixed=true (주운동·준비): 4주 고정. 블록 = 2026-01-05(월)부터 지난 날 ÷ 28 (내림). 후보 위치 = (nth-1) + 블록
    - fixed=false (보조·코어·펌핑·마무리·유산소): 그 틀을 완료한 횟수만큼 다음 후보. 후보 위치 = (nth-1) + 완료 횟수
    - 후보 거르기: 장소(places)·레벨(levels) 맞는 것. 그날 이미 나온 운동은 건너뜀.
      없으면 레벨 조건만 빼고 다시, 그래도 없으면 그 칸은 뺀다.
    - 내 헬스장 기구 (22일차, 헬스장일 때만): 없는 기구(missingEquipment)로 하는 운동은 뺀다 (lib/gym-equipment canDoAtGym).
      없는 기구가 하나도 없으면(아직 정리 안 함) 예전과 똑같이 고른다.
      정리한 사람은 머신 운동(gymMachines)도: 매번 바뀌는 칸은 번갈아, 4주 고정 칸은 다른 후보가 없을 때만.
      할 수 있는 후보가 없으면 alternatives(대체 운동)에서 고른다.

  결과 루틴 모양 (lib/workout-recommend · 루틴 화면 · 운동 탭 카드가 쓰는 모양, 17일차와 같음):
    { key, name, type?, warmup: {name, category, minutes} | null, exercises: [...], cardio: {name, category, minutes, optional} | null,
      cardioFirst?, noWarmupSet? }
    운동: { name, category:'근력', body, kind, label, sets, reps | sec, perSide, restSec, rpe, progress, stepKg, stepReps, stepSec }
      kind: 준비 / 워밍업 / 주운동 / 보조운동 / 펌핑 / 마무리 / 코어
      progress: weight(무게, stepKg) / reps(횟수, stepReps) / sec(초, stepSec) — 운동 사전 progress 에서
*/

import templatesData from '../data/routine-templates.json';
import { EXERCISES, exerciseByName, isSameExercise } from './exercise-dictionary';
import { canDoAtGym, cleanMissing } from './gym-equipment';

export const TEMPLATES = templatesData;

export const PLACE_KEY = { 헬스장: 'gym', '집(덤벨)': 'home_dumbbell', '집(맨몸)': 'home_body' };
export const LEVEL_KEY = { 초급: 'beginner', 중급: 'intermediate', 상급: 'advanced' };
const placeKeyOf = (place) => PLACE_KEY[place === '집' ? '집(덤벨)' : place] ?? 'gym';
const levelKeyOf = (level) => LEVEL_KEY[level] ?? 'beginner';

// 4주 블록
export const BLOCK_START = '2026-01-05';
export const BLOCK_DAYS = 28;
const dayNumber = (key) => {
  const [y, m, d] = String(key).split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
};
export function blockOf(dateKey) {
  if (!dateKey) return 0;
  return Math.max(0, Math.floor((dayNumber(dateKey) - dayNumber(BLOCK_START)) / BLOCK_DAYS));
}

// 가볍게 버전 · 예상 시간 · 첫 주운동 워밍업 세트 (17일차 규칙 그대로)
export const LIGHT = { setsDelta: -1, minSets: 1, cardio: { name: '빠르게 걷기', category: '유산소', minutes: 20 } };
export const TIMING = { workSec: 40, warmupSetRestSec: 60 };
export const WARMUP_SET = { percent: 50, reps: [10, 15], roundKg: 2.5 };

const CARDIO_CORE = '유산소·코어';
const BAND_PREP_REST = 30; // 준비(둔근 깨우기) 세트 사이 휴식 (규칙에 없어서 펌핑·마무리와 같게)

const KIND_OF = {
  prep: '준비',
  warmup: '워밍업',
  main: '주운동',
  accessory: '보조운동',
  pump: '펌핑',
  finisher: '마무리',
  core: '코어',
};

// ───────── 루틴 스타일 ─────────

// routineStyle: '자동' | '기본' | '여성' | null(자동). 자동이면 성별 '여' → 여성
export function resolveStyle({ routineStyle, sex } = {}) {
  if (routineStyle === '여성') return 'female';
  if (routineStyle === '기본') return 'base';
  return sex === '여' ? 'female' : 'base';
}

// ───────── 주 횟수별 순서 ─────────

const isCardioCoreKey = (key) => TEMPLATES.templates[key]?.type === CARDIO_CORE;

// 같은 묶음이 되풀이되면(예: A B C A B C) 한 번만 (돌아가는 순서는 같고, 이름으로 다음 순서를 찾을 수 있게)
function dedupeRepeat(order) {
  for (let len = 1; len < order.length; len++) {
    if (order.length % len) continue;
    if (order.every((k, i) => k === order[i % len])) return order.slice(0, len);
  }
  return order;
}

// 어느 days 일을 봐도 근력이 최대 몇 일인지 (순서는 계속 돌아간다고 보고)
export function maxStrengthInWindow(order, days) {
  const s = order.map((k) => (isCardioCoreKey(k) ? 0 : 1));
  let max = 0;
  for (let i = 0; i < s.length; i++) {
    let c = 0;
    for (let j = 0; j < days; j++) c += s[(i + j) % s.length]; // 순서가 days 보다 짧으면 되풀이해서 셈
    max = Math.max(max, c);
  }
  return max;
}

const CC_KEYS = ['cc_A', 'cc_B', 'cc_C'];
const MAX_STRENGTH_GLP1 = 4;

// GLP-1: 근력 사이에 유산소·코어 데이 (근력 k개마다 1개) → 어느 days 일을 봐도 근력 최대 4일
function withCardioCoreDays(order, days) {
  const strength = order.filter((k) => !isCardioCoreKey(k));
  // 근력 k개마다 1개 (k = 2 먼저, 안 되면 1), 끝에도 1개 붙여 보기. 유산소·코어 틀은 3개(cc_A/B/C)까지
  for (const k of [2, 1]) {
    for (const trailing of [false, true]) {
      const out = [];
      let cc = 0;
      strength.forEach((key, i) => {
        out.push(key);
        const last = i === strength.length - 1;
        if (last ? trailing : (i + 1) % k === 0) out.push(CC_KEYS[cc++] ?? null);
      });
      if (out.includes(null)) continue;
      if (maxStrengthInWindow(out, days) <= MAX_STRENGTH_GLP1) return out;
    }
  }
  return order;
}

// (스타일, 주 횟수, 레벨, GLP-1) → 틀 key 순서
export function templateOrder({ style = 'base', days = 3, level = '초급', glp1 = false } = {}) {
  const byDays = TEMPLATES.programs[style]?.[String(days)] ?? TEMPLATES.programs.base['3'];
  const lv = levelKeyOf(level);
  const order = byDays[lv] ?? (lv !== 'beginner' ? byDays.other : null) ?? byDays.all ?? byDays.other ?? byDays.beginner;
  // GLP-1: 근력 날이 5일 이상이면 (되풀이하는 묶음도 주 횟수 기준으로 셈)
  if (glp1 && order.filter((k) => !isCardioCoreKey(k)).length >= 5) {
    return { order: withCardioCoreDays(dedupeRepeat(order), days), glp1: true };
  }
  return { order: dedupeRepeat(order), glp1: false };
}

// ───────── 후보 고르기 ─────────

// 칸 종류별로 맞는 측정 방식 (유산소·준비 시간 칸은 분, 그 밖은 횟수·초)
function measureOk(e, role) {
  if (role === 'cardio' || role === 'cardio_optional') return e.measure === 'minutes';
  if (role === 'prep') return true;
  return e.measure !== 'minutes';
}

// 두 목록을 번갈아: [a1, b1, a2, b2, ...] (남는 것은 뒤에)
function interleave(a, b) {
  const out = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

// 칸 하나 → 사전 항목 (없으면 null). missing: 헬스장에 없는 기구 코드 ([] = 모두 있음)
function pickForSlot(slot, { placeKey, levelKey, missing, index, used }) {
  const names = TEMPLATES.groups[slot.group]?.[placeKey] ?? [];
  const tidied = placeKey === 'gym' && missing.length > 0;
  const machines = tidied ? TEMPLATES.gymMachines?.[slot.group] ?? [] : [];
  // 고르는 순서: 후보 → 후보의 대체 운동 → (고정 칸) 머신 운동
  const steps = tidied
    ? [
        slot.fixed ? names : interleave(names, machines),
        names.flatMap((n) => exerciseByName(n)?.alternatives ?? []),
        slot.fixed ? machines : [],
      ]
    : [names];

  for (const checkLevel of [true, false]) {
    for (const step of steps) {
      const list = [...new Set(step)]
        .map(exerciseByName)
        .filter(
          (e) =>
            e &&
            (e.places ?? []).includes(placeKey) &&
            (!checkLevel || (e.levels ?? []).includes(levelKey)) &&
            measureOk(e, slot.role) &&
            (!tidied || canDoAtGym(e.name, missing))
        );
      if (!list.length) continue;
      const start = ((index % list.length) + list.length) % list.length;
      for (let i = 0; i < list.length; i++) {
        const e = list[(start + i) % list.length];
        if (!used.some((u) => isSameExercise(u, e.name))) return e;
      }
    }
  }
  return null;
}

// ───────── 세트·횟수·휴식 ─────────

function progressOf(e) {
  const p = e.progress;
  if (e.measure === 'sec' || p?.type === 'sec') return { progress: 'sec', stepKg: null, stepReps: null, stepSec: p?.value ?? 5 };
  if (p?.type === 'kg') return { progress: 'weight', stepKg: p.value, stepReps: null, stepSec: null };
  return { progress: 'reps', stepKg: null, stepReps: p?.value ?? 2, stepSec: null };
}

// 칸 종류 → { sets, reps, sec(시간 운동), restSec }
export function prescriptionFor(role, { placeKey, levelKey, measure }) {
  const P = TEMPLATES.prescriptions;
  const all = P.all;
  const core = all.core[levelKey];
  const where = placeKey === 'gym' ? P.gym : P.home;
  let rx;
  if (role === 'main' || role === 'accessory') rx = where[levelKey][role];
  else if (role === 'core') rx = { sets: core.sets, reps: core.reps, restSec: core.restSec };
  else if (role === 'warmup') rx = all.warmup;
  else if (role === 'pump') rx = all.pump;
  else if (role === 'finisher') {
    const s = all.finisher.sets;
    rx = { sets: typeof s === 'object' ? s[levelKey] : s, reps: all.finisher.reps, restSec: all.finisher.restSec };
  } else if (role === 'prep') rx = { ...all.prep.band_prep, restSec: BAND_PREP_REST };
  else rx = where[levelKey].accessory;
  // 시간으로 하는 운동은 코어 초 범위
  return measure === 'sec' ? { sets: rx.sets, sec: core.sec, restSec: rx.restSec } : { sets: rx.sets, reps: rx.reps, restSec: rx.restSec };
}

function exerciseFrom(e, slot, { placeKey, levelKey }) {
  const rx = prescriptionFor(slot.role, { placeKey, levelKey, measure: e.measure });
  const o = {
    name: e.name,
    category: '근력',
    body: e.part,
    kind: KIND_OF[slot.role] ?? '보조운동',
    label: slot.label,
    sets: rx.sets,
    restSec: rx.restSec,
    rpe: TEMPLATES.prescriptions.rpe[levelKey],
    perSide: Boolean(e.perSide),
    ...progressOf(e),
  };
  if (rx.sec) o.sec = rx.sec;
  else o.reps = rx.reps;
  return o;
}

// ───────── 루틴 하나 ─────────

/*
  틀 key → 그날 루틴
  opts: { place, level, dateKey, doneCount(이 틀을 완료한 횟수), missingEquipment(내 헬스장에 없는 기구 코드, 없으면 모두 있음) }
*/
export function buildRoutine(key, { place, level, dateKey, doneCount = 0, missingEquipment = null } = {}) {
  const t = TEMPLATES.templates[key];
  if (!t) return null;
  const placeKey = placeKeyOf(place);
  const levelKey = levelKeyOf(level);
  const block = blockOf(dateKey);
  const all = TEMPLATES.prescriptions.all;
  const missing = cleanMissing(missingEquipment);
  const used = [];
  const routine = { key, name: t.name, warmup: null, exercises: [], cardio: null };
  if (t.type === CARDIO_CORE) Object.assign(routine, { type: CARDIO_CORE, cardioFirst: true, noWarmupSet: true });

  for (const slot of t.slots) {
    const index = (slot.nth ?? 1) - 1 + (slot.fixed ? block : doneCount);
    const e = pickForSlot(slot, { placeKey, levelKey, missing, index, used });
    if (!e) continue; // 후보가 없으면 그 칸은 뺀다
    used.push(e.name);
    if (slot.role === 'prep' && e.measure === 'minutes') {
      if (!routine.warmup) routine.warmup = { name: e.name, category: '유산소', minutes: all.prep.minutes };
    } else if (slot.role === 'cardio_optional') {
      routine.cardio = { name: e.name, category: '유산소', minutes: all.cardio_optional.minutes, optional: true };
    } else if (slot.role === 'cardio') {
      routine.cardio = { name: e.name, category: '유산소', minutes: all.cardio[levelKey], optional: false };
    } else {
      routine.exercises.push(exerciseFrom(e, slot, { placeKey, levelKey }));
    }
  }
  return routine;
}

// ───────── 묶음 (주 횟수만큼의 순서) ─────────

/*
  settings: { place, level, days, mode, routineStyle, sex, missingEquipment }
  opts: { dateKey, doneCounts: { 틀 key: 완료 횟수 } }
  결과: { place, level, days, style, glp1, keys: [틀 key], routines: [루틴] }
*/
export function buildProgram(settings = {}, { dateKey, doneCounts = {} } = {}) {
  const style = resolveStyle(settings);
  const { order, glp1 } = templateOrder({
    style,
    days: settings.days,
    level: settings.level,
    glp1: settings.mode === 'GLP-1',
  });
  const routines = order.map((key) =>
    buildRoutine(key, {
      place: settings.place,
      level: settings.level,
      dateKey,
      doneCount: doneCounts[key] ?? 0,
      missingEquipment: settings.missingEquipment ?? null,
    })
  );
  return { place: settings.place, level: settings.level, days: settings.days, style, glp1, keys: order, routines };
}

// 틀 이름(루틴 이름) → 틀 key (이 묶음 안에서)
export function templateKeyOfName(order, name) {
  return order.find((k) => TEMPLATES.templates[k]?.name === name) ?? null;
}

// 루틴 이름·운동 이름 → 그 운동을 고른 칸 (휴식 시간 계산용). 장소 후보 목록에 같은 운동이 있는 첫 칸
export function slotForExercise(key, exerciseName, place) {
  const t = TEMPLATES.templates[key];
  if (!t) return null;
  const placeKey = placeKeyOf(place);
  const has = (names) => (names ?? []).some((n) => isSameExercise(n, exerciseName));
  return (
    t.slots.find((s) => has(TEMPLATES.groups[s.group]?.[placeKey])) ??
    (placeKey === 'gym' ? t.slots.find((s) => has(TEMPLATES.gymMachines?.[s.group])) : null) ??
    null
  );
}

// 휴식 초 (칸 종류 · 장소 · 레벨). 시간·횟수와 상관없이 휴식만
export function restSecFor(slot, { place, level }) {
  return prescriptionFor(slot.role, { placeKey: placeKeyOf(place), levelKey: levelKeyOf(level) }).restSec;
}

export { EXERCISES };
