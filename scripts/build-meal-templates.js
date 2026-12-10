// 추천 식단·곁들임 원본(data/meal-templates.source.json) → foods 에서 음식 찾기 → lib/meal-templates.json
//
// 실행: node scripts/build-meal-templates.js          (못 찾았거나 애매한 것만 표로)
//       node scripts/build-meal-templates.js --all    (모든 음식을 표로)
//
// - secret key: scripts/.env.local 의 SUPABASE_SECRET_KEY (화면에 절대 출력하지 않음)
// - 앱은 lib/meal-templates.json 만 import 한다 (앱이 실행될 때 DB 를 찾지 않음)
//
// 음식 찾는 규칙
//   1) 이름이 검색어와 똑같은 것 → 2) 검색어로 시작하는 것 → 3) 검색어가 들어간 것
//   각 단계 안에서 종류 순서: 일반 음식 > 프랜차이즈 > 가공식품
//   가공식품은 분류가 편의점·단백질간식·식단식인 식단과 곁들임(sides)에서만 쓴다.
//   (음식 줄에 "processed": true 를 쓰면 그 음식만 가공식품도 찾는다. 예: 햄버거 세트의 제로콜라)
//   foodCategory 가 있으면 foods 의 식품 분류가 그것인 것만 본다 (예: 바나나 → 농산가공식품류).
//   같은 단계·같은 종류에 여러 개면 100g(ml)당 칼로리가 가운데인 것을 고른다.
// "애매" 표시: 이름이 똑같지 않음 / 똑같은 이름이 여러 개인데 칼로리 차이가 큼 / 영양값이 비어 있음

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const ROOT = path.join(__dirname, '..');
const IN_FILE = path.join(ROOT, 'data', 'meal-templates.source.json');
const OUT_FILE = path.join(ROOT, 'lib', 'meal-templates.json');
const SHOW_ALL = process.argv.includes('--all');

const PROCESSED_SOURCE = '가공식품';
const PROCESSED_OK = ['편의점', '단백질간식', '식단식']; // 식단식: 오트밀·프로틴 파우더 등 가공식품 재료가 많음
const CATEGORIES = ['한식', '일반식', '편의점', '외식', '단백질간식', '식단식'];
const MEAL_TYPES = ['아침', '점심', '저녁', '간식'];
const KIND_ORDER = ['general', 'franchise', 'processed'];

// 태그 (화면에는 아직 안 씀. lib/meal-templates.json 에만 넣는다)
//   원본에 직접 적는 태그: 간편식 (조리 없이 편의점·포장으로 바로 먹을 수 있음 — 사람이 판단)
//                         한식 (분류가 한식이 아닌 한국 음식: 물냉면·조기구이 백반·김밥 등 — 사람이 판단)
//   자동 태그 (기본 양 기준, 곁들임 제외):
//     고단백 = 단백질 칼로리 비율(단백질g×4 ÷ kcal) 25% 이상
//     저탄수 = 탄수 칼로리 비율(탄수g×4 ÷ kcal) 26% 미만
//     한식   = 분류가 한식이면 자동 (원본에 한식 태그가 있으면 그대로)
//     외식   = 분류가 외식
//   음식 중 하나라도 단백질·탄수 값이 비어 있으면 고단백·저탄수는 붙이지 않는다 (잘못 붙지 않게).
const TAG_ORDER = ['고단백', '간편식', '저탄수', '한식', '외식'];
const MANUAL_TAGS = ['간편식', '한식'];
const HIGH_PROTEIN_RATIO = 0.25;
const LOW_CARB_RATIO = 0.26;
const KIND_NAME = { general: '일반', franchise: '프랜차이즈', processed: '가공' };
const SPREAD_LIMIT = 1.5; // 똑같은 이름 여러 개의 칼로리 (최대 ÷ 최소) 가 이보다 크면 애매
const COLUMNS =
  'id,name,brand,category,source,basis_unit,kcal_100,protein_100,carbs_100,fat_100,serving_amount,serving_unit';

function readEnv(file, name) {
  const line = fs
    .readFileSync(path.join(ROOT, file), 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith(name + '='));
  return line ? line.slice(name.length + 1).trim() : '';
}

