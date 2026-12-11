// 매일 기록을 저장하고 불러오는 곳.
// 이제 휴대폰 안이 아니라 Supabase의 daily_logs 표에 저장한다.
// 화면 코드는 loadDailyRecord / saveDailyRecord 이름과 아래 "기록 모양"만 알면 된다.
// (DB 칸 이름 ↔ 화면에서 쓰는 이름 바꾸기는 이 파일 안에서만 한다)

import { isDateKey } from './date';
import { sameExerciseNames } from './exercise-dictionary';
import { dedupeFoodResults, sortFoodResults } from './food-nutrition';
import { supabase } from './supabase';

const TABLE = 'daily_logs';

const SIDE_EFFECT_KEYS = ['nausea', 'constipation', 'diarrhea', 'vomiting', 'heartburn', 'fatigue'];

const COLUMNS = [
  'log_date',
  'weight',
  'appetite_score',
  ...SIDE_EFFECT_KEYS,
  'water_l',
  'protein_g',
  'sleep_hours',
  'condition_score',
  'injection_day',
  'memo',
].join(',');

/*
  화면에서 쓰는 기록 모양 (값이 없으면 null):
  {
    date: '2026-12-01',
    weightKg: 72.4,
    appetite: 5,              // 1~10
    sideEffects: { nausea, constipation, diarrhea, vomiting, heartburn, fatigue }, // 각 0~3
    waterL: 1.75,
    proteinG: 80,
    sleepHours: 7.5,
    condition: 7,             // 1~10 (예전 기록만. 이제 화면에서 입력·표시 안 함)
    injection: true,          // 주사한 날
    memo: '...',
  }
*/

// DB에서 숫자가 글자로 올 때를 대비해 숫자로 바꾼다 (없으면 null)
function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// DB 한 줄 → 화면용 기록
function rowToRecord(row) {
  return {
    date: row.log_date,
    weightKg: num(row.weight),
    appetite: num(row.appetite_score),
    sideEffects: Object.fromEntries(SIDE_EFFECT_KEYS.map((k) => [k, num(row[k])])),
    waterL: num(row.water_l),
    proteinG: num(row.protein_g),
    sleepHours: num(row.sleep_hours),
    condition: num(row.condition_score),
    injection: Boolean(row.injection_day),
    memo: row.memo ?? '',
  };
}

// 화면용 기록 → DB 한 줄 (user_id는 DB가 자동으로 채우므로 보내지 않는다)
// 단백질: 이제 식사 기록 합계를 쓰므로 오늘 기록 화면은 proteinG 를 보내지 않는다.
//         proteinG 가 없으면 protein_g 칸을 아예 안 보내서, 예전에 입력한 값이 그대로 남는다.
// 컨디션: 이제 입력받지 않는다. condition 이 없으면 condition_score 칸을 안 보내서 예전 값이 남는다.
// 주사한 날: 이제 입력받지 않는다 (21일차, 예정일은 프로필의 주사 주기로 계산). injection 이 없으면
//           injection_day 칸을 안 보내서 예전 기록이 그대로 남는다.
function recordToRow(dateKey, record) {
  const sideEffects = record.sideEffects ?? {};
  return {
    log_date: dateKey,
    weight: record.weightKg ?? null,
    appetite_score: record.appetite ?? null,
    ...Object.fromEntries(SIDE_EFFECT_KEYS.map((k) => [k, sideEffects[k] ?? null])),
    // 물: 오늘 기록 화면은 물을 saveDailyWater 로 따로 바로 저장한다 → 기록 저장에는 waterL 을 안 보내서 그 값이 그대로 남는다
    ...('waterL' in record ? { water_l: record.waterL ?? null } : {}),
    ...('proteinG' in record ? { protein_g: record.proteinG ?? null } : {}),
    sleep_hours: record.sleepHours ?? null,
    ...('condition' in record ? { condition_score: record.condition ?? null } : {}),
    ...('injection' in record ? { injection_day: Boolean(record.injection) } : {}),
    memo: record.memo ?? '',
  };
}

// 지금 로그인한 사람의 id (로그인 안 되어 있으면 오류)
async function currentUserId() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const userId = data.session?.user?.id;
  if (!userId) throw new Error('로그인이 필요해요.');
  return userId;
}

// 그날 기록을 불러온다. 기록이 없으면 null.
export async function loadDailyRecord(dateKey) {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from(TABLE)
    .select(COLUMNS)
    .eq('user_id', userId) // 내 기록만 (DB 보안 규칙과 이중으로 확인)
    .eq('log_date', dateKey)
    .maybeSingle();
  if (error) throw error;
  return data ? rowToRecord(data) : null;
}

// 기간 안의 기록을 날짜 오래된 순으로 불러온다.
//   from, to: 'YYYY-MM-DD' (둘 다 포함). 빼면 처음부터 / 끝까지.
//   예: loadDailyRecords()                      → 전체
//       loadDailyRecords({ from: '2026-11-01' }) → 11월 1일부터
export async function loadDailyRecords({ from, to } = {}) {
  const userId = await currentUserId();
  const PAGE = 1000; // Supabase가 한 번에 보내 주는 최대 줄 수
  const records = [];

  for (let start = 0; ; start += PAGE) {
    let query = supabase
      .from(TABLE)
      .select(COLUMNS)
      .eq('user_id', userId)
      .order('log_date', { ascending: true })
      .range(start, start + PAGE - 1);
    if (from) query = query.gte('log_date', from);
    if (to) query = query.lte('log_date', to);

    const { data, error } = await query;
    if (error) throw error;
    records.push(...data.map(rowToRecord));
    if (data.length < PAGE) break;
  }
  return records;
}

// 그날 기록을 저장한다. 같은 날짜에 다시 저장하면 덮어쓴다(upsert).
export async function saveDailyRecord(dateKey, record) {
  await currentUserId(); // 로그인 확인
  const { error } = await supabase
    .from(TABLE)
    .upsert(recordToRow(dateKey, record), { onConflict: 'user_id,log_date' });
  if (error) throw error;
  return { ...record, date: dateKey };
}

// 그날 물(L)만 저장한다. water_l 칸 하나만 보내서 같은 날의 다른 기록(체중·메모 등)은 바뀌지 않는다.
// 그날 줄이 아직 없으면 물만 있는 줄이 새로 생긴다.
export async function saveDailyWater(dateKey, waterL) {
  await currentUserId(); // 로그인 확인
  const { error } = await supabase
    .from(TABLE)
    .upsert({ log_date: dateKey, water_l: waterL ?? null }, { onConflict: 'user_id,log_date' });
  if (error) throw error;
}

