// 매일 기록을 저장하고 불러오는 곳.
// 이제 휴대폰 안이 아니라 Supabase의 daily_logs 표에 저장한다.
// 화면 코드는 loadDailyRecord / saveDailyRecord 이름과 아래 "기록 모양"만 알면 된다.
// (DB 칸 이름 ↔ 화면에서 쓰는 이름 바꾸기는 이 파일 안에서만 한다)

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
    condition: 7,             // 1~10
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
function recordToRow(dateKey, record) {
  const sideEffects = record.sideEffects ?? {};
  return {
    log_date: dateKey,
    weight: record.weightKg ?? null,
    appetite_score: record.appetite ?? null,
    ...Object.fromEntries(SIDE_EFFECT_KEYS.map((k) => [k, sideEffects[k] ?? null])),
    water_l: record.waterL ?? null,
    protein_g: record.proteinG ?? null,
    sleep_hours: record.sleepHours ?? null,
    condition_score: record.condition ?? null,
    injection_day: Boolean(record.injection),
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
