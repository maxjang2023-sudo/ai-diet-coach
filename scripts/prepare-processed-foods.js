// 받은 가공식품 원본(data/processed_raw/page-*.json)을 foods 테이블 모양으로 정리 (DB 에 쓰지 않음)
//
// 실행: node scripts/prepare-processed-foods.js
//
// 결과: data/processed_raw/_processed.json (정리된 줄 배열) + 화면에 요약
// 규칙:
//   - 칼로리(enerc) 없는 줄, 100g당 1,000kcal 초과(원본 오류) 줄 제외, 숫자는 숫자로 변환 (빈칸 → null)
//   - 같은 식품명+제조사(brand)는 1개만: 데이터생성일자(crtYmd)가 최신인 것
//     (제조사는 (주) ㈜ 주식회사 (유) 띄어쓰기를 빼고 비교)
//   - id=식품코드, name=식품명, brand=제조사명 → 유통업체명 → 수입업체명 → 없으면 null
//   - category=식품대분류명(foodLv3Nm), source='가공식품', basis_unit=ml/g
//   - serving_amount/serving_unit = 식품중량("120g" → 120, g), 5kg(5L) 초과면 비움, data_date = 데이터생성일자
//   - 지금 foods 에 있는 id 와 겹치는지 확인 (읽기만)

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const ROOT = path.join(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'data', 'processed_raw');
const OUT_FILE = path.join(RAW_DIR, '_processed.json');
const SOURCE = '가공식품';
const MAX_KCAL_100 = 1000; // 순수 지방도 100g당 약 900kcal 이라 이보다 크면 원본 오류로 보고 뺀다
const MAX_SERVING = 5000; // 식품중량이 5kg(5L) 넘으면 업소용·원본 오류로 보고 serving 만 비운다 (줄은 넣음)

function readEnv(file, name) {
  const line = fs
    .readFileSync(path.join(ROOT, file), 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith(name + '='));
  return line ? line.slice(name.length + 1).trim() : '';
}

const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();

// 중복 비교용 제조사: 띄어쓰기 → (주) ㈜ 주식회사 (유) 를 빼고 비교 ("(주)농심" = "㈜농심")
// scripts/dedupe-processed-brands.js 와 같은 규칙
const brandKey = (b) =>
  (b ?? '')
    .replace(/\s+/g, '')
    .replace(/\(주\)|㈜|주식회사|\(유\)/g, '')
    .toLowerCase();
const EMPTY = new Set(['', '해당없음', '-', '없음']);
const hasText = (s) => !EMPTY.has(clean(s));

// "13.33" → 13.33, "" → null, 숫자가 아니면 NaN (따로 셈)
function toNum(v) {
  const s = clean(String(v ?? '')).replace(/,/g, '');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

// "120g" → {120,'g'}, "1.5kg" → {1500,'g'}, "1L" → {1000,'ml'}, 모르면 null
function parseSize(v) {
  const s = clean(v).toLowerCase().replace(/,/g, '');
  const m = s.match(/^([\d.]+)\s*(g|kg|ml|l)$/);
  if (!m) return null;
  let amount = Number(m[1]);
  let unit = m[2];
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (unit === 'kg') [amount, unit] = [amount * 1000, 'g'];
  if (unit === 'l') [amount, unit] = [amount * 1000, 'ml'];
  return { amount: Math.round(amount * 100) / 100, unit };
}

function readPages() {
  const files = fs.readdirSync(RAW_DIR).filter((f) => /^page-\d+\.json$/.test(f)).sort();
  const items = [];
  let total = null;
  for (const f of files) {
    const data = JSON.parse(fs.readFileSync(path.join(RAW_DIR, f), 'utf8'));
    const root = data?.response ?? data;
    total = Number(root?.body?.totalCount);
    let it = root?.body?.items?.item ?? root?.body?.items ?? [];
    if (!Array.isArray(it)) it = it ? [it] : [];
    items.push(...it);
  }
  return { files: files.length, total, items };
}

// 기존 foods id 전부 읽기 (읽기 전용)
async function loadExistingIds() {
  const sb = createClient(readEnv('.env', 'EXPO_PUBLIC_SUPABASE_URL'), readEnv('scripts/.env.local', 'SUPABASE_SECRET_KEY'), {
    auth: { persistSession: false },
  });
  const ids = new Map(); // id → source
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('foods').select('id,source').order('id').range(from, from + 999);
    if (error) throw new Error('foods 읽기 실패: ' + error.message);
    data.forEach((r) => ids.set(r.id, r.source));
    if (data.length < 1000) break;
  }
  return ids;
}