// ───────────────────────── 운동 기록 ─────────────────────────
// exercise_logs: 운동 1개 = 1줄,  exercise_sets: 세트 1개 = 1줄 (exercise_log_id 로 연결)
// user_id 는 DB가 채우므로 보내지 않는다.

const LOG_TABLE = 'exercise_logs';
const SET_TABLE = 'exercise_sets';
const LOG_BASE_COLUMNS = 'id,log_date,sort_order,category,exercise_name,duration_min,distance_km,rpe,memo';
// 17일차에 추가된 칸 (supabase/sql/exercise_logs_completed.sql 실행 전에는 DB 에 없음 → 모두 완료로 봄)
const LOG_COLUMNS = `${LOG_BASE_COLUMNS},completed`;
let logCompletedReady = null; // completed 칸이 DB 에 있는지 (null: 아직 모름)
const SET_BASE_COLUMNS = 'exercise_log_id,set_no,weight_kg,reps,completed';
// 17일차에 추가된 칸 (supabase/sql/exercise_sets_duration.sql 실행 전에는 DB 에 없음)
const SET_EXTRA_COLUMNS = 'duration_sec,is_warmup';
const SET_COLUMNS = `${SET_BASE_COLUMNS},${SET_EXTRA_COLUMNS}`;
// 추가 칸이 DB 에 있는지 (null: 아직 모름). 없다고 나오면 앱을 새로고침할 때까지 예전 칸만 쓴다.
let setExtrasReady = null;

/*
  화면에서 쓰는 운동 기록 모양 (값이 없으면 null):
  {
    id, date: '2026-12-02', sortOrder: 1,
    category: '근력' | '유산소' | '하이록스' | '기타',
    name: '스쿼트',
    durationMin: 30, distanceKm: 5,
    rpe: 7,                 // 힘든 정도 1~10 (예전 기록만. 이제 화면에서 입력·표시 안 함)
    memo: '...',
    completed: true,        // 완료 (유산소·하이록스·기타에서 씀. 근력은 세트 완료로 셈). 루틴으로 미리 만든 기록은 false
    sets: [{ setNo: 1, weightKg: 60, reps: 10, durationSec: null, completed: true, warmup: false }, ...],  // 세트 번호 순
    //   durationSec: 시간으로 하는 운동(플랭크 등)의 초, warmup: 워밍업 세트 (본 세트 수·볼륨에서 뺌)
  }
*/

function rowToExercise(row, sets) {
  return {
    id: row.id,
    date: row.log_date,
    sortOrder: num(row.sort_order),
    category: row.category,
    name: row.exercise_name ?? '',
    durationMin: num(row.duration_min),
    distanceKm: num(row.distance_km),
    rpe: num(row.rpe),
    memo: row.memo ?? '',
    completed: row.completed === false ? false : true, // 칸이 없으면(SQL 실행 전) 완료로 봄
    sets: sets ?? [],
  };
}

function rowToSet(row) {
  return {
    setNo: num(row.set_no),
    weightKg: num(row.weight_kg),
    reps: num(row.reps),
    durationSec: num(row.duration_sec),
    completed: Boolean(row.completed),
    warmup: Boolean(row.is_warmup),
  };
}

// DB 에 칸이 아직 없을 때의 오류인지
function isMissingSetColumn(error) {
  return Boolean(error) && (error.code === '42703' || error.code === 'PGRST204');
}

// 세트의 시간·워밍업 칸이 DB 에 있는지 (한 번 확인하면 기억)
export async function exerciseSetExtrasReady() {
  if (setExtrasReady !== null) return setExtrasReady;
  const { error } = await supabase.from(SET_TABLE).select(SET_EXTRA_COLUMNS).limit(1);
  if (isMissingSetColumn(error)) setExtrasReady = false;
  else if (error) throw error;
  else setExtrasReady = true;
  return setExtrasReady;
}

// 시간·워밍업 칸이 필요한 세트를 저장하려는데 DB 에 칸이 없을 때 (SQL 실행 전)
export class NeedsSetColumnsError extends Error {
  constructor() {
    super('운동 기록 새 칸이 없어요 (supabase/sql/exercise_sets_duration.sql · exercise_logs_completed.sql 실행 필요)');
    this.code = 'NEEDS_SET_COLUMNS';
  }
}

// 운동 기록 읽기: completed 칸이 없으면(SQL 실행 전) 예전 칸으로 다시
async function selectLogs(build) {
  let { data, error } = await build(logCompletedReady === false ? LOG_BASE_COLUMNS : LOG_COLUMNS);
  if (isMissingSetColumn(error)) {
    logCompletedReady = false;
    ({ data, error } = await build(LOG_BASE_COLUMNS));
  }
  return { data, error };
}

// 운동 기록의 completed 칸이 DB 에 있는지 (한 번 확인하면 기억)
export async function exerciseLogCompletedReady() {
  if (logCompletedReady !== null) return logCompletedReady;
  const { error } = await supabase.from(LOG_TABLE).select('completed').limit(1);
  if (isMissingSetColumn(error)) logCompletedReady = false;
  else if (error) throw error;
  else logCompletedReady = true;
  return logCompletedReady;
}

// 운동 줄들에 세트를 붙인다 (운동 id 로 한꺼번에 불러옴)
async function withSets(logRows) {
  if (!logRows.length) return [];
  const ids = logRows.map((r) => r.id);
  const setsById = new Map();
  const CHUNK = 200; // 주소가 너무 길어지지 않게 나눠서 요청
  for (let i = 0; i < ids.length; i += CHUNK) {
    const read = (columns) =>
      supabase
        .from(SET_TABLE)
        .select(columns)
        .in('exercise_log_id', ids.slice(i, i + CHUNK))
        .order('set_no', { ascending: true });
    let { data, error } = await read(setExtrasReady === false ? SET_BASE_COLUMNS : SET_COLUMNS);
    if (isMissingSetColumn(error)) {
      // SQL 실행 전: 예전 칸만 (시간 없음, 워밍업 아님)
      setExtrasReady = false;
      ({ data, error } = await read(SET_BASE_COLUMNS));
    }
    if (error) throw error;
    for (const row of data) {
      const list = setsById.get(row.exercise_log_id) ?? [];
      list.push(rowToSet(row));
      setsById.set(row.exercise_log_id, list);
    }
  }
  return logRows.map((r) => rowToExercise(r, setsById.get(r.id)));
}

