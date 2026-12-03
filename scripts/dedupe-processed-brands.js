// 가공식품 중 "제조사 표기만 다른 중복" 정리
//
// 실행: node scripts/dedupe-processed-brands.js           (미리보기만, 아무것도 안 지움)
//       node scripts/dedupe-processed-brands.js --apply   (미리보기와 같은 계산으로 실제 삭제)
//
// - 대상: foods 중 source = '가공식품' 만
// - 비교: 식품명 + 제조사(brand 에서 (주) ㈜ 주식회사 (유) 띄어쓰기를 뺀 것)
// - 남김: 같은 묶음에서 데이터생성일자(data_date) 최신 1개 (같으면 식품코드 큰 것)
// - 보호: meal_logs.food_id 로 이미 쓰고 있는 id 는 지우지 않음
// - secret key: scripts/.env.local (화면에 출력하지 않음)

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const ROOT = path.join(__dirname, '..');
const PLAN_FILE = path.join(ROOT, 'data', 'processed_raw', '_dedupe_plan.json');
const SOURCE = '가공식품';
const APPLY = process.argv.includes('--apply');

function readEnv(file, name) {
  const line = fs
    .readFileSync(path.join(ROOT, file), 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith(name + '='));
  return line ? line.slice(name.length + 1).trim() : '';
}
const KEY = readEnv('scripts/.env.local', 'SUPABASE_SECRET_KEY');
const hide = (s) => String(s).split(KEY).join('***');
const sb = createClient(readEnv('.env', 'EXPO_PUBLIC_SUPABASE_URL'), KEY, { auth: { persistSession: false } });

// 제조사 비교용: 띄어쓰기 → (주) ㈜ 주식회사 (유) 빼기
const normBrand = (b) =>
  (b ?? '')
    .replace(/\s+/g, '')
    .replace(/\(주\)|㈜|주식회사|\(유\)/g, '')
    .toLowerCase();
const normName = (n) => (n ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

async function readAll(table, columns, filter) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    let q = sb.from(table).select(columns).order('id').range(from, from + 999);
    if (filter) q = filter(q);
    const { data, error } = await q;
    if (error) throw new Error(`${table} 읽기 실패: ${hide(error.message)}`);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

async function usedFoodIds() {
  const rows = await readAll('meal_logs', 'id,food_id', (q) => q.not('food_id', 'is', null));
  return new Set(rows.map((r) => String(r.food_id)));
}

async function makePlan() {
  console.log('가공식품 읽는 중... (몇 분 걸릴 수 있어요)');
  const rows = await readAll('foods', 'id,name,brand,data_date', (q) => q.eq('source', SOURCE));
  const used = await usedFoodIds();

  const groups = new Map();
  for (const r of rows) {
    const key = `${normName(r.name)}|${normBrand(r.brand)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }

  const toDelete = [];
  const protectedRows = [];
  const examples = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => (b.data_date ?? '').localeCompare(a.data_date ?? '') || (b.id > a.id ? 1 : -1));
    const [keep, ...rest] = list;
    for (const r of rest) (used.has(String(r.id)) ? protectedRows : toDelete).push(r);
    // 예시: 제조사 표기가 실제로 다른 묶음 위주로
    if (new Set(list.map((r) => r.brand)).size > 1) examples.push({ keep, remove: rest });
  }
  return { total: rows.length, usedCount: used.size, toDelete, protectedRows, examples };
}

async function main() {
  const plan = await makePlan();
  const n = (x) => x.toLocaleString();
  console.log(`\n══════ 제조사 표기 중복 정리 ${APPLY ? '(실제 삭제)' : '(미리보기 — 아무것도 안 지움)'} ══════`);
  console.log(`가공식품 ${n(plan.total)}건 · meal_logs 에서 쓰는 food_id ${n(plan.usedCount)}개`);
  console.log(`지울 줄: ${n(plan.toDelete.length)}건`);
  console.log(`중복이지만 meal_logs 에서 쓰고 있어서 남기는 줄: ${n(plan.protectedRows.length)}건`);
  console.log(`정리 후 가공식품: ${n(plan.total - plan.toDelete.length)}건`);
  console.log(`\n[예시 5개] (✔ 남김 / ✘ 지움)`);
  const want = [/신라면/, /푸드젝트/];
  const picked = [
    ...want.map((re) => plan.examples.find((e) => re.test(e.keep.name) || re.test(e.keep.brand ?? ''))).filter(Boolean),
    ...plan.examples,
  ];
  [...new Set(picked)].slice(0, 5).forEach((e, i) => {
    console.log(`${i + 1}. ✔ ${e.keep.name} · ${e.keep.brand} · ${e.keep.data_date} (${e.keep.id})`);
    e.remove.forEach((r) => console.log(`   ✘ ${r.name} · ${r.brand} · ${r.data_date} (${r.id})`));
  });

  if (!APPLY) {
    fs.writeFileSync(PLAN_FILE, JSON.stringify(plan.toDelete.map((r) => r.id)));
    console.log(`\n지울 id 목록을 ${path.relative(ROOT, PLAN_FILE)} 에 저장했어요. 실제로 지우려면 --apply 를 붙여 실행하세요.`);
    return;
  }

  // 실제 삭제: 100개씩
  const ids = plan.toDelete.map((r) => r.id);
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await sb.from('foods').delete().in('id', ids.slice(i, i + 100)).eq('source', SOURCE);
    if (error) throw new Error(`${i + 1}번째부터 지우다 실패: ${hide(error.message)}`);
    if ((i / 100) % 20 === 0 || i + 100 >= ids.length) console.log(`  지움 ${n(Math.min(i + 100, ids.length))}/${n(ids.length)}`);
  }
  const { count } = await sb.from('foods').select('id', { count: 'exact', head: true }).eq('source', SOURCE);
  const { count: all } = await sb.from('foods').select('id', { count: 'exact', head: true });
  console.log(`✅ 완료: 가공식품 ${n(count)}건 · foods 전체 ${n(all)}건`);
}

main().catch((e) => {
  console.log('❌ 멈춤:', hide(e.message));
  process.exit(1);
});