const bytes = (s) => (s == null ? 0 : Buffer.byteLength(String(s), 'utf8'));

async function main() {
  const { files, total, items } = readPages();
  const reasons = {
    '칼로리 없음': 0,
    '칼로리가 숫자가 아님': 0,
    '칼로리 100g당 1,000 초과 (원본 오류로 봄)': 0,
    '식품코드 없음': 0,
    '식품명 없음': 0,
    '같은 식품코드 중복': 0,
    '같은 식품명+제조사 중복 (예전 것)': 0,
  };
  const notes = {
    '단백질/탄수/지방 중 빈칸 있음 (넣되 null)': 0,
    '숫자가 아닌 단백질/탄수/지방 → null': 0,
    '식품중량 없음/해석 불가 → serving 비움': 0,
    '식품중량 5kg(5L) 초과 → serving 비움': 0,
    '제조사 해당없음 → 유통업체명 사용': 0,
    '제조사 해당없음 → 수입업체명 사용': 0,
    'brand 비움 (셋 다 없음)': 0,
    '칼로리 100g당 900 초과 (확인 필요)': 0,
  };
  const basisKinds = {};
  const sizeUnparsed = {};

  const seenCode = new Set();
  const best = new Map(); // name|brand → row

  for (const it of items) {
    const id = clean(it.foodCd);
    const name = clean(it.foodNm);
    const kcalRaw = toNum(it.enerc);
    if (kcalRaw === null) { reasons['칼로리 없음']++; continue; }
    if (Number.isNaN(kcalRaw)) { reasons['칼로리가 숫자가 아님']++; continue; }
    if (kcalRaw > MAX_KCAL_100) { reasons['칼로리 100g당 1,000 초과 (원본 오류로 봄)']++; continue; }
    if (!id) { reasons['식품코드 없음']++; continue; }
    if (!name) { reasons['식품명 없음']++; continue; }
    if (seenCode.has(id)) { reasons['같은 식품코드 중복']++; continue; }
    seenCode.add(id);

    let brand = null;
    if (hasText(it.mfrNm)) brand = clean(it.mfrNm);
    else if (hasText(it.distNm)) { brand = clean(it.distNm); notes['제조사 해당없음 → 유통업체명 사용']++; }
    else if (hasText(it.imptNm)) { brand = clean(it.imptNm); notes['제조사 해당없음 → 수입업체명 사용']++; }
    else notes['brand 비움 (셋 다 없음)']++;

    const basis = clean(it.nutConSrtrQua);
    basisKinds[basis] = (basisKinds[basis] ?? 0) + 1;

    const macro = [toNum(it.prot), toNum(it.chocdf), toNum(it.fatce)];
    if (macro.some((v) => v === null)) notes['단백질/탄수/지방 중 빈칸 있음 (넣되 null)']++;
    if (macro.some((v) => Number.isNaN(v))) notes['숫자가 아닌 단백질/탄수/지방 → null'] ++;
    const [protein, carbs, fat] = macro.map((v) => (Number.isNaN(v) ? null : v));

    let size = parseSize(it.foodSize);
    if (size && size.amount > MAX_SERVING) {
      notes['식품중량 5kg(5L) 초과 → serving 비움']++;
      size = null;
    } else if (!size) {
      notes['식품중량 없음/해석 불가 → serving 비움']++;
      const k = clean(it.foodSize) || '(빈칸)';
      sizeUnparsed[k] = (sizeUnparsed[k] ?? 0) + 1;
    }
    if (kcalRaw > 900) notes['칼로리 100g당 900 초과 (확인 필요)']++;

    const row = {
      id,
      name,
      brand,
      category: hasText(it.foodLv3Nm) ? clean(it.foodLv3Nm) : null,
      source: SOURCE,
      basis_unit: /ml/i.test(basis) ? 'ml' : 'g',
      kcal_100: kcalRaw,
      protein_100: protein,
      carbs_100: carbs,
      fat_100: fat,
      serving_amount: size?.amount ?? null,
      serving_unit: size?.unit ?? null,
      data_date: /^\d{4}-\d{2}-\d{2}$/.test(clean(it.crtYmd)) ? clean(it.crtYmd) : null,
    };

    // 같은 식품명+제조사는 데이터생성일자가 최신인 것 하나만 (같으면 식품코드가 큰 것)
    // 제조사는 (주) ㈜ 주식회사 (유) 띄어쓰기를 뺀 이름으로 비교
    const key = `${name.toLowerCase()}|${brandKey(brand)}`;
    const prev = best.get(key);
    if (!prev) best.set(key, row);
    else {
      reasons['같은 식품명+제조사 중복 (예전 것)']++;
      const newer = (row.data_date ?? '') > (prev.data_date ?? '') ||
        ((row.data_date ?? '') === (prev.data_date ?? '') && row.id > prev.id);
      if (newer) best.set(key, row);
    }
  }

  const rows = [...best.values()];

  // 기존 foods 와 id 겹침 확인
  const existing = await loadExistingIds();
  const overlap = rows.filter((r) => existing.has(r.id));

  fs.writeFileSync(OUT_FILE, JSON.stringify(rows));

  // 예상 용량 (Postgres 한 줄 = 줄 머리 약 28B + 칸 값들, 숫자 칸은 numeric 약 8B로 계산)
  const textBytes = rows.reduce(
    (s, r) => s + ['id', 'name', 'brand', 'category', 'source', 'basis_unit', 'serving_unit'].reduce((t, k) => t + (r[k] == null ? 0 : bytes(r[k]) + 1), 0),
    0,
  );
  const tableMB = (rows.length * (28 + 8 * 5 + 4 + 8) + textBytes) * 1.1 / 1024 / 1024; // 페이지 여유 10%
  const idIdxMB = rows.reduce((s, r) => s + 16 + bytes(r.id), 0) / 0.9 / 1024 / 1024;
  const nameBytes = rows.reduce((s, r) => s + bytes(r.name), 0) / 1024 / 1024;

  const n = (x) => x.toLocaleString();
  console.log('\n══════ 가공식품 정리 결과 (DB 에는 아직 아무것도 안 씀) ══════');
  console.log(`페이지 파일 ${files}개 · API 전체 건수 ${n(total)} · 원본 줄 ${n(items.length)}`);
  console.log(`최종 넣을 줄: ${n(rows.length)}`);
  console.log('\n[뺀 이유별 건수]');
  for (const [k, v] of Object.entries(reasons)) console.log(`  ${k}: ${n(v)}`);
  console.log(`  합계: ${n(items.length - rows.length)}`);
  console.log('\n[참고 (빼지는 않음)]');
  for (const [k, v] of Object.entries(notes)) console.log(`  ${k}: ${n(v)}`);
  console.log('  기준량 값 종류:', JSON.stringify(basisKinds));
  const topSize = Object.entries(sizeUnparsed).sort((a, b) => b[1] - a[1]).slice(0, 8);
  console.log('  해석 못 한 식품중량 (많은 순):', topSize.map(([k, v]) => `${k}×${v}`).join(', '));
  console.log('\n[기존 foods 와 비교]');
  console.log(`  기존 foods ${n(existing.size)}건 · id 겹침 ${n(overlap.length)}건`);
  overlap.slice(0, 5).forEach((r) => console.log(`   - ${r.id} ${r.name} (기존 source: ${existing.get(r.id)})`));
  console.log('\n[예상 용량]');
  console.log(`  표 ${tableMB.toFixed(0)}MB + id 인덱스 ${idIdxMB.toFixed(0)}MB + 이름 검색 인덱스 약 ${(nameBytes * 1.5).toFixed(0)}~${(nameBytes * 4).toFixed(0)}MB`);
  console.log(`  합계 약 ${(tableMB + idIdxMB + nameBytes * 1.5).toFixed(0)}~${(tableMB + idIdxMB + nameBytes * 4).toFixed(0)}MB (이름 글자 합계 ${nameBytes.toFixed(1)}MB 기준)`);

  // 샘플
  console.log('\n[샘플]');
  const pick = (label, test) => {
    const cand = rows.filter(test);
    const r = cand.find((x) => x.serving_amount && x.brand && x.protein_100 !== null) ?? cand[0];
    console.log(`\n▶ ${label} (해당 ${n(cand.length)}건 중 1개)`);
    console.log(r ? JSON.stringify(r, null, 1).replace(/\n\s*/g, ' ') : '   없음');
  };
  pick('신라면', (r) => r.name === '신라면');
  pick('닭가슴살 제품', (r) => r.name.includes('닭가슴살'));
  pick('프로틴바', (r) => /프로틴\s?바(?!나)/.test(r.name));
  pick('우유', (r) => r.name.includes('우유') && r.basis_unit === 'ml' && r.category === '유가공품류');
  pick('삼각김밥', (r) => r.name.includes('삼각김밥'));
  console.log(`\n정리된 파일: ${path.relative(ROOT, OUT_FILE)}`);
}

main().catch((e) => {
  console.log('❌ 멈춤:', e.message);
  process.exit(1);
});