// 기간 안의 운동 기록 + 세트 (날짜 오래된 순, 같은 날은 sort_order 순)
export async function loadExerciseLogs({ from, to } = {}) {
  const userId = await currentUserId();
  const PAGE = 1000;
  const rows = [];
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await selectLogs((columns) => {
      let query = supabase
        .from(LOG_TABLE)
        .select(columns)
        .eq('user_id', userId)
        .order('log_date', { ascending: true })
        .order('sort_order', { ascending: true })
        .order('id', { ascending: true })
        .range(start, start + PAGE - 1);
      if (from) query = query.gte('log_date', from);
      if (to) query = query.lte('log_date', to);
      return query;
    });
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return withSets(rows);
}

// 운동 기록 하나 + 세트 (없으면 null)
export async function loadExerciseLog(id) {
  const userId = await currentUserId();
  const { data, error } = await selectLogs((columns) =>
    supabase.from(LOG_TABLE).select(columns).eq('user_id', userId).eq('id', id).maybeSingle()
  );
  if (error) throw error;
  if (!data) return null;
  const [entry] = await withSets([data]);
  return entry;
}

// 같은 종목을 가장 최근에 한 기록 + 세트 (지금 수정 중인 기록은 빼고). 없으면 null.
//   운동 사전의 이름·다른 이름(aliases) 중 하나라도 같으면 같은 종목 (예: "데드리프트" 기록 → "컨벤셔널 데드리프트")
export async function loadPreviousExercise(name, { excludeId } = {}) {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return null;
  const names = sameExerciseNames(trimmed);
  const userId = await currentUserId();
  const { data, error } = await selectLogs((columns) => {
    let query = supabase
      .from(LOG_TABLE)
      .select(columns)
      .eq('user_id', userId)
      .in('exercise_name', names)
      .order('log_date', { ascending: false })
      .order('sort_order', { ascending: false })
      .order('id', { ascending: false })
      .limit(1);
    if (excludeId !== null && excludeId !== undefined) query = query.neq('id', excludeId);
    return query;
  });
  if (error) throw error;
  if (!data.length) return null;
  const [entry] = await withSets(data);
  return entry;
}

// 그날 운동 중 가장 큰 sort_order + 1 (새 운동을 목록 맨 아래에 놓기 위해)
async function nextSortOrder(userId, dateKey) {
  const { data, error } = await supabase
    .from(LOG_TABLE)
    .select('sort_order')
    .eq('user_id', userId)
    .eq('log_date', dateKey)
    .order('sort_order', { ascending: false, nullsFirst: false })
    .limit(1);
  if (error) throw error;
  const max = data.length ? num(data[0].sort_order) : null;
  return (max ?? 0) + 1;
}

// 저장: id가 있으면 수정, 없으면 새로 추가. 세트도 같이 저장한다.
// (수정할 때 세트는 모두 지우고 다시 넣는다) 저장된 운동 id 를 돌려준다.
export async function saveExerciseLog(entry) {
  const userId = await currentUserId();
  // 시간·워밍업 세트가 있으면 DB 칸이 있는지 먼저 확인 (없으면 아무것도 저장하지 않고 멈춤)
  const sets = entry.sets ?? [];
  const needsExtras = sets.some((s) => s.warmup || (s.durationSec !== null && s.durationSec !== undefined));
  if (needsExtras && !(await exerciseSetExtrasReady())) throw new NeedsSetColumnsError();
  // 미완료(false)로 저장하려면 completed 칸이 있어야 한다. 완료(기본)는 칸이 없으면 안 보냄
  const completedReady = await exerciseLogCompletedReady();
  if (entry.completed === false && !completedReady) throw new NeedsSetColumnsError();
  const row = {
    log_date: entry.date,
    category: entry.category,
    exercise_name: entry.name.trim(),
    duration_min: entry.durationMin ?? null,
    distance_km: entry.distanceKm ?? null,
    memo: entry.memo ?? '',
  };
  // 힘든 정도(RPE): 이제 입력받지 않는다. rpe 가 없으면 칸을 안 보내서 예전 값이 남는다.
  if ('rpe' in entry) row.rpe = entry.rpe ?? null;
  if (completedReady) row.completed = entry.completed !== false; // 직접 추가한 운동은 완료로 저장

  let logId = entry.id;
  if (logId !== null && logId !== undefined) {
    const { data, error } = await supabase
      .from(LOG_TABLE)
      .update(row)
      .eq('user_id', userId)
      .eq('id', logId)
      .select('id')
      .single();
    if (error) throw error;
    logId = data.id;
    const { error: delError } = await supabase.from(SET_TABLE).delete().eq('exercise_log_id', logId);
    if (delError) throw delError;
  } else {
    row.sort_order = await nextSortOrder(userId, entry.date);
    const { data, error } = await supabase.from(LOG_TABLE).insert(row).select('id').single();
    if (error) throw error;
    logId = data.id;
  }

  if (sets.length) {
    const setRows = sets.map((s, i) => ({
      exercise_log_id: logId,
      set_no: i + 1,
      weight_kg: s.weightKg ?? null,
      reps: s.reps ?? null,
      completed: Boolean(s.completed),
      // 새 칸은 필요할 때만 보낸다 (SQL 실행 전에도 보통 운동은 저장되게)
      ...(needsExtras ? { duration_sec: s.durationSec ?? null, is_warmup: Boolean(s.warmup) } : {}),
    }));
    const { error } = await supabase.from(SET_TABLE).insert(setRows);
    if (error) throw error;
  }
  return logId;
}

// 완료 체크만 바꾸기 (운동 목록의 ✓ 버튼, 유산소·하이록스·기타)
export async function setExerciseCompleted(id, completed) {
  if (!(await exerciseLogCompletedReady())) throw new NeedsSetColumnsError();
  const userId = await currentUserId();
  const { error } = await supabase
    .from(LOG_TABLE)
    .update({ completed: Boolean(completed) })
    .eq('user_id', userId)
    .eq('id', id);
  if (error) throw error;
}

// 루틴 기록 시작 전에: 워밍업·시간 세트 칸과 완료 칸이 모두 있는지
export async function routineColumnsReady() {
  const [sets, logs] = await Promise.all([exerciseSetExtrasReady(), exerciseLogCompletedReady()]);
  return sets && logs;
}