const KEY = readEnv('scripts/.env.local', 'SUPABASE_SECRET_KEY');
if (!KEY.startsWith('sb_secret_')) {
  console.log('❌ scripts/.env.local 에 secret key(sb_secret_...)가 없어요.');
  process.exit(1);
}
const hide = (s) => String(s).split(KEY).join('***');
const sb = createClient(readEnv('.env', 'EXPO_PUBLIC_SUPABASE_URL'), KEY, { auth: { persistSession: false } });

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const escapeLike = (t) => t.replace(/[\\%_]/g, (c) => `\\${c}`);

function kindOf(row) {
  if (row.source === PROCESSED_SOURCE) return 'processed';
  return row.brand ? 'franchise' : 'general';
}

// DB 한 줄 → 앱의 음식 모양 (lib/storage.js 의 rowToFood 와 같은 모양)
function rowToFood(row) {
  const servingAmount = num(row.serving_amount);
  return {
    source: 'mfds',
    kind: kindOf(row),
    id: String(row.id),
    name: row.name ?? '',
    brand: row.brand || null,
    category: row.category ?? null,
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

async function query(builder, label) {
  const { data, error } = await builder;
  if (error) throw new Error(`foods 검색 실패 (${label}): ${hide(error.message)}`);
  return data;
}

// 검색어 하나의 후보들 (일반·프랜차이즈 + 필요하면 가공식품)
async function fetchCandidates(term, allowProcessed, foodCategory) {
  const q = escapeLike(term);
  const base = () => sb.from('foods').select(COLUMNS);
  const jobs = [
    query(base().ilike('name', q).limit(300), '이름 같음'),
    query(base().neq('source', PROCESSED_SOURCE).ilike('name', `%${q}%`).limit(300), '이름에 들어감'),
  ];
  if (allowProcessed) jobs.push(query(base().eq('source', PROCESSED_SOURCE).ilike('name', `${q}%`).limit(200), '가공식품'));
  const seen = new Set();
  const rows = [];
  for (const list of await Promise.all(jobs)) {
    for (const r of list) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      rows.push(r);
    }
  }
  return rows.filter(
    (r) => (allowProcessed || kindOf(r) !== 'processed') && (!foodCategory || r.category === foodCategory)
  );
}

// 칼로리가 가운데인 것 (칼로리 없는 것은 뒤로)
function pickMedian(rows) {
  const withKcal = rows.filter((r) => num(r.kcal_100) !== null).sort((a, b) => num(a.kcal_100) - num(b.kcal_100));
  if (!withKcal.length) return rows[0];
  return withKcal[Math.floor((withKcal.length - 1) / 2)];
}

// 국·찌개·탕·냉면·음료 = 국물/마실 것 (ml 기준이어도 괜찮음). 원본에 liquid 를 직접 쓰면 그 값을 따른다.
const LIQUID_RE = /국|찌개|탕|냉면|우유|두유|음료|주스|커피|아메리카노|라떼|요구르트\(액상\)/;
// 음료 (식단에 음료가 있으면 음료 곁들임을 안 붙인다). 원본에 drink 를 직접 쓰면 그 값을 따른다.
const DRINK_RE = /우유|두유|커피|아메리카노|라떼|주스|음료|요구르트\(액상\)/;
// 달걀 메뉴 (식단에 달걀 메뉴가 있으면 달걀 곁들임을 안 붙인다). 원본에 egg 를 직접 쓰면 그 값을 따른다.
const EGG_RE = /달걀|계란|구운란|반숙란|메추리알|스크램블|에그/;
// 유제품 (20일차): milk = 우유 (두유 아님) / other = 요거트·치즈·유청 단백질. 원본에 dairy 를 직접 쓰면 그 값.
const MILK_RE = /우유/;
const NOT_MILK_RE = /두유/;
const OTHER_DAIRY_RE = /요거트|요구르트|치즈|유청|웨이|라떼/;
function dairyOf(it) {
  if (it.dairy === 'milk' || it.dairy === 'other') return it.dairy;
  const q = it.query;
  if (MILK_RE.test(q) && !NOT_MILK_RE.test(q)) return 'milk';
  if (OTHER_DAIRY_RE.test(q)) return 'other';
  return null;
}
const SIDE_ROLES = ['protein', 'carb', 'fat', 'veg']; // veg: 점심·저녁 식단에 채소가 없을 때 붙이는 채소 곁들임
const isLiquid = (it) => (typeof it.liquid === 'boolean' ? it.liquid : LIQUID_RE.test(it.query));
const isDrink = (it) => (typeof it.drink === 'boolean' ? it.drink : DRINK_RE.test(it.query));
const isEgg = (it) => (typeof it.egg === 'boolean' ? it.egg : EGG_RE.test(it.query));
// 음식 역할 (아침·점심·저녁 양 맞추기에 씀). 원본에 role 을 적으면 그 값.
//   carb   = 양 조절 탄수 (adjustable): carbKind rice(밥, 최대 1공기·최소 1/2공기) / noodle(한 그릇 면, 1인분만) / other(빵·오트밀·고구마 등)
//   soup   = 국·찌개·탕 (국물) / drink = 음료
//   dish   = 한 그릇 요리 (김밥·덮밥·볶음밥·샌드위치 등, 양 고정)
//   protein= 단백질 메인 (100g당 칼로리 중 단백질 25% 이상이거나 고기·생선·두부·달걀 이름)
//   veg    = 채소 (나물·무침·샐러드·브로콜리·김치 등). vegFixed = 김치·깍두기 (양은 안 늘림)
//   other  = 그 밖 (견과·소스·과일 등, 양 고정)
const RICE_RE = /^(쌀밥|현미밥|잡곡밥|보리밥|귀리밥|햇반)$/;
const DISH_RE = /김밥|덮밥|볶음밥|비빔밥|카레|오므라이스|샌드위치|버거|초밥|컵밥|도시락|국밥|냉면|국수|파스타|팬케이크/;
const PROTEIN_RE = /닭가슴살|연어|소고기|우둔|돼지|제육|불고기|고등어|조기|두부|달걀|계란|구운란|반숙란|참치|오징어|닭|새우|스테이크|돈가스|훈제|소시지|스크램블|갈비|요거트/;
const VEG_RE = /나물|무침|양상추|브로콜리|시금치|김치|깍두기|채소|샐러드/;
const VEG_FIXED_RE = /김치|깍두기/;
function roleOf(it, food) {
  const r = { role: it.role ?? null, carbKind: null, vegFixed: false };
  const name = it.query;
  if (!r.role) {
    const p = food.per100;
    const share = p.kcal > 0 && p.proteinG != null ? (p.proteinG * 4) / p.kcal : 0;
    if (it.adjustable) r.role = 'carb';
    else if (isDrink(it)) r.role = 'drink';
    else if (isLiquid(it)) r.role = 'soup';
    else if (DISH_RE.test(name)) r.role = 'dish';
    else if (VEG_RE.test(name) && !PROTEIN_RE.test(name)) r.role = 'veg'; // 채소 이름 (단백질 이름이 같이 있으면 단백질)
    else if (share >= 0.25 || PROTEIN_RE.test(name)) r.role = 'protein';
    else r.role = 'other';
  }
  if (r.role === 'carb') r.carbKind = it.serving ? 'noodle' : RICE_RE.test(name) ? 'rice' : 'other';
  if (r.role === 'veg') r.vegFixed = VEG_FIXED_RE.test(name);
  return r;
}

// 화면·저장에 쓸 이름 (식단 음식은 displayName, 없으면 검색어 / 곁들임은 name)
const displayNameOf = (it) => (it.displayName ?? it.name ?? it.query).trim();

// 국물·음료가 아닌 음식은 g 기준 항목을 먼저 찾고, g 항목이 없을 때만 ml 항목
function chooseFoodFor(term, rows, liquid) {
  if (liquid) return chooseFood(term, rows);
  const any = chooseFood(term, rows);
  if (!any || any.food.basisUnit === 'g') return any;
  const inG = chooseFood(term, rows.filter((r) => r.basis_unit !== 'ml'));
  if (inG) return { ...inG, ambiguous: true, notes: [...inG.notes, `ml 항목(${any.food.name}) 대신 g 항목`] };
  return { ...any, ambiguous: true, notes: [...any.notes, 'g 기준 항목이 없어 ml 항목'] };
}

function chooseFood(term, rows) {
  const t = norm(term);
  const tiers = [
    { name: '이름 같음', test: (r) => norm(r.name) === t },
    { name: '검색어로 시작', test: (r) => norm(r.name).startsWith(t) },
    { name: '검색어 들어감', test: (r) => norm(r.name).includes(t) },
  ];
  for (const tier of tiers) {
    for (const kind of KIND_ORDER) {
      const list = rows.filter((r) => kindOf(r) === kind && tier.test(r));
      if (!list.length) continue;
      const row = pickMedian(list);
      const kcals = list.map((r) => num(r.kcal_100)).filter((k) => k !== null && k > 0);
      const spread = kcals.length > 1 ? Math.max(...kcals) / Math.min(...kcals) : 1;
      const notes = [];
      if (tier.name !== '이름 같음') notes.push(tier.name);
      if (list.length > 1) notes.push(`같은 후보 ${list.length}개 중 칼로리 중간값`);
      if (spread > SPREAD_LIMIT) notes.push(`후보 칼로리 차이 큼 (${Math.min(...kcals)}~${Math.max(...kcals)})`);
      const food = rowToFood(row);
      if (food.per100.kcal === null) notes.push('칼로리 없음');
      if (food.per100.proteinG === null) notes.push('단백질 없음');
      const ambiguous = tier.name !== '이름 같음' || spread > SPREAD_LIMIT || food.per100.kcal === null || food.per100.proteinG === null;
      return { food, ambiguous, notes };
    }
  }
  return null;
}

function checkSource(templates) {
  const problems = [];
  const ids = new Set();
  for (const t of templates) {
    if (ids.has(t.id)) problems.push(`id 중복: ${t.id}`);
    ids.add(t.id);
    if (!CATEGORIES.includes(t.category)) problems.push(`${t.id}: 분류가 이상해요 (${t.category})`);
    if (!t.meals?.length || t.meals.some((m) => !MEAL_TYPES.includes(m))) problems.push(`${t.id}: 끼니가 이상해요`);
    for (const it of t.items ?? []) {
      if (!it.query || !(it.baseG > 0)) problems.push(`${t.id}: 검색어나 기본 양이 비어 있어요`);
      if (it.adjustable && !it.serving && !(it.stepG > 0)) problems.push(`${t.id}: ${it.query} 조절 단위가 없어요`);
    }
    if (!Array.isArray(t.tags)) problems.push(`${t.id}: tags 배열이 없어요 (없으면 [])`);
    for (const tag of t.tags ?? []) {
      if (!MANUAL_TAGS.includes(tag)) problems.push(`${t.id}: 태그 "${tag}" 는 원본에 적지 않아요 (직접 적는 태그: ${MANUAL_TAGS.join(', ')} / 나머지는 자동)`);
    }
  }
  return problems;
}

function checkSides(sides) {
  const problems = [];
  const ids = new Set();
  for (const s of sides) {
    if (ids.has(s.id)) problems.push(`곁들임 id 중복: ${s.id}`);
    ids.add(s.id);
    if (!s.name || !s.query || !(s.baseG > 0)) problems.push(`${s.id}: 이름·검색어·기본 양이 비어 있어요`);
    if (!(s.maxCount >= 1)) problems.push(`${s.id}: maxCount 가 이상해요`);
    if (!s.meals?.length || s.meals.some((m) => !MEAL_TYPES.includes(m))) problems.push(`${s.id}: 끼니가 이상해요`);
    if (!SIDE_ROLES.includes(s.role)) problems.push(`${s.id}: role 은 ${SIDE_ROLES.join(' / ')} 중 하나`);
  }
  return problems;
}

// 식단 태그: 원본 태그 + 자동 태그 → TAG_ORDER 순서. ratios 는 확인 표용
function tagsFor(t, items, korean) {
  let kcal = 0, protein = 0, carbs = 0;
  let missing = false;
  for (const it of items) {
    const p = it.food.per100;
    if (p.kcal == null || p.proteinG == null || p.carbsG == null) missing = true;
    kcal += ((p.kcal ?? 0) * it.baseG) / 100;
    protein += ((p.proteinG ?? 0) * it.baseG) / 100;
    carbs += ((p.carbsG ?? 0) * it.baseG) / 100;
  }
  const proteinRatio = kcal > 0 ? (protein * 4) / kcal : null;
  const carbRatio = kcal > 0 ? (carbs * 4) / kcal : null;
  const tags = new Set(t.tags ?? []);
  if (!missing && proteinRatio !== null && proteinRatio >= HIGH_PROTEIN_RATIO) tags.add('고단백');
  if (!missing && carbRatio !== null && carbRatio < LOW_CARB_RATIO) tags.add('저탄수');
  if (korean) tags.add('한식');
  if (t.category === '외식') tags.add('외식');
  return { tags: TAG_ORDER.filter((x) => tags.has(x)), proteinRatio, carbRatio, missing };
}

// 검색어 → 고른 음식 (같은 조건은 한 번만 찾는다)
const cache = new Map();
async function findFood(queryText, allowProcessed, foodCategory, liquid) {
  const key = `${queryText}|${allowProcessed}|${foodCategory ?? ''}|${liquid}`;
  if (!cache.has(key)) {
    const rows = await fetchCandidates(queryText, allowProcessed, foodCategory);
    cache.set(key, chooseFoodFor(queryText, rows, liquid));
  }
  return cache.get(key);
}

// 지난번 결과(lib/meal-templates.json)와 비교해서 음식이 바뀐 줄 (식단 id + 몇 번째 음식 / 곁들임 id 기준)
function readPrevious() {
  try {
    return JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
  } catch {
    return null;
  }
}
const foodText = (f, g) =>
  f ? `${f.name} ${g}${f.basisUnit} (100${f.basisUnit}당 ${f.per100.kcal ?? '—'}kcal → ${Math.round(((f.per100.kcal ?? 0) * g) / 100)}kcal)` : '(없음)';
function changedRows(prev, out, sides) {
  if (!prev) return [];
  const rows = [];
  for (const t of out) {
    const old = prev.templates?.find((p) => p.id === t.id);
    t.items.forEach((it, i) => {
      const o = old?.items?.[i];
      if (!o || o.food.id !== it.food.id || o.baseG !== it.baseG) {
        rows.push([`${t.id} ${t.name}`, foodText(o?.food, o?.baseG), foodText(it.food, it.baseG)]);
      }
    });
  }
  for (const s of sides) {
    const o = prev.sides?.find((p) => p.id === s.id);
    if (!o || o.food.id !== s.food.id || o.baseG !== s.baseG || o.name !== s.name) {
      rows.push([`곁들임 ${s.name}`, foodText(o?.food, o?.baseG), foodText(s.food, s.baseG)]);
    }
  }
  return rows;
}

// 표 한 줄
function reportRow(label, queryText, found) {
  if (!found) return [label, queryText, '(못 찾음)', '', '', '', ''];
  const { food, ambiguous, notes } = found;
  return [
    label,
    queryText,
    food.brand ? `${food.name} [${food.brand}]` : food.name,
    KIND_NAME[food.kind],
    `${food.per100.kcal ?? '—'}/${food.basisUnit}`,
    food.per100.proteinG ?? '—',
    (ambiguous ? '⚠ ' : '') + notes.join(', '),
  ];
}

function printTable(rows, headers = ['식단', '검색어', '찾은 음식', '종류', '100당 kcal', '단백질', '메모'], maxWidth = 40) {
  const width = (s) => [...String(s)].reduce((w, ch) => w + (/[ㄱ-힣]/.test(ch) ? 2 : 1), 0);
  const cols = headers.map((h, i) => Math.min(maxWidth, Math.max(width(h), ...rows.map((r) => width(r[i])))));
  const pad = (s, w) => {
    let out = String(s);
    while (width(out) > w) out = [...out].slice(0, -1).join('');
    return out + ' '.repeat(Math.max(0, w - width(out)));
  };
  console.log(headers.map((h, i) => pad(h, cols[i])).join(' | '));
  console.log(cols.map((w) => '-'.repeat(w)).join('-|-'));
  for (const r of rows) console.log(r.map((c, i) => pad(c, cols[i])).join(' | '));
}

async function main() {
  const source = JSON.parse(fs.readFileSync(IN_FILE, 'utf8'));
  const templates = source.templates ?? [];
  const sidesSource = source.sides ?? [];
  const problems = [...checkSource(templates), ...checkSides(sidesSource)];
  if (problems.length) {
    console.log('❌ 원본 파일에 문제가 있어요:\n - ' + problems.join('\n - '));
    process.exit(1);
  }
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, templates.filter((t) => t.category === c).length]));
  console.log(`식단 ${templates.length}개 · ` + CATEGORIES.map((c) => `${c} ${counts[c]}`).join(' · '));

  // 우유 대신 쓸 음식 (무가당 두유): 우유가 든 식단 음식마다 swap 으로 붙인다
  let swapFood = null;
  if (source.dairySwap) {
    const found = await findFood(source.dairySwap.query, true, null, true);
    if (!found) {
      console.log(`❌ 우유 대신 쓸 음식(${source.dairySwap.query})을 못 찾았어요.`);
      process.exit(1);
    }
    swapFood = { query: source.dairySwap.query, displayName: source.dairySwap.displayName, food: found.food };
  }

  const report = [];
  const tagRows = [];
  const out = [];
  const skipped = [];

  for (const t of templates) {
    const allowProcessed = PROCESSED_OK.includes(t.category);
    const items = [];
    let missing = false;
    for (const it of t.items) {
      const found = await findFood(it.query, allowProcessed || it.processed === true, it.foodCategory, isLiquid(it));
      if (!found || found.ambiguous || SHOW_ALL) report.push(reportRow(`${t.id} ${t.name}`, it.query, found));
      if (!found) {
        missing = true;
        continue;
      }
      const { food } = found;
      items.push({
        query: it.query,
        displayName: displayNameOf(it),
        baseG: it.baseG,
        adjustable: Boolean(it.adjustable),
        // 한 그릇 메뉴: 1인분 또는 곱빼기(1.5인분)만 (조절 단위 없음)
        serving: Boolean(it.adjustable && it.serving),
        stepG: it.adjustable && !it.serving ? it.stepG : null,
        portion: it.adjustable && it.serving ? { serving: true, g: it.baseG } : it.portion ?? null,
        drink: isDrink(it),
        egg: isEgg(it),
        dairy: dairyOf(it),
        // 우유 → 무가당 두유 (유제품 설정 '우유 빼기' 등). 양·양 안내는 우유 그대로
        swap: dairyOf(it) === 'milk' && swapFood ? swapFood : null,
        ...roleOf(it, food),
        fixed: it.fixed === true,
        food,
      });
    }
    if (missing) {
      skipped.push(`${t.id} ${t.name}`);
      continue;
    }
    // 한식: 분류가 한식이거나 원본 tags 에 한식 (한식 비중 규칙은 결과 tags 의 한식으로 센다)
    const korean = t.category === '한식' || (t.tags ?? []).includes('한식');
    const tagInfo = tagsFor(t, items, korean);
    tagRows.push([t.id, t.name, tagInfo.proteinRatio === null ? '—' : `${Math.round(tagInfo.proteinRatio * 100)}%`, tagInfo.carbRatio === null ? '—' : `${Math.round(tagInfo.carbRatio * 100)}%`, tagInfo.tags.join(' · ') || '(없음)', tagInfo.missing ? '⚠ 영양값 빈 음식 있음 → 고단백·저탄수 계산 안 함' : '']);
    out.push({ id: t.id, name: t.name, category: t.category, mainType: t.mainType ?? null, sweet: t.sweet === true, tags: tagInfo.tags, meals: t.meals, items });
  }

  // 곁들임: 일반 음식 DB 에 없으면 가공식품도 허용
  const sides = [];
  const skippedSides = [];
  for (const s of sidesSource) {
    const found = await findFood(s.query, true, s.foodCategory, isLiquid(s));
    if (!found || found.ambiguous || SHOW_ALL) report.push(reportRow(`곁들임 ${s.name}`, s.query, found));
    if (!found) {
      skippedSides.push(s.name);
      continue;
    }
    sides.push({
      id: s.id,
      name: s.name,
      query: s.query,
      baseG: s.baseG,
      maxCount: s.maxCount,
      meals: s.meals,
      portion: s.portion ?? null,
      displayName: displayNameOf(s),
      role: s.role,
      savory: s.savory === true, // 두부·닭가슴살: 달콤한 식단에는 안 붙임
      drink: isDrink(s),
      egg: isEgg(s),
      dairy: dairyOf(s),
      food: found.food,
    });
  }

  const changes = changedRows(readPrevious(), out, sides);
  fs.writeFileSync(
    OUT_FILE,
    JSON.stringify(
      {
        _설명: '자동 생성 파일 (scripts/build-meal-templates.js). 직접 고치지 말고 data/meal-templates.source.json 을 고친 뒤 다시 실행.',
        templates: out,
        sides,
      },
      null,
      1
    ) + '\n'
  );

  console.log('\n곁들임 (1개 기준):');
  for (const s of sides) {
    const kcal = Math.round(((s.food.per100.kcal ?? 0) * s.baseG) / 100);
    const protein = Math.round(((s.food.per100.proteinG ?? 0) * s.baseG) / 10) / 10;
    const brand = s.food.brand ? ` [${s.food.brand}]` : '';
    console.log(`  ${s.name} ${s.baseG}${s.food.basisUnit} (${s.meals.join('·')}): ${kcal}kcal · 단백질 ${protein}g ← ${s.food.name}${brand}`);
  }

  // 기본 양일 때 식단별 합계 (확인용)
  console.log('\n기본 양 합계:');
  for (const t of out) {
    let kcal = 0;
    let protein = 0;
    for (const it of t.items) {
      kcal += ((it.food.per100.kcal ?? 0) * it.baseG) / 100;
      protein += ((it.food.per100.proteinG ?? 0) * it.baseG) / 100;
    }
    console.log(`  ${t.id} ${t.name} (${t.meals.join('·')}): ${Math.round(kcal)}kcal · 단백질 ${Math.round(protein)}g`);
  }

  console.log(`\n${SHOW_ALL ? '전체 음식' : '못 찾았거나 애매한 음식'}: ${report.length}개`);
  if (report.length) printTable(report);
  if (skipped.length) console.log(`\n⚠ 음식을 못 찾아서 뺀 식단: ${skipped.join(', ')}`);
  if (skippedSides.length) console.log(`\n⚠ 못 찾아서 뺀 곁들임: ${skippedSides.join(', ')}`);
  console.log(`\n지난번 결과와 달라진 음식: ${changes.length}개`);
  if (changes.length) printTable(changes, ['식단', '이전', '이번'], 70);
  // 표시 이름 확인: foods 원래 이름처럼 보이는 것(밑줄·괄호)이 남아 있으면 알려 준다
  const shown = [
    ...out.flatMap((t) => t.items.map((it) => [`${t.id}`, it.query, it.displayName])),
    ...sides.map((s) => ['곁들임', s.query, s.displayName]),
  ];
  const ugly = [...new Set(shown.filter(([, , n]) => /[_()]/.test(n)).map(([, q, n]) => `${q} → ${n}`))];
  const renamed = [...new Set(shown.filter(([, q, n]) => q !== n).map(([, q, n]) => `${q} → ${n}`))];
  console.log(`\n표시 이름 (foods 이름과 다른 것 ${renamed.length}개): ${renamed.join(' · ')}`);
  console.log(`표시 이름에 밑줄·괄호 남은 것: ${ugly.join(', ') || '없음'}`);
  const eggs = out.filter((t) => t.items.some((it) => it.egg)).map((t) => t.id);
  console.log(`달걀 메뉴가 있는 식단 (삶은달걀 곁들임 제외): ${eggs.join(', ')}`);
  const dairyRows = out.flatMap((t) =>
    t.items.filter((it) => it.dairy).map((it) => `${t.id} ${it.displayName}(${it.dairy === 'milk' ? '우유' : '유제품'})`)
  );
  console.log(`유제품 음식: ${dairyRows.join(', ')}`);
  console.log(`곁들임 유제품: ${sides.filter((x) => x.dairy).map((x) => `${x.name}(${x.dairy})`).join(', ')}`);
  if (swapFood) {
    const p = swapFood.food.per100;
    console.log(`우유 대신: ${swapFood.displayName} ← ${swapFood.food.name} (100ml당 ${p.kcal}kcal · 단백질 ${p.proteinG}g)`);
  }
  console.log(`달콤한 식단 (두부·닭가슴살 곁들임 제외): ${out.filter((t) => t.sweet).map((t) => t.id).join(', ')}`);
  // 단백질간식: 기본 양 기준 단백질 10g 이상인지
  const PROTEIN_SNACK_MIN = 10;
  const proteinRows = out
    .filter((t) => t.category === '단백질간식')
    .map((t) => {
      const p = t.items.reduce((sum, it) => sum + ((it.food.per100.proteinG ?? 0) * it.baseG) / 100, 0);
      const k = t.items.reduce((sum, it) => sum + ((it.food.per100.kcal ?? 0) * it.baseG) / 100, 0);
      return [t.id, t.name, t.items.map((it) => `${it.displayName} ${it.baseG}${it.food.basisUnit}`).join(' + '), Math.round(k), Math.round(p * 10) / 10, p >= PROTEIN_SNACK_MIN ? 'OK' : '⚠ 10g 미만'];
    });
  console.log(`
단백질간식 단백질 확인 (기본 양 기준, ${PROTEIN_SNACK_MIN}g 이상)`);
  printTable(proteinRows, ['id', '식단', '음식', 'kcal', '단백질g', '확인'], 60);
  console.log(`
태그 (자동 기준: 고단백 = 단백질 칼로리 ${HIGH_PROTEIN_RATIO * 100}% 이상, 저탄수 = 탄수 칼로리 ${LOW_CARB_RATIO * 100}% 미만, 기본 양·곁들임 제외)`);
  printTable(tagRows, ['id', '식단', '단백질%', '탄수%', '태그', '메모'], 60);
  console.log('태그별 개수: ' + TAG_ORDER.map((tag) => `${tag} ${out.filter((t) => t.tags.includes(tag)).length}`).join(' · '));
  // 음식 역할 표 (아침·점심·저녁 양 맞추기 기준)
  const ROLE_NAME = { protein: '단백질', carb: '탄수', veg: '채소', soup: '국', drink: '음료', dish: '한그릇', other: '기타' };
  console.log('\n음식 역할 (칼로리가 모자라면 탄단지 중 목표보다 가장 모자란 쪽을 늘림, 많으면 탄수부터 줄임)');
  for (const t of out) {
    const desc = t.items.map((it) => `${it.displayName}:${ROLE_NAME[it.role]}${it.carbKind === 'rice' ? '(밥)' : it.carbKind === 'noodle' ? '(면)' : ''}${it.fixed ? '(고정)' : ''}`).join(', ');
    console.log(`  ${t.id} ${t.name}${t.mainType ? ` [${t.mainType}]` : ''}: ${desc}`);
  }
  const koreanIds = out.filter((t) => t.tags.includes('한식')).map((t) => t.id);
  console.log(`
한식 식단 (${koreanIds.length}개): ${koreanIds.join(', ')}`);
  const ml = out.flatMap((t) => t.items.filter((it) => it.food.basisUnit === 'ml').map((it) => `${t.id} ${it.food.name}`));
  console.log(`\nml 기준으로 남은 식단 음식 (국물·음료만 있어야 함): ${ml.join(', ') || '없음'}`);
  console.log(`\n✅ ${path.relative(ROOT, OUT_FILE)} 저장 (식단 ${out.length}개 · 곁들임 ${sides.length}개)`);
}

main().catch((e) => {
  console.log('❌ ' + hide(e.message));
  process.exit(1);
});
