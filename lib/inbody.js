// 인바디 기록 (25일차): 숫자 저장·불러오기 + 결과지 사진을 AI 로 읽기.
// 결과지 사진은 저장하지 않는다 (Edge Function inbody-photo 가 읽기만 하고 버림).
// AI 가 읽은 숫자는 사용자가 확인·수정한 뒤에만 저장한다. 판정 문구 없음 (숫자만).

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { supabase } from './supabase';

// 칸 정보: key(앱) · col(DB) · label · unit · decimals · min · max
export const INBODY_FIELDS = [
  { key: 'weightKg', col: 'weight_kg', label: '체중', unit: 'kg', decimals: 1, min: 20, max: 300 },
  { key: 'skeletalMuscleKg', col: 'skeletal_muscle_kg', label: '골격근량', unit: 'kg', decimals: 1, min: 5, max: 100 },
  { key: 'bodyFatKg', col: 'body_fat_kg', label: '체지방량', unit: 'kg', decimals: 1, min: 1, max: 200 },
  { key: 'bodyFatPct', col: 'body_fat_pct', label: '체지방률', unit: '%', decimals: 1, min: 2, max: 75 },
  { key: 'bmi', col: 'bmi', label: 'BMI', unit: '', decimals: 1, min: 10, max: 80 },
  { key: 'bmrKcal', col: 'bmr_kcal', label: '기초대사량', unit: 'kcal', decimals: 0, min: 500, max: 4000 },
  { key: 'visceralFatLevel', col: 'visceral_fat_level', label: '내장지방레벨', unit: '', decimals: 0, min: 1, max: 30 },
  { key: 'inbodyScore', col: 'inbody_score', label: '인바디 점수', unit: '점', decimals: 0, min: 0, max: 110 },
];
// 그래프로 보는 칸
export const CHART_KEYS = ['weightKg', 'skeletalMuscleKg', 'bodyFatKg', 'bodyFatPct'];
export const fieldOf = (key) => INBODY_FIELDS.find((f) => f.key === key);

const COLUMNS = ['id', 'measured_date', 'source', 'memo', ...INBODY_FIELDS.map((f) => f.col)].join(', ');

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

function toRecord(row) {
  const r = { id: row.id, date: row.measured_date, source: row.source, memo: row.memo ?? '' };
  for (const f of INBODY_FIELDS) r[f.key] = num(row[f.col]);
  return r;
}

// 전체 기록 (날짜 오래된 순)
export async function loadInbodyRecords() {
  const { data, error } = await supabase
    .from('inbody_records')
    .select(COLUMNS)
    .order('measured_date', { ascending: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(toRecord);
}

export async function loadInbodyRecord(id) {
  const { data, error } = await supabase.from('inbody_records').select(COLUMNS).eq('id', id).single();
  if (error) throw error;
  return toRecord(data);
}

// 저장: id 가 있으면 수정, 없으면 추가. record = { id?, date, source, memo, ...숫자 칸 }
export async function saveInbodyRecord(record) {
  const row = { measured_date: record.date, source: record.source ?? 'manual', memo: record.memo ?? '' };
  for (const f of INBODY_FIELDS) row[f.col] = record[f.key] ?? null;
  if (record.id) {
    row.updated_at = new Date().toISOString();
    const { error } = await supabase.from('inbody_records').update(row).eq('id', record.id);
    if (error) throw new Error('저장하지 못했어요. 인터넷 연결을 확인해 주세요.');
    return record.id;
  }
  const { data, error } = await supabase.from('inbody_records').insert(row).select('id').single();
  if (error) throw new Error('저장하지 못했어요. 인터넷 연결을 확인해 주세요.');
  return data.id;
}

export async function deleteInbodyRecord(id) {
  const { error } = await supabase.from('inbody_records').delete().eq('id', id);
  if (error) throw new Error('지우지 못했어요.');
}

// 칸 하나 확인 → 안내 문구 | null (빈칸은 괜찮음)
export function checkField(f, value) {
  if (value === null) return null;
  if (value < f.min || value > f.max) return `${f.label}은(는) ${f.min}~${f.max}${f.unit} 사이로 적어 주세요.`;
  return null;
}

// ───────── 결과지 사진 읽기 ─────────

const MAX_SIDE = 1600; // 작은 글씨를 읽어야 해서 음식 사진(1024)보다 크게
const JPEG_QUALITY = 0.8;

export async function shrinkSheet({ uri, width, height }) {
  const context = ImageManipulator.manipulate(uri);
  const longSide = Math.max(width ?? 0, height ?? 0);
  if (longSide > MAX_SIDE) context.resize((width ?? 0) >= (height ?? 0) ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true });
  return saved.base64;
}

async function errorMessage(error) {
  try {
    const body = await error.context.json();
    if (body?.error) return { message: body.error, remaining: body.remaining ?? null };
  } catch {
    // 응답이 없거나 JSON 이 아님
  }
  // 서버가 JSON 이 아닌 답을 줌: 404 = 함수가 아직 배포 안 됨(이름 확인), 401 = Verify JWT 가 켜져 있음
  const status = error?.context?.status;
  if (status === 404) return { message: '결과지 읽기 기능이 아직 서버에 없어요. (inbody-photo 배포 확인)', remaining: null };
  if (status === 401) return { message: '결과지 읽기 서버 설정을 확인해 주세요. (Verify JWT 끄기)', remaining: null };
  return {
    message: `결과지 읽기 서버에 연결하지 못했어요.${status ? ` (코드 ${status})` : ' 인터넷 연결을 확인해 주세요.'}`,
    remaining: null,
  };
}

async function callInbodyPhoto(body) {
  const { data, error } = await supabase.functions.invoke('inbody-photo', { body });
  if (error) {
    const { message, remaining } = await errorMessage(error);
    const e = new Error(message);
    e.remaining = remaining;
    throw e;
  }
  return data;
}

// 오늘 남은 횟수 → { remaining, limit }
export function fetchInbodyStatus() {
  return callInbodyPhoto({ mode: 'status' });
}

// 결과지 읽기 → { values: { weight_kg, ... }, measured_date, reason, remaining, limit }
//   → 앱 모양 { values: { weightKg, ... }, date, reason, remaining, limit, found(읽은 칸 수) }
export async function analyzeInbodySheet(base64) {
  const data = await callInbodyPhoto({ mode: 'analyze', image: base64 });
  const values = {};
  let found = 0;
  for (const f of INBODY_FIELDS) {
    const v = data?.values?.[f.col];
    values[f.key] = typeof v === 'number' ? v : null;
    if (values[f.key] !== null) found += 1;
  }
  return { values, date: data?.measured_date ?? null, reason: data?.reason ?? '', remaining: data?.remaining, limit: data?.limit, found };
}