// 삭제: 세트 먼저 지우고 운동을 지운다
export async function deleteExerciseLog(id) {
  const userId = await currentUserId();
  const { error: setError } = await supabase.from(SET_TABLE).delete().eq('exercise_log_id', id);
  if (setError) throw setError;
  const { error } = await supabase.from(LOG_TABLE).delete().eq('user_id', userId).eq('id', id);
  if (error) throw error;
}

// 여러 운동 한 번에 삭제 (운동 탭 "선택"): 그 날짜(dateKey)에 있는 내 운동 중 ids 만 지운다
//   먼저 지울 운동을 확인하고 → 세트 → 운동 순서로 지운다. 지운 운동 개수를 돌려준다
export async function deleteExerciseLogs(ids, dateKey) {
  if (!ids?.length) return 0;
  const userId = await currentUserId();
  const { data, error: findError } = await supabase
    .from(LOG_TABLE)
    .select('id')
    .eq('user_id', userId)
    .eq('log_date', dateKey)
    .in('id', ids);
  if (findError) throw findError;
  const found = (data ?? []).map((r) => r.id);
  if (!found.length) return 0;
  const { error: setError } = await supabase.from(SET_TABLE).delete().in('exercise_log_id', found);
  if (setError) throw setError;
  const { error } = await supabase
    .from(LOG_TABLE)
    .delete()
    .eq('user_id', userId)
    .eq('log_date', dateKey)
    .in('id', found);
  if (error) throw error;
  return found.length;
}

// 예전에 입력한 종목 이름들 → { '근력': ['스쿼트', ...], '유산소': [...], ... } (최근에 한 것부터)
export async function loadExerciseNames() {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from(LOG_TABLE)
    .select('category,exercise_name')
    .eq('user_id', userId)
    .order('log_date', { ascending: false })
    .order('id', { ascending: false })
    .limit(1000);
  if (error) throw error;

  const byCategory = {};
  const seen = new Set();
  for (const row of data) {
    const name = (row.exercise_name ?? '').trim();
    const key = `${row.category}|${name}`;
    if (!name || seen.has(key)) continue;
    seen.add(key);
    (byCategory[row.category] ??= []).push(name);
  }
  return byCategory;
}

// ───────────────────────── 프로필 (profiles) ─────────────────────────
// 1인 1줄. id = 로그인한 사용자 id. 저장은 upsert(있으면 덮어쓰기).

const PROFILE_TABLE = 'profiles';
const PROFILE_BASE_COLUMNS =
  'id,nickname,sex,birth_year,height_cm,start_weight,goal_weight,activity_level,mode,glp1_drug,glp1_start_date';
export const KOREAN_PREF_DEFAULT = '보통';
const KOREAN_PREFS = ['낮음', '보통', '높음'];
// 유제품 (20일차): 우유 빼기(기본) / 모두 먹어요 / 유제품 모두 빼기 → 식단 추천에 씀
export const DAIRY_PREF_DEFAULT = '우유 빼기';
export const DAIRY_PREFS = ['우유 빼기', '모두 먹어요', '유제품 모두 빼기'];
export const WORKOUT_PLACES = ['헬스장', '집(맨몸)', '집(덤벨)'];
// 예전 값 '집' (profiles_workout_place_home.sql 실행 전) → '집(덤벨)'
const placeOf = (v) => (v === '집' ? '집(덤벨)' : v);
export const WORKOUT_LEVELS = ['초급', '중급', '상급'];
export const WORKOUT_DAYS = [2, 3, 4, 5, 6];
export const WORKOUT_DEFAULTS = { workoutPlace: '헬스장', workoutLevel: '초급', workoutDays: 3 };
// 루틴 스타일 (18일차): 화면 값 '자동' | '기본' | '여성'. DB 에는 자동 = null (성별 '여' 면 여성 루틴)
export const ROUTINE_STYLES = ['자동', '기본', '여성'];
const styleToDb = (v) => (v === '기본' || v === '여성' ? v : null);
const styleFromDb = (v) => (v === '기본' || v === '여성' ? v : '자동');
// 분할 (33일차): 화면 값 '자동' | '무분할' | '2분할' ~ '5분할'. DB 에는 자동 = null (주 횟수에 맞춰 추천)
export const WORKOUT_SPLITS = ['자동', '무분할', '2분할', '3분할', '4분할', '5분할', '나만의 분할'];
const splitToDb = (v) => (WORKOUT_SPLITS.includes(v) && v !== '자동' ? v : null);
const splitFromDb = (v) => (WORKOUT_SPLITS.includes(v) && v !== '자동' ? v : '자동');
// 하루 운동 시간 (33일차): 화면 0 = 제한 없음 (DB null), 30~180분
export const WORKOUT_MINUTES = [0, 30, 45, 60, 90, 120];
const minutesToDb = (v) => (v ? v : null);
// 나만의 분할 (33일차): [{ blocks: ['등', '팔'] }, ...] (DB jsonb 같은 모양). 부위 이름 검사는 lib/routine-builder 의 cleanCustomSplit
const CUSTOM_BLOCK_NAMES = ['가슴', '등', '하체', '둔근', '어깨', '팔', '복근'];
const isCustomSplit = (v) =>
  Array.isArray(v) &&
  v.length <= 7 &&
  v.every((d) => Array.isArray(d?.blocks) && d.blocks.length > 0 && d.blocks.every((b) => CUSTOM_BLOCK_NAMES.includes(b)));
const customSplitFromDb = (v) => (isCustomSplit(v) ? v.map((d) => ({ blocks: [...d.blocks] })) : []);
// 주사 주기 (21일차): 마지막 맞은 날(비어 있어도 됨) + 주기(일, 기본 7)
const INJECTION_INTERVAL_DEFAULT = 7;
const isInterval = (v) => Number.isInteger(v) && v >= 1 && v <= 90;
// 지난 주기 (22일차): 화면 [{ start, intervalDays }] ↔ DB jsonb [{ start, interval_days }]
const periodsToDb = (list) => list.map((p) => ({ start: p.start, interval_days: p.intervalDays }));
const periodsFromDb = (v) =>
  Array.isArray(v)
    ? v
        .map((p) => ({ start: p?.start, intervalDays: num(p?.interval_days) }))
        .filter((p) => isDateKey(p.start) && isInterval(p.intervalDays))
    : [];
const isPeriodList = (v) => Array.isArray(v) && v.every((p) => isDateKey(p?.start) && isInterval(p?.intervalDays));
// 지난 주기를 보낼 때 함께 저장해야 하는 칸 (하나라도 못 쓰면 셋 다 빼서 일부만 바뀌지 않게)
const INJECTION_GROUP = ['injection_base_date', 'injection_interval_days', 'injection_periods'];

// 나중에 추가된 칸 (SQL 을 실행하기 전에는 DB 에 없을 수 있음)
//   column: DB 칸, key: 화면 이름, ok: 저장할 수 있는 값
const OPTIONAL_PROFILE_FIELDS = [
  { column: 'korean_pref', key: 'koreanPref', ok: KOREAN_PREFS, sql: 'profiles_korean_pref.sql' },
  { column: 'workout_place', key: 'workoutPlace', ok: WORKOUT_PLACES, sql: 'profiles_workout.sql' },
  { column: 'workout_level', key: 'workoutLevel', ok: WORKOUT_LEVELS, sql: 'profiles_workout.sql' },
  { column: 'workout_days', key: 'workoutDays', ok: WORKOUT_DAYS, sql: 'profiles_workout.sql' },
  { column: 'routine_style', key: 'routineStyle', ok: ROUTINE_STYLES, sql: 'profiles_routine_style.sql', toDb: styleToDb },
  { column: 'workout_split', key: 'workoutSplit', ok: WORKOUT_SPLITS, sql: 'profiles_workout_split.sql', toDb: splitToDb },
  { column: 'workout_custom_split', key: 'workoutCustomSplit', valid: isCustomSplit, sql: 'profiles_workout_split.sql' },
  { column: 'workout_minutes', key: 'workoutMinutes', ok: WORKOUT_MINUTES, sql: 'profiles_workout_split.sql', toDb: minutesToDb },
  { column: 'dairy_pref', key: 'dairyPref', ok: DAIRY_PREFS, sql: 'profiles_dairy_pref.sql' },
  // valid: 저장할 수 있는 값인지 (ok 목록 대신). 마지막 맞은 날은 비우기(null)도 저장
  { column: 'injection_base_date', key: 'injectionBaseDate', valid: (v) => v === null || isDateKey(v), sql: 'profiles_injection.sql' },
  { column: 'injection_interval_days', key: 'injectionIntervalDays', valid: isInterval, sql: 'profiles_injection.sql' },
  // 지난 주기 목록 (22일차). 목록일 때만 보냄 (처음 설정 화면은 안 보냄)
  { column: 'injection_periods', key: 'injectionPeriods', valid: isPeriodList, sql: 'profiles_injection_periods.sql', toDb: periodsToDb },
  // 물 섭취량 안내 (켜기/끄기, 기본 켜짐)
  { column: 'water_guide', key: 'waterGuide', valid: (v) => typeof v === 'boolean', sql: 'profiles_water_guide.sql' },
];
// 불러올 때만 읽는 칸 (saveProfile 은 보내지도 읽지도 않음 → 내 정보 저장이 이 칸을 덮어쓰지 않게)
//   gym_missing_equipment: 내 헬스장에 없는 기구 코드 목록 (22일차, profiles_gym_equipment.sql). 저장은 saveGymMissingEquipment
const LOAD_ONLY_COLUMNS = ['gym_missing_equipment'];
const equipmentListFromDb = (v) => (Array.isArray(v) ? [...new Set(v.filter((c) => typeof c === 'string'))] : []);

const canSave = (f, v) => (f.valid ? f.valid(v) : f.ok.includes(v));
const columnsWith = (optional) => [PROFILE_BASE_COLUMNS, ...optional].join(',');

/*
  화면에서 쓰는 프로필 모양:
  {
    nickname, sex: '남' | '여', birthYear: 1985, heightCm: 170,
    startWeightKg: 80, goalWeightKg: 70,
    activityLevel: '낮음' | '보통' | '높음' | '매우 높음',
    mode: '기본' | 'GLP-1' | '유지기',
    glp1Drug: '마운자로' | ... | null, glp1StartDate: 'YYYY-MM-DD' | null,
    koreanPref: '낮음' | '보통' | '높음',   // 식단 추천의 한식 비중 (16일차 2부, 기본 '보통')
    workoutPlace: '헬스장' | '집(맨몸)' | '집(덤벨)', workoutLevel: '초급' | '중급' | '상급', workoutDays: 2~6,  // 운동 추천 (17일차)
    routineStyle: '자동' | '기본' | '여성',  // 루틴 스타일 (18일차, DB 는 자동 = null)
    workoutSplit: '자동' | '무분할' | '2분할' | '3분할' | '4분할' | '5분할' | '나만의 분할',  // 분할 (33일차, DB 는 자동 = null)
    workoutCustomSplit: [{ blocks: ['등', '팔'] }, ...],  // 나만의 분할 (33일차, 기본 [])
    workoutMinutes: 0 | 30 | 45 | 60 | 90 | 120,  // 하루 운동 시간 (33일차, 0 = 제한 없음 = DB null)
    dairyPref: '우유 빼기' | '모두 먹어요' | '유제품 모두 빼기',  // 식단 추천 유제품 (20일차, 기본 '우유 빼기')
    injectionBaseDate: 'YYYY-MM-DD' | null, injectionIntervalDays: 1~90,  // 주사 주기 (21일차, 기본 7)
    injectionPeriods: [{ start: 'YYYY-MM-DD', intervalDays: 7 }, ...],  // 지난 주기 (22일차, 기본 [])
    waterGuide: true | false,                // 물 섭취량 안내 (기본 켜짐. 끄면 최소량·진행 막대·물 알림 숨김)
    gymMissingEquipment: ['trap_bar', ...],  // 내 헬스장에 없는 기구 코드 (22일차, 기본 []). loadProfile 만 채운다
    unsavedFields: ['koreanPref', ...],     // (저장할 때만) DB 에 칸이 아직 없어 저장 못 한 설정
    koreanPrefUnsaved: true,                // (저장할 때만) 위 목록에 koreanPref 가 있을 때
  }
*/

// DB 에 칸이 아직 없을 때의 오류인지 (SQL 을 실행하기 전에도 앱이 멈추지 않게 그 칸을 빼고 다시 시도한다)
function isMissingColumn(error) {
  if (!error) return false;
  return error.code === '42703' || error.code === 'PGRST204';
}
// 오류 문구에 나온 칸 이름 → 그 칸만 빼기. 어느 칸인지 모르면 나중에 추가된 칸을 모두 뺀다.
function withoutMissing(optional, error) {
  const named = optional.filter((c) => (error.message ?? '').includes(c));
  return named.length ? optional.filter((c) => !named.includes(c)) : [];
}

function rowToProfile(row) {
  return {
    koreanPref: KOREAN_PREFS.includes(row.korean_pref) ? row.korean_pref : KOREAN_PREF_DEFAULT,
    workoutPlace: WORKOUT_PLACES.includes(placeOf(row.workout_place)) ? placeOf(row.workout_place) : WORKOUT_DEFAULTS.workoutPlace,
    workoutLevel: WORKOUT_LEVELS.includes(row.workout_level) ? row.workout_level : WORKOUT_DEFAULTS.workoutLevel,
    workoutDays: WORKOUT_DAYS.includes(num(row.workout_days)) ? num(row.workout_days) : WORKOUT_DEFAULTS.workoutDays,
    routineStyle: styleFromDb(row.routine_style),
    workoutSplit: splitFromDb(row.workout_split),
    workoutCustomSplit: customSplitFromDb(row.workout_custom_split),
    workoutMinutes: WORKOUT_MINUTES.includes(num(row.workout_minutes)) ? num(row.workout_minutes) : 0,
    dairyPref: DAIRY_PREFS.includes(row.dairy_pref) ? row.dairy_pref : DAIRY_PREF_DEFAULT,
    injectionBaseDate: isDateKey(row.injection_base_date) ? row.injection_base_date : null,
    injectionIntervalDays: isInterval(num(row.injection_interval_days))
      ? num(row.injection_interval_days)
      : INJECTION_INTERVAL_DEFAULT,
    injectionPeriods: periodsFromDb(row.injection_periods),
    waterGuide: typeof row.water_guide === 'boolean' ? row.water_guide : true,
    nickname: row.nickname ?? '',
    sex: row.sex ?? null,
    birthYear: num(row.birth_year),
    heightCm: num(row.height_cm),
    startWeightKg: num(row.start_weight),
    goalWeightKg: num(row.goal_weight),
    activityLevel: row.activity_level ?? null,
    mode: row.mode ?? null,
    glp1Drug: row.glp1_drug ?? null,
    glp1StartDate: row.glp1_start_date ?? null,
  };
}

// 내 프로필 (없으면 null)
export async function loadProfile() {
  const userId = await currentUserId();
  const read = (columns) => supabase.from(PROFILE_TABLE).select(columns).eq('id', userId).maybeSingle();
  let optional = [...OPTIONAL_PROFILE_FIELDS.map((f) => f.column), ...LOAD_ONLY_COLUMNS];
  let { data, error } = await read(columnsWith(optional));
  // 칸이 아직 없으면 그 칸을 빼고 다시 (없는 칸은 기본값)
  while (isMissingColumn(error) && optional.length) {
    optional = withoutMissing(optional, error);
    ({ data, error } = await read(columnsWith(optional)));
  }
  if (error) throw error;
  // 내 헬스장 기구는 불러올 때만 (칸이 아직 없으면 [] = 모두 있음).
  // 저장 결과(saveProfile)에는 없음 → lib/profile.js 가 화면에 있던 값을 그대로 둔다
  return data ? { ...rowToProfile(data), gymMissingEquipment: equipmentListFromDb(data.gym_missing_equipment) } : null;
}

// 내 프로필 저장 (있으면 덮어쓰기). 저장된 프로필을 돌려준다.
export async function saveProfile(profile) {
  const userId = await currentUserId();
  const row = {
    id: userId,
    nickname: profile.nickname,
    sex: profile.sex,
    birth_year: profile.birthYear,
    height_cm: profile.heightCm,
    start_weight: profile.startWeightKg,
    goal_weight: profile.goalWeightKg,
    activity_level: profile.activityLevel,
    mode: profile.mode,
    glp1_drug: profile.glp1Drug ?? null,
    glp1_start_date: profile.glp1StartDate ?? null,
  };
  // 한식 비중·운동 설정은 고른 경우에만 보낸다 (처음 설정 화면은 안 보냄 → DB 기본값, 이미 있으면 그대로)
  for (const f of OPTIONAL_PROFILE_FIELDS) {
    if (canSave(f, profile[f.key])) row[f.column] = f.toDb ? f.toDb(profile[f.key]) : profile[f.key];
  }

  const write = (r, columns) =>
    supabase.from(PROFILE_TABLE).upsert(r, { onConflict: 'id' }).select(columns).single();
  let optional = OPTIONAL_PROFILE_FIELDS.map((f) => f.column);
  // 지난 주기를 보낼 때 그 칸을 못 쓰면 (profiles_injection_periods.sql 실행 전) 마지막 맞은 날·주기도 같이 뺀다
  // → 셋은 한 줄 저장(upsert 한 번)으로 같이 바뀌거나 같이 안 바뀐다
  const together = (cols) =>
    'injection_periods' in row && !cols.includes('injection_periods')
      ? cols.filter((c) => !INJECTION_GROUP.includes(c))
      : cols;
  const send = () => Object.fromEntries(Object.entries(row).filter(([c]) => !OPTIONAL_PROFILE_FIELDS.some((f) => f.column === c) || optional.includes(c)));
  let { data, error } = await write(send(), columnsWith(optional));
  // DB 에 칸이 아직 없음 → 그 칸을 빼고 나머지만 저장. 고른 값은 화면에만 남긴다
  while (isMissingColumn(error) && optional.length) {
    optional = together(withoutMissing(optional, error));
    ({ data, error } = await write(send(), columnsWith(optional)));
  }
  // 값 제한(check)에 막힘: 집(맨몸)·집(덤벨)을 profiles_workout_place_home.sql 실행 전에 고른 경우 → 장소만 빼고 저장
  //   주 5·6회를 profiles_workout_days56.sql 실행 전에 고른 경우도 같음 → 주 횟수만 빼고 저장
  const CHECKED = [
    { column: 'workout_place', key: 'workoutPlace' },
    { column: 'workout_days', key: 'workoutDays' },
    { column: 'routine_style', key: 'routineStyle' },
    { column: 'workout_split', key: 'workoutSplit' },
    { column: 'workout_minutes', key: 'workoutMinutes' },
    { column: 'dairy_pref', key: 'dairyPref' },
    { column: 'injection_interval_days', key: 'injectionIntervalDays' },
  ];
  const rejected = [];
  let body = send();
  for (let tries = 0; error?.code === '23514' && tries < CHECKED.length; tries++) {
    const hit = CHECKED.find((c) => (error.message ?? '').includes(c.column) && c.column in body);
    if (!hit) break;
    // 주기가 막혔는데 지난 주기도 보내는 중이면 마지막 맞은 날·지난 주기도 같이 뺀다 (일부만 바뀌지 않게)
    const drop =
      hit.column === 'injection_interval_days' && 'injection_periods' in body
        ? OPTIONAL_PROFILE_FIELDS.filter((f) => INJECTION_GROUP.includes(f.column) && f.column in body)
        : [hit];
    rejected.push(...drop);
    body = Object.fromEntries(Object.entries(body).filter(([c]) => !drop.some((d) => d.column === c)));
    ({ data, error } = await write(body, columnsWith(optional)));
  }
  if (error) throw error;
  const saved = rowToProfile(data);
  for (const c of rejected) {
    saved[c.key] = profile[c.key];
    saved.unsavedFields = [...(saved.unsavedFields ?? []), c.key];
  }
  const unsaved = OPTIONAL_PROFILE_FIELDS.filter((f) => f.column in row && !optional.includes(f.column));
  if (!unsaved.length) return saved;
  for (const f of unsaved) saved[f.key] = profile[f.key]; // 고른 값은 화면에 남김 (루틴 스타일은 DB 값이 아닌 화면 값)
  saved.unsavedFields = [...new Set([...(saved.unsavedFields ?? []), ...unsaved.map((f) => f.key)])];
  if (saved.unsavedFields.includes('koreanPref')) saved.koreanPrefUnsaved = true;
  return saved;
}

// 내 헬스장에 없는 기구 코드 목록 저장 (22일차). 이 칸만 바꾼다. 저장된 목록을 돌려준다.
//   DB 에 칸이 아직 없으면 (profiles_gym_equipment.sql 실행 전) error.missingColumn = true 로 던진다
export async function saveGymMissingEquipment(codes) {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from(PROFILE_TABLE)
    .update({ gym_missing_equipment: equipmentListFromDb(codes) })
    .eq('id', userId)
    .select('gym_missing_equipment')
    .single();
  if (error) {
    if (isMissingColumn(error)) error.missingColumn = true;
    throw error;
  }
  return equipmentListFromDb(data.gym_missing_equipment);
}

// 가장 최근에 적은 체중 → { date, weightKg } (없으면 null)
export async function loadLatestWeight() {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from(TABLE)
    .select('log_date,weight')
    .eq('user_id', userId)
    .not('weight', 'is', null)
    .order('log_date', { ascending: false })
    .limit(1);
  if (error) throw error;
  return data.length ? { date: data[0].log_date, weightKg: num(data[0].weight) } : null;
}

// ───────────────────────── 식사 기록 (meal_logs) ─────────────────────────
// 음식 1개 = 1줄. user_id 는 DB가 채우므로 보내지 않는다.

const MEAL_TABLE = 'meal_logs';
const MEAL_COLUMNS =
  'id,log_date,meal_type,food_name,amount_text,kcal,protein_g,carbs_g,fat_g,memo,food_id,amount_g';

/*
  화면에서 쓰는 식사 기록 모양 (값이 없으면 null):
  {
    id, date: '2026-12-02', mealType: '아침' | '점심' | '저녁' | '간식',
    foodName: '현미밥', amountText: '1공기',
    kcal: 300, proteinG: 6, carbsG: 65, fatG: 2,
    memo: '...',
    foodId: '12345' | null,   // 음식 검색으로 고른 경우 foods.id
    amountG: 210 | null,      // 먹은 양 (g 또는 ml)
  }
*/

function rowToMeal(row) {
  return {
    id: row.id,
    date: row.log_date,
    mealType: row.meal_type,
    foodName: row.food_name ?? '',
    amountText: row.amount_text ?? '',
    kcal: num(row.kcal),
    proteinG: num(row.protein_g),
    carbsG: num(row.carbs_g),
    fatG: num(row.fat_g),
    memo: row.memo ?? '',
    foodId: row.food_id ?? null,
    amountG: num(row.amount_g),
  };
}

function mealToRow(m) {
  return {
    log_date: m.date,
    meal_type: m.mealType,
    food_name: m.foodName.trim(),
    amount_text: (m.amountText ?? '').trim(),
    kcal: m.kcal ?? null,
    protein_g: m.proteinG ?? null,
    carbs_g: m.carbsG ?? null,
    fat_g: m.fatG ?? null,
    memo: (m.memo ?? '').trim(),
    food_id: m.foodId !== null && m.foodId !== undefined ? String(m.foodId) : null,
    amount_g: m.amountG ?? null,
  };
}

// 기간 안의 식사 기록 (날짜 오래된 순, 같은 날은 입력한 순). mealType 을 주면 그 끼니만.
export async function loadMeals({ from, to, mealType } = {}) {
  const userId = await currentUserId();
  const PAGE = 1000;
  const meals = [];
  for (let start = 0; ; start += PAGE) {
    let query = supabase
      .from(MEAL_TABLE)
      .select(MEAL_COLUMNS)
      .eq('user_id', userId)
      .order('log_date', { ascending: true })
      .order('id', { ascending: true })
      .range(start, start + PAGE - 1);
    if (from) query = query.gte('log_date', from);
    if (to) query = query.lte('log_date', to);
    if (mealType) query = query.eq('meal_type', mealType);
    const { data, error } = await query;
    if (error) throw error;
    meals.push(...data.map(rowToMeal));
    if (data.length < PAGE) break;
  }
  return meals;
}

// 식사 기록 한 줄 (없으면 null)
export async function loadMeal(id) {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from(MEAL_TABLE)
    .select(MEAL_COLUMNS)
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data ? rowToMeal(data) : null;
}

// 저장: id가 있으면 수정, 없으면 새로 추가. 저장된 id 를 돌려준다.
export async function saveMeal(meal) {
  const userId = await currentUserId();
  const row = mealToRow(meal);
  const query =
    meal.id !== null && meal.id !== undefined
      ? supabase.from(MEAL_TABLE).update(row).eq('user_id', userId).eq('id', meal.id)
      : supabase.from(MEAL_TABLE).insert(row);
  const { data, error } = await query.select('id').single();
  if (error) throw error;
  return data.id;
}

// 여러 개 한 번에 추가 (어제 끼니 복사 등)
export async function addMeals(meals) {
  if (!meals.length) return;
  await currentUserId();
  const { error } = await supabase.from(MEAL_TABLE).insert(meals.map(mealToRow));
  if (error) throw error;
}

// 삭제
export async function deleteMeal(id) {
  const userId = await currentUserId();
  const { error } = await supabase.from(MEAL_TABLE).delete().eq('user_id', userId).eq('id', id);
  if (error) throw error;
}

// 최근 먹은 음식 (이름+양 기준 중복 제거, 최근 순)
// → [{ foodName, amountText, kcal, proteinG, carbsG, fatG, foodId, amountG }]
export async function loadRecentFoods(limit = 15) {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from(MEAL_TABLE)
    .select(MEAL_COLUMNS)
    .eq('user_id', userId)
    .order('log_date', { ascending: false })
    .order('id', { ascending: false })
    .limit(500);
  if (error) throw error;

  const seen = new Set();
  const foods = [];
  for (const row of data) {
    const m = rowToMeal(row);
    const name = m.foodName.trim();
    const key = `${name.toLowerCase()}|${m.amountText.trim().toLowerCase()}`;
    if (!name || seen.has(key)) continue;
    seen.add(key);
    foods.push({
      foodName: name,
      amountText: m.amountText.trim(),
      kcal: m.kcal,
      proteinG: m.proteinG,
      carbsG: m.carbsG,
      fatG: m.fatG,
      foodId: m.foodId,
      amountG: m.amountG,
    });
    if (foods.length >= limit) break;
  }
  return foods;
}

// ───────────────────────── AI 코치 지난 코멘트 (ai_coach_logs, 읽기 전용) ─────────────────────────
// 추가는 Edge Function(ai-coach)만 한다. 앱에서는 보기만 한다 (수정·삭제 없음).

/*
  화면에서 쓰는 코멘트 모양:
  { id, date: '2026-12-03' (한국 날짜), createdAt: '2026-12-03T12:34:56+00:00', comment: '...' }
*/

// 최신순으로 offset 번째부터 limit 개
export async function loadCoachLogs({ offset = 0, limit = 30 } = {}) {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('ai_coach_logs')
    .select('id,coach_date,created_at,comment')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    date: row.coach_date,
    createdAt: row.created_at,
    comment: row.comment ?? '',
  }));
}

// ───────────────────────── 음식 검색 (foods, 읽기 전용) ─────────────────────────
// 식약처 식품영양성분 DB. 영양값은 100g(또는 100ml) 기준.
// foods 한 테이블에 세 종류가 같이 있다:
//   일반 음식(brand 없음) · 프랜차이즈(brand 있음) · 가공식품(source = '가공식품', brand = 제조사)
// 검색 결과는 출처와 상관없이 같은 모양으로 맞춘다 (lib/food-nutrition.js 맨 위 설명).

const FOOD_TABLE = 'foods';
const PROCESSED_SOURCE = '가공식품';
const FOOD_COLUMNS =
  'id,name,brand,category,source,basis_unit,kcal_100,protein_100,carbs_100,fat_100,serving_amount,serving_unit';

function foodKind(row) {
  if (row.source === PROCESSED_SOURCE) return 'processed';
  return row.brand ? 'franchise' : 'general';
}

function rowToFood(row) {
  const servingAmount = num(row.serving_amount);
  return {
    source: 'mfds',
    kind: foodKind(row),
    id: String(row.id),
    name: row.name ?? '',
    brand: row.brand || null,
    category: row.category ?? null,
    sourceName: row.source ?? null,
    basisUnit: row.basis_unit === 'ml' ? 'ml' : 'g',
    per100: {
      kcal: num(row.kcal_100),
      proteinG: num(row.protein_100),
      carbsG: num(row.carbs_100),
      fatG: num(row.fat_100),
    },
    serving: servingAmount !== null ? { amount: servingAmount, unit: row.serving_unit ?? null } : null,
  };
}

// 검색어 안의 %, _ 는 글자 그대로 찾도록 바꾼다 (ilike 에서 특별한 뜻이 있음)
function escapeLike(text) {
  return text.replace(/[\%_]/g, (c) => `\${c}`);
}

// 식약처 DB 에서 후보 가져오기 (정렬은 lib/food-nutrition 의 sortFoodResults 가 한다)
//   - 일반 음식: 검색어로 시작하는 것 / 검색어가 들어간 것
//   - 프랜차이즈: 검색어가 들어간 것
//   - 가공식품: 검색어로 시작하는 것 / 검색어가 들어간 것 (33만 건이라 "시작하는 것"을 따로 꼭 가져온다)
//   - 종류별로 나눠 가져와서 개수 많은 가공식품에 다른 음식이 밀려 빠지지 않게 한다
async function searchMfdsFoods(query) {
  const q = escapeLike(query);
  const base = () => supabase.from(FOOD_TABLE).select(FOOD_COLUMNS);
  const notProcessed = () => base().neq('source', PROCESSED_SOURCE);
  const processed = () => base().eq('source', PROCESSED_SOURCE);
  const results = await Promise.all([
    notProcessed().is('brand', null).ilike('name', `${q}%`).limit(60),
    notProcessed().is('brand', null).ilike('name', `%${q}%`).limit(120),
    notProcessed().not('brand', 'is', null).ilike('name', `%${q}%`).limit(60),
    processed().ilike('name', `${q}%`).limit(40),
    processed().ilike('name', `%${q}%`).limit(60),
  ]);
  const seen = new Set();
  const foods = [];
  for (const { data, error } of results) {
    if (error) throw error;
    for (const row of data) {
      const food = rowToFood(row);
      if (seen.has(food.id)) continue;
      seen.add(food.id);
      foods.push(food);
    }
  }
  return foods;
}

// 음식 검색: 같은 모양의 결과를 정렬해서 최대 limit 개
export async function searchFoods(query, { limit = 30 } = {}) {
  const q = (query ?? '').trim();
  if (!q) return [];
  const foods = await searchMfdsFoods(q);
  // 정렬 → 같은 제품(공장만 다른 것 등) 하나로 → 최대 limit 개
  return dedupeFoodResults(sortFoodResults(foods, q)).slice(0, limit);
}
