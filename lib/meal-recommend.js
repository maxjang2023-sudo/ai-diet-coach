// 끼니 식단 추천 계산 모음 (화면과 상관없는 순수 계산, AI 안 씀).
// 식단 목록은 lib/meal-templates.json (scripts/build-meal-templates.js 가 foods 에서 영양값을 채워 만든 파일).
// 영양값은 lib/food-nutrition.js 의 nutritionForAmount 로 계산한다 (기록 저장 때와 같은 계산).
// 판정 문구 없이 숫자만 만든다.
//
// 20일차 탄단지 균형:
//   하루 목표 = 단백질 목표 g + 남은 칼로리를 탄수 65 : 지방 35 (lib/nutrition-targets.js 의 dailyMacroGoal)
//   끼니 목표 = 하루 목표 − 오늘 먹은 양 → 안 먹은 끼니에 칼로리와 같은 비율로 (mealMacroGoalOf)
//   점수 = 칼로리 근접 − 끼니 탄단지 목표와의 차이 − 곁들임 개수 − 최근 3일 같은 식단

import { amountLabel, nutritionForAmount, unitOf } from './food-nutrition';
import { mealTotals } from './meal-plan';
import templatesData from './meal-templates.json';
import { formatNumber } from './number-input';

export const MEAL_TEMPLATES = templatesData.templates;
// 곁들임: 단백질(삶은달걀·우유·무가당 두유·그릭요거트·두부·닭가슴살) / 탄수(바나나·사과·고구마·감자·통밀식빵) / 지방(견과류), 각 1개씩
export const MEAL_SIDES = templatesData.sides ?? [];
export const MAX_SIDES = { 아침: 2, 점심: 2, 저녁: 2, 간식: 1 }; // 끼니별 곁들임 최대 개수
export const RECOMMEND_MEMO_PREFIX = '추천: ';
// 끼니 남은 권장 칼로리가 이보다 적으면 추천 없이 숫자만.
//   20일차: 150 → 100 (하루 1400kcal 이면 간식 몫이 140kcal 라 추천이 안 나와 하루 단백질·칼로리가 모자랐음)
export const MIN_RECOMMEND_KCAL = 100;
export const KCAL_TOLERANCE = 0.1; // 목표 칼로리 ±10% 안에 맞춘다
export const ADJUST_MIN = 0.5; // 조절 가능한 음식: 원래 양의 50%~150%
export const ADJUST_MAX = 1.5;
export const PAGE_SIZE = 3;
export const PROTEIN_CAP = 1.15; // 끼니 단백질이 목표의 115%를 넘으면 단백질 곁들임·메인 양 늘리기 안 함
// 단백질이 끼니 목표에서 많이 벗어난 카드는 보여 주지 않는다 (그런 카드밖에 없을 때만 보여 줌)
//   넘침: 목표의 115% 와 목표 + 5g 를 둘 다 넘음 (간식 목표가 몇 g 뿐일 때 훈제 닭가슴살 같은 카드)
//   부족: 목표의 85% 와 목표 − 5g 둘 다보다 적음 (간식 목표가 8~10g 일 때 사과·찐고구마만 같은 카드)
const PROTEIN_FLOOR = 0.85;
const PROTEIN_SLACK_G = 5;
// 가장 잘 맞는 카드보다 탄단지 차이가 이만큼 넘게 큰 카드는 보여 주지 않는다 (후보가 적은 작은 간식에서 사과만·닭가슴살만 같은 카드가 끼지 않게)
const MACRO_HIDE = 0.5;

// 점수 비중
const KCAL_WEIGHT = 0.3; // 칼로리 근접 (목표와 같으면 1, ±10% 끝이면 0). 칼로리는 ±10% 로 이미 막으니 탄단지를 더 본다
const MACRO_WEIGHT = 2; // 탄단지 차이 (목표와 다른 칼로리 ÷ 끼니 목표 칼로리)
const PROTEIN_WEIGHT = { 기본: 1, 'GLP-1': 2, 유지기: 1 }; // 탄단지 차이 중 단백질 비중 (모드별)
const RECENT_PENALTY = 1; // 최근 3일에 같은 식단으로 기록했으면 빼는 점수
const SIDE_PENALTY = 0.1; // 곁들임 1개당 빼는 점수: 곁들임 없이 맞는 식단이 있으면 그쪽이 먼저

// 유제품 설정 (프로필 dairy_pref)
export const DAIRY_PREF_DEFAULT = '우유 빼기';
export const DAIRY_NO_MILK = '우유 빼기'; // 곁들임 우유 빼고, 식단의 우유는 무가당 두유로
export const DAIRY_ALL = '모두 먹어요'; // 우유는 하루 1번까지만 (그 뒤는 우유 빼기와 같음)
export const DAIRY_NONE = '유제품 모두 빼기'; // 우유 빼기 + 요거트·치즈·유청 단백질이 든 식단·곁들임 빼기


// 한 화면(3개) 묶음 규칙: 한식 개수 + 식단식 개수 (간식 끼니는 규칙 없음)
//   식단식(운동·다이어트 식단)은 모든 비중에서 최소 1개.
//   한식 비중 (프로필 korean_pref):
//     높음: 한식 2개 + 식단식 1개, 첫 카드는 한식 (분류 안 겹치기 규칙보다 개수 규칙이 우선)
//     보통: 한식 1~2개, 식단식 1~2개 (그 안에서는 점수 순서대로). 아침은 첫 카드가 식단식
//     낮음: 한식 최대 1개, 식단식 2개 이상, 첫 카드는 한식 아님
//   맞는 식단이 남지 않았을 때만 규칙을 넘는다. "다른 추천" 묶음도 같은 규칙.
//   (식단 하나는 한 번만 나오므로 같은 식단식이 다음 묶음에 다시 나오지 않는다)
const PAGE_RULES = {
  높음: { korean: [2, 2], diet: [1, 1], first: 'korean' },
  보통: { korean: [1, 2], diet: [1, 2], first: null, firstBreakfast: 'diet' },
  낮음: { korean: [0, 1], diet: [2, PAGE_SIZE], first: 'notKorean' },
};
const KOREAN_PREF_DEFAULT = '보통';

// 한식 식단인지: 식단 tags 의 '한식' (분류가 외식·편의점이어도 한식 태그면 한식)
export const isKoreanTemplate = (template) => Array.isArray(template.tags) && template.tags.includes('한식');
// 식단식인지 (분류)
export const isDietTemplate = (template) => template.category === '식단식';

// 이 끼니의 묶음 규칙 (간식은 null = 규칙 없음)
export function pageRuleFor(mealType, koreanPref) {
  if (mealType === '간식') return null;
  const rule = PAGE_RULES[koreanPref] ?? PAGE_RULES[KOREAN_PREF_DEFAULT];
  const first = mealType === '아침' && rule.firstBreakfast ? rule.firstBreakfast : rule.first;
  return { korean: rule.korean, diet: rule.diet, first };
}

function isNum(n) {
  return n !== null && n !== undefined && Number.isFinite(n);
}
const round1 = (n) => Math.round(n * 10) / 10;

// 메모에 남기는 식단 이름 ("추천: 제육볶음 정식")
export function recommendMemo(templateName) {
  return `${RECOMMEND_MEMO_PREFIX}${templateName}`;
}

export const LARGE_SERVING = 1.5; // 곱빼기 = 1.5인분

// 양 안내: portion = { name: '공기', g: 210 } → 140g 은 "2/3공기", 280g 은 "1과 1/3공기"
// 1/2·1/3·2/3·1/4·3/4 로 딱 떨어지지 않으면 null
// 한 그릇 메뉴: portion = { serving: true, g: 600 } → 600 은 "1인분", 900 은 "곱빼기" (그 밖의 양은 null)
export function portionText(amount, portion) {
  if (!portion || !isNum(amount) || !(portion.g > 0) || amount <= 0) return null;
  const n = amount / portion.g;
  if (portion.serving) {
    if (Math.abs(n - 1) < 0.01) return '1인분';
    if (Math.abs(n - LARGE_SERVING) < 0.01) return '곱빼기';
    return null;
  }
  const whole = Math.floor(n + 1e-6);
  const frac = n - whole;
  if (frac < 0.01) return `${whole}${portion.name}`;
  for (const den of [2, 3, 4]) {
    const top = Math.round(frac * den);
    if (top > 0 && top < den && Math.abs(frac - top / den) < 0.01) {
      return `${whole ? `${whole}과 ` : ''}${top}/${den}${portion.name}`;
    }
  }
  return null;
}

// 조절 가능한 음식의 가능한 양들: 원래 양 ± 조절 단위 × n, 50~150% 안
// 한 그릇 메뉴(serving)는 1인분 또는 곱빼기(1.5인분) 두 가지만
function amountOptions(item) {
  if (item.adjustable && item.serving) return [item.baseG, round1(item.baseG * LARGE_SERVING)];
  if (!item.adjustable || !(item.stepG > 0)) return [item.baseG];
  const min = item.baseG * ADJUST_MIN - 1e-6;
  const max = item.baseG * ADJUST_MAX + 1e-6;
  const list = [];
  for (let a = item.baseG; a >= min && a > 0; a -= item.stepG) list.unshift(round1(a));
  for (let a = item.baseG + item.stepG; a <= max; a += item.stepG) list.push(round1(a));
  return list;
}

// 음식 줄들의 합계 (저장할 때처럼 음식마다 반올림한 값을 더한다)
function totalsOf(lines) {
  const sum = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
  for (const l of lines) for (const k of Object.keys(sum)) sum[k] += l.nutrition[k] ?? 0;
  return { kcal: Math.round(sum.kcal), proteinG: round1(sum.proteinG), carbsG: round1(sum.carbsG), fatG: round1(sum.fatG) };
}

// 모든 양 조합 (조절 가능한 음식이 여러 개면 곱)
function combinations(options) {
  return options.reduce((acc, opts) => acc.flatMap((c) => opts.map((o) => [...c, o])), [[]]);
}

// 곁들임 조합: 1개 / 서로 다른 것 2개 (maxSides 가 1 이면 1개만). 같은 곁들임은 1개만.
function sideSets(sides, maxSides) {
  const sets = [];
  if (maxSides < 1) return sets;
  sides.forEach((s, i) => {
    sets.push([s]);
    if (maxSides < 2) return;
    for (let j = i + 1; j < sides.length; j += 1) sets.push([s, sides[j]]);
  });
  return sets;
}

// 곁들임 한 줄
function sideLine(side) {
  const displayName = side.displayName ?? side.name;
  return {
    item: {
      query: side.query,
      displayName,
      baseG: side.baseG,
      adjustable: false,
      stepG: null,
      portion: side.portion,
      food: side.food,
    },
    amount: side.baseG,
    nutrition: nutritionForAmount(side.food, side.baseG),
    side: { id: side.id, name: displayName, role: side.role },
  };
}

// 화면·확인·저장(food_name)에 쓸 음식: 이름만 식단 목록의 보기 좋은 이름으로 바꾼 복사본.
// id·영양값·단위·1인분 정보는 foods 그대로 (food_id 로 원래 음식을 찾을 수 있다).
// 제조사(brand)는 이름에 붙지 않게 비운다 ("서울우유 (서울우유협동조합…)" → "우유").
export function displayFood(item) {
  const food = item.food;
  if (!item.displayName) return food;
  return { ...food, name: item.displayName, brand: null, originalName: food.name, originalBrand: food.brand ?? null };
}

// 식단 음식 줄 (양 지정)
const itemLines = (template, amounts) =>
  template.items.map((item, i) => ({ item, amount: amounts[i], nutrition: nutritionForAmount(item.food, amounts[i]) }));

// 계산된 줄들 → 화면·저장용 결과 모양
function toFit(template, lines, targetKcal) {
  const totals = totalsOf(lines);
  const sideLines = lines.filter((l) => l.side);
  return {
    template,
    ...totals,
    diffKcal: totals.kcal - targetKcal,
    sideCount: sideLines.filter((l) => l.side.role !== 'veg').length, // 채소 곁들임은 점수 감점·개수에 세지 않음
    sideKey: sideLines.map((l) => l.side.id).sort().join('+'), // 곁들임 조합 이름표 ('' = 곁들임 없음)
    lines: lines.map(({ item, amount, nutrition, side }) => {
      const changed = !side && amount !== item.baseG;
      const food = displayFood(item);
      const unit = unitOf(food);
      const portion = portionText(amount, item.portion);
      return {
        item,
        food,
        amount,
        baseAmount: item.baseG,
        changed,
        nutrition,
        portionText: portion,
        side: side ?? null,
        // "쌀밥 210g → 140g (2/3공기)" / 한 그릇 메뉴는 "물냉면 1인분 → 곱빼기"
        changeText: !changed
          ? null
          : item.serving
            ? `${food.name} 1인분 → ${portion ?? `${formatNumber(amount, 1)}${unit}`}`
            : `${food.name} ${formatNumber(item.baseG, 1)}${unit} → ${formatNumber(amount, 1)}${unit}${portion ? ` (${portion})` : ''}`,
      };
    }),
  };
}


// ───────── 탄단지 ─────────
const MACRO_KEYS = ['proteinG', 'carbsG', 'fatG'];
const MACRO_KCAL = { proteinG: 4, carbsG: 4, fatG: 9 };
const MACRO_ROLE = { proteinG: 'protein', carbsG: 'carb', fatG: 'fat' }; // 늘릴 때 쓰는 음식·곁들임 역할

// 탄단지 차이: 목표와 다른 칼로리 양(단백질·탄수 4, 지방 9 kcal/g, 단백질은 모드 비중을 곱함) ÷ 끼니 목표 칼로리
//   0 이면 목표와 같음. goal 이 없으면 0 (칼로리만 본다)
function macroError(totals, goal, targetKcal, proteinWeight = 1) {
  if (!goal || !(targetKcal > 0)) return 0;
  let sum = 0;
  for (const k of MACRO_KEYS) {
    const w = k === 'proteinG' ? proteinWeight : 1;
    sum += w * MACRO_KCAL[k] * Math.abs((totals[k] ?? 0) - (goal[k] ?? 0));
  }
  return sum / targetKcal;
}

// 점수: 칼로리 근접(0~1) × 비중 − 탄단지 차이 × 비중
function scoreOf(totals, targetKcal, goal, proteinWeight) {
  const kcalScore = 1 - Math.abs(totals.kcal - targetKcal) / (targetKcal * KCAL_TOLERANCE);
  const error = macroError(totals, goal, targetKcal, proteinWeight);
  return { kcalScore, macroError: error, value: KCAL_WEIGHT * kcalScore - MACRO_WEIGHT * error };
}

// 탄단지 칼로리 비율 (%): 탄수·단백질 4, 지방 9 kcal/g 로 나눈 몫 → { carbs, protein, fat } (합계 0 이면 null)
export function macroShares(t) {
  const p = (t.proteinG ?? 0) * 4;
  const c = (t.carbsG ?? 0) * 4;
  const f = (t.fatG ?? 0) * 9;
  const sum = p + c + f;
  if (!(sum > 0)) return null;
  return { carbs: (c * 100) / sum, protein: (p * 100) / sum, fat: (f * 100) / sum };
}

// 목표보다 모자란 순서 (목표 대비 비율이 낮은 것부터). 목표를 모르면 단백질 → 탄수 → 지방
function lackingOrder(totals, goal) {
  if (!goal) return [...MACRO_KEYS];
  const ratio = (k) => (goal[k] > 0 ? (totals[k] ?? 0) / goal[k] : Infinity);
  return [...MACRO_KEYS].sort((a, b) => ratio(a) - ratio(b));
}

// ───────── 유제품·곁들임 조건 ─────────
const MILK_FOOD_IDS = new Set(
  [...MEAL_TEMPLATES.flatMap((t) => t.items), ...MEAL_SIDES].filter((x) => x.dairy === 'milk').map((x) => String(x.food.id))
);
const isMilkMeal = (m) =>
  MILK_FOOD_IDS.has(String(m.foodId)) || (/우유/.test(m.foodName ?? '') && !/두유/.test(m.foodName ?? ''));

/*
  오늘 기록과 유제품 설정 → 추천 조건
    milkOk:      우유를 추천해도 되는지 ('모두 먹어요' 이고 오늘 아직 우유를 안 먹었을 때만)
    noDairy:     요거트·치즈·유청 단백질도 빼는지 ('유제품 모두 빼기')
    usedFoodIds: 오늘 이미 먹은 음식 id (같은 곁들임은 하루 1번만)
*/
export function recommendContext(dairyPref, todayMeals) {
  const pref = [DAIRY_NO_MILK, DAIRY_ALL, DAIRY_NONE].includes(dairyPref) ? dairyPref : DAIRY_PREF_DEFAULT;
  const meals = todayMeals ?? [];
  return {
    dairyPref: pref,
    milkOk: pref === DAIRY_ALL && !meals.some(isMilkMeal),
    noDairy: pref === DAIRY_NONE,
    usedFoodIds: new Set(meals.filter((m) => m.foodId !== null && m.foodId !== undefined).map((m) => String(m.foodId))),
  };
}

const dairyAllowed = (dairy, ctx) => !dairy || (dairy === 'milk' ? ctx.milkOk : !ctx.noDairy);

/*
  유제품 설정 적용: 식단 그대로 / 우유를 무가당 두유로 바꾼 식단 / null (뺌)
    - 요거트·치즈·유청 단백질이 든 식단: '유제품 모두 빼기'면 뺀다
    - 우유가 든 식단: 우유를 추천하면 안 될 때(milkOk 가 아닐 때) 무가당 두유로 바꾼다 (이름도 "우유" → "무가당 두유")
*/
export function applyDairy(template, ctx) {
  if (!ctx) return template;
  const items = template.items;
  if (ctx.noDairy && items.some((it) => it.dairy === 'other')) return null;
  if (ctx.milkOk || !items.some((it) => it.dairy === 'milk')) return template;
  if (items.some((it) => it.dairy === 'milk' && !it.swap)) return null;
  return {
    ...template,
    name: template.name.replace(/저지방우유|우유/g, '무가당 두유'),
    items: items.map((it) =>
      it.dairy === 'milk'
        ? { ...it, query: it.swap.query, displayName: it.swap.displayName, food: it.swap.food, dairy: null, swap: null }
        : it
    ),
  };
}

// 이 식단에 붙일 수 있는 곁들임 (끼니·음료·달걀·이미 있는 음식·달콤한 식단·유제품·오늘 먹은 곁들임)
function sideCandidates(template, mealType, ctx) {
  const items = template.items;
  const hasDrink = items.some((it) => it.drink);
  const hasEgg = items.some((it) => it.egg);
  return MEAL_SIDES.filter(
    (sd) =>
      sd.meals.includes(mealType) &&
      !(hasDrink && sd.drink) &&
      !(hasEgg && sd.egg) &&
      !items.some((it) => it.food.id === sd.food.id) &&
      !(template.sweet && sd.savory) && // 오트밀·요거트 같은 달콤한 식단에는 두부·닭가슴살을 안 붙임
      dairyAllowed(sd.dairy, ctx ?? { milkOk: false, noDairy: false }) &&
      !(ctx?.usedFoodIds?.has(String(sd.food.id))) // 같은 곁들임은 하루 1번만
  );
}

// ───────── 아침·점심·저녁: 다이어트 기본 식단 기준 ─────────
export const MAIN_MEALS = ['아침', '점심', '저녁'];
const RICE_OPTIONS = [105, 140, 210]; // 밥: 1/2공기 · 2/3공기 · 1공기 (최대 1공기)
const PROTEIN_MAX = 1.5; // 단백질 메인: 최대 150%
const VEG_MAX = 1.5; // 채소: 최대 150%
const EXCLUDED_MAIN_TYPES = ['튀김', '크림'];
// 채소 1가지 이상: 이 끼니에 채소(role veg)가 없는 식단은 채소 곁들임 1개를 꼭 붙인다 (아침·간식은 안 함)
export const VEG_REQUIRED_MEALS = ['점심', '저녁'];
// 23일차: 역할은 채소가 아니지만 채소가 많이 든 음식 (이 음식이 있으면 채소 곁들임을 붙이지 않고, 근거의 "채소 n가지"에도 센다)
//   이름은 meal-templates 의 displayName
export const VEG_DISHES = new Set(['비빔밥', '닭가슴살 샐러드', '회덮밥', '소고기 샤브샤브']);
export const hasVeg = (item) => item?.role === 'veg' || VEG_DISHES.has(item?.displayName);

// 단백질 메인 양: 100% → 최대 150%. 개수로 세는 음식은 1개 단위(팩은 반 팩), 아니면 25% 단위
function proteinUpOptions(item) {
  if (item.role !== 'protein' || item.fixed) return [item.baseG];
  const max = item.baseG * PROTEIN_MAX + 1e-6;
  const p = item.portion && !item.portion.serving ? item.portion : null;
  const step = p ? (p.name === '팩' ? p.g / 2 : p.g) : item.baseG * 0.25;
  const list = [];
  for (let a = item.baseG; a <= max; a += step) list.push(round1(a));
  return list;
}
// 채소 양: 100% 또는 150% (김치·깍두기는 그대로)
const vegUpOptions = (item) =>
  item.role === 'veg' && !item.vegFixed && !item.fixed ? [item.baseG, round1(item.baseG * VEG_MAX)] : [item.baseG];
// 탄수 양: 밥은 1/2~1공기, 면(한 그릇)은 1인분만, 그 밖(빵·오트밀·고구마 등)은 조절 단위로 50~150%.
//   up = false 면 원래 양 이하만 (줄이기만)
function carbOptions(item, up) {
  if (item.role !== 'carb' || item.fixed) return [item.baseG];
  if (item.carbKind === 'noodle') return [item.baseG];
  const all = item.carbKind === 'rice' ? RICE_OPTIONS : amountOptions(item);
  return up ? all : all.filter((a) => a <= item.baseG + 1e-6);
}
// 늘려도 되는 역할(up: Set of 'protein' | 'carb' | 'fat')에 따라 쓸 수 있는 양
//   탄수는 언제나 줄일 수 있다. 채소는 무엇이든 늘리는 단계부터 150%까지.
function optionsFor(item, up) {
  if (item.role === 'carb') return carbOptions(item, up.has('carb'));
  if (item.role === 'protein') return up.has('protein') ? proteinUpOptions(item) : [item.baseG];
  if (item.role === 'veg') return up.size ? vegUpOptions(item) : [item.baseG];
  return [item.baseG];
}

/*
  아침·점심·저녁 식단 맞추기 (다이어트 기본 식단 기준)
  - 메인이 튀김·크림이면 뺀다 (reason: 'heavy')
  - 단계 0: 원래 양 (밥·탄수는 줄이기만). 맞으면 끝.
  - 칼로리가 모자라면 탄단지 중 끼니 목표보다 가장 모자란 쪽의 음식을 늘린다 (원래 양 기준으로 모자란 순서):
      단계 1: 가장 모자란 1가지 → 단계 2: 2가지 → 단계 3: 3가지 모두. 앞 단계로 맞출 수 있으면 뒤 단계는 쓰지 않는다.
      단백질 = 단백질 메인 양 (최대 150%) + 단백질 곁들임
      탄수   = 밥 (최대 1공기)·빵·고구마 등 + 탄수 곁들임(과일·고구마·감자·통밀빵). 식단에 탄수 메뉴가 있어도 허용
      지방   = 지방 곁들임(견과류)
      채소는 늘리는 단계부터 150%까지 (김치·깍두기는 그대로). 면(한 그릇)은 1인분만 (곱빼기 없음)
  - 점심·저녁에 채소(role veg)가 없는 식단은 채소 곁들임 1개를 꼭 붙인다 (모든 단계, 칼로리 합계에 넣음, 곁들임 최대 개수·감점에는 안 셈).
  - 단백질을 늘린 조합(메인 양 증가·단백질 곁들임)은 끼니 단백질이 목표의 115%를 넘으면 쓰지 않는다.
  - 같은 단계 안에서는 점수(칼로리 근접 − 탄단지 차이 − 곁들임 수) 높은 순.
  opts: { mealType, macroGoal: { proteinG, carbsG, fatG }, proteinWeight, ctx (recommendContext) }
  결과: { fit, stage, reason }  fit 은 fitTemplate 과 같은 모양 (+ stage), 못 맞추면 fit = null, reason = 'heavy' | 'kcal' | 'veg' (붙일 채소 곁들임 없음)
*/
export function fitMainMeal(template, targetKcal, opts = {}) {
  if (EXCLUDED_MAIN_TYPES.includes(template.mainType)) return { fit: null, stage: null, reason: 'heavy' };
  if (!isNum(targetKcal) || targetKcal <= 0) return { fit: null, stage: null, reason: 'kcal' };
  const tolerance = targetKcal * KCAL_TOLERANCE;
  const items = template.items;
  const goal = opts.macroGoal ?? null;
  const proteinWeight = opts.proteinWeight ?? 1;
  const proteinCap = goal ? goal.proteinG * PROTEIN_CAP : Infinity;

  const candidates = sideCandidates(template, opts.mealType, opts.ctx);
  const sides = candidates.filter((sd) => sd.role !== 'veg');
  const sideNut = sides.map((sd) => nutritionForAmount(sd.food, sd.baseG));
  const allSets = sideSets(sides.map((sd, i) => i), MAX_SIDES[opts.mealType] ?? 0); // 곁들임 번호 묶음
  // 채소 곁들임: 점심·저녁인데 식단에 채소가 없으면 하나를 꼭 붙인다 (붙일 수 있는 게 없으면 이 식단은 뺀다)
  const needVeg = VEG_REQUIRED_MEALS.includes(opts.mealType) && !items.some(hasVeg);
  const vegSides = needVeg ? candidates.filter((sd) => sd.role === 'veg') : [];
  if (needVeg && !vegSides.length) return { fit: null, stage: null, reason: 'veg' };
  const vegChoices = needVeg ? vegSides.map((sd) => ({ side: sd, nut: nutritionForAmount(sd.food, sd.baseG) })) : [null];

  // 음식 × 양 → 영양 (미리 계산해서 조합마다 더하기만)
  const nutCache = new Map();
  const nutOf = (i, amount) => {
    const key = `${i}:${amount}`;
    if (!nutCache.has(key)) nutCache.set(key, nutritionForAmount(items[i].food, amount));
    return nutCache.get(key);
  };

  // 원래 양 기준으로 목표보다 모자란 순서
  const base = { proteinG: 0, carbsG: 0, fatG: 0 };
  items.forEach((it, i) => {
    const n = nutOf(i, it.baseG);
    for (const k of MACRO_KEYS) base[k] += n[k] ?? 0;
  });
  const order = lackingOrder(base, goal).map((k) => MACRO_ROLE[k]);

  for (let stage = 0; stage <= 3; stage += 1) {
    const up = new Set(order.slice(0, stage));
    const optionLists = items.map((it) => optionsFor(it, up));
    const setList = [[], ...(stage === 0 ? [] : allSets.filter((set) => set.every((si) => up.has(sides[si].role))))];
    const best = new Map(); // 곁들임 조합별 가장 좋은 것
    for (const amounts of combinations(optionLists)) {
      const sum = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
      let change = 0;
      let proteinUp = false;
      amounts.forEach((a, i) => {
        const n = nutOf(i, a);
        for (const k of Object.keys(sum)) sum[k] += n[k] ?? 0;
        change += Math.abs(a - items[i].baseG) / items[i].baseG;
        if (items[i].role === 'protein' && a > items[i].baseG + 1e-6) proteinUp = true;
      });
      for (const set of setList) {
        for (const veg of vegChoices) {
          const t = { ...sum };
          let up2 = proteinUp;
          for (const si of set) {
            for (const k of Object.keys(t)) t[k] += sideNut[si][k] ?? 0;
            if (sides[si].role === 'protein') up2 = true;
          }
          if (veg) for (const k of Object.keys(t)) t[k] += veg.nut[k] ?? 0;
          if (Math.abs(t.kcal - targetKcal) > tolerance) continue;
          if (up2 && t.proteinG > proteinCap + 1e-6) continue; // 단백질 115% 넘으면 늘리지 않음
          const score = scoreOf(t, targetKcal, goal, proteinWeight).value - SIDE_PENALTY * set.length - 0.01 * change;
          const key = set.join('+') + (veg ? `|${veg.side.id}` : '');
          if (!best.has(key) || score > best.get(key).score) best.set(key, { amounts, set, veg, score });
        }
      }
    }
    if (best.size) {
      const list = [...best.values()]
        .sort((a, b) => b.score - a.score)
        .map(({ amounts, set, veg }) => {
          const lines = [...itemLines(template, amounts), ...set.map((si) => sideLine(sides[si]))];
          if (veg) lines.push(sideLine(veg.side));
          return { ...toFit(template, lines, targetKcal), stage };
        });
      return { fit: { ...list[0], variants: list }, stage, reason: null };
    }
  }
  return { fit: null, stage: null, reason: 'kcal' };
}

// 카드 근거 한 줄 (숫자만): "탄 52% · 단 21% · 지 27% · 채소 2가지 · 밥 1공기"
//   탄단지 = 카드 합계의 칼로리 비율, 채소 = 역할이 채소인 음식 수 (김치·채소 곁들임 포함, 0가지면 안 씀),
//   밥 = 밥 양 / 면 = 1인분 / 그 밖 탄수는 첫 번째 탄수 음식 양
export function basisText(rec, mealType) {
  const parts = [];
  const shares = macroShares(rec);
  if (shares) {
    parts.push(`탄 ${Math.round(shares.carbs)}% · 단 ${Math.round(shares.protein)}% · 지 ${Math.round(shares.fat)}%`);
  }
  const food = rec.lines.filter((l) => !l.side);
  if (MAIN_MEALS.includes(mealType)) {
    // 채소 = 식단의 채소 + 채소 곁들임. 0가지면 글자를 안 보여 줌
    const vegCount = rec.lines.filter((l) => (l.side ? l.side.role === 'veg' : hasVeg(l.item))).length;
    if (vegCount > 0) parts.push(`채소 ${vegCount}가지`);
  }
  const rice = food.find((l) => l.item.carbKind === 'rice');
  const noodle = food.find((l) => l.item.carbKind === 'noodle');
  const carb = food.find((l) => l.item.role === 'carb');
  if (rice) parts.push(`밥 ${rice.portionText ?? `${formatNumber(rice.amount, 0)}g`}`);
  else if (noodle) parts.push(`면 ${noodle.portionText ?? '1인분'}`);
  else if (carb) parts.push(`${carb.food.name} ${carb.portionText ?? `${formatNumber(carb.amount, 0)}${unitOf(carb.food)}`}`);
  return parts.join(' · ');
}

/*
  식단 하나를 목표 칼로리에 맞추기 (간식 끼니 / 끼니를 모를 때). 아침·점심·저녁은 fitMainMeal.
  1) 조절 가능한 음식(밥·면·빵 등)만 조절 단위로 늘리고 줄여서 (원래 양의 50~150%)
     목표 ±10% 안에서 점수(칼로리 근접 − 탄단지 차이)가 가장 높은 조합 (같으면 원래 양에서 덜 바뀐 쪽).
  2) 그래도 못 맞추고, 최대(150%)로 늘려도 목표 −10% 에 못 미치면
     → 밥·면·빵은 최대 양으로 두고, 곁들임을 최대 2개(간식 1개)까지 더해서 ±10% 안에 맞춘다.
     - 곁들임 조건은 sideCandidates (끼니·음료·달걀·이미 있는 음식·달콤한 식단·유제품·오늘 먹은 곁들임)
     - 단백질 곁들임은 끼니 단백질이 목표의 115%를 넘으면 쓰지 않는다
     - 맞는 조합이 여러 개면 점수(칼로리 근접 − 탄단지 차이 − 곁들임 개수) 높은 순
  못 맞추면 null.
  opts: { mealType, macroGoal, proteinWeight, ctx } (mealType 이 없으면 곁들임 안 씀)
  결과: 가장 좋은 조합 {
    template, kcal, proteinG, carbsG, fatG, diffKcal (합계 − 목표), sideCount, sideKey,
    lines: [{ item, food, amount, baseAmount, changed, nutrition, portionText, changeText, side }]
      food: 보기 좋은 이름으로 바꾼 음식 (displayFood), side: 곁들임이면 { id, name }, 아니면 null
    variants: [같은 모양, ...]  점수 순 다른 곁들임 조합들 (한 화면 카드끼리 곁들임이 겹치지 않게 고를 때 씀)
  }
*/
export function fitTemplate(template, targetKcal, opts = {}) {
  if (MAIN_MEALS.includes(opts.mealType)) return fitMainMeal(template, targetKcal, opts).fit;
  if (!isNum(targetKcal) || targetKcal <= 0) return null;
  const tolerance = targetKcal * KCAL_TOLERANCE;
  const goal = opts.macroGoal ?? null;
  const proteinWeight = opts.proteinWeight ?? 1;

  // 1) 양 조절만
  let plain = null;
  for (const amounts of combinations(template.items.map(amountOptions))) {
    const lines = itemLines(template, amounts);
    const totals = totalsOf(lines);
    if (Math.abs(totals.kcal - targetKcal) > tolerance) continue;
    const change = template.items.reduce((s, item, i) => s + Math.abs(amounts[i] - item.baseG) / item.baseG, 0);
    const score = scoreOf(totals, targetKcal, goal, proteinWeight).value;
    if (!plain || score > plain.score + 1e-9 || (Math.abs(score - plain.score) <= 1e-9 && change < plain.change)) {
      plain = { lines, score, change };
    }
  }
  if (plain) {
    const fit = toFit(template, plain.lines, targetKcal);
    return { ...fit, variants: [fit] };
  }
  if (!opts.mealType) return null;

  // 2) 밥·면·빵을 최대로 늘려도 모자랄 때만 곁들임
  const maxAmounts = template.items.map((item) => {
    const options = amountOptions(item);
    return options[options.length - 1];
  });
  const maxLines = itemLines(template, maxAmounts);
  if (totalsOf(maxLines).kcal >= targetKcal - tolerance) return null; // 넘치거나 조절 단위 때문에 못 맞춤

  const proteinCap = goal ? goal.proteinG * PROTEIN_CAP : Infinity;
  const variants = [];
  for (const set of sideSets(sideCandidates(template, opts.mealType, opts.ctx), MAX_SIDES[opts.mealType] ?? 0)) {
    const lines = [...maxLines, ...set.map(sideLine)];
    const totals = totalsOf(lines);
    if (Math.abs(totals.kcal - targetKcal) > tolerance) continue;
    if (set.some((sd) => sd.role === 'protein') && totals.proteinG > proteinCap + 1e-6) continue;
    const score = scoreOf(totals, targetKcal, goal, proteinWeight).value - SIDE_PENALTY * set.length;
    variants.push({ fit: toFit(template, lines, targetKcal), score });
  }
  if (!variants.length) return null;
  variants.sort((a, b) => b.score - a.score || Math.abs(a.fit.diffKcal) - Math.abs(b.fit.diffKcal));
  const list = variants.map((v) => v.fit);
  return { ...list[0], variants: list };
}

// 끼니 몫: 아직 안 먹은 끼니들 중 이 끼니의 비율 (칼로리 재배분과 같은 비율)
//   plan: lib/meal-plan.js 의 planMealTargets() 결과
export function mealShareOf(plan, mealType) {
  const meal = plan?.meals?.find((m) => m.label === mealType);
  if (!meal || meal.eaten) return null;
  const total = plan.meals.filter((m) => !m.eaten).reduce((s, m) => s + m.ratio, 0);
  return total > 0 ? meal.ratio / total : null;
}

// 끼니 탄단지 목표: (하루 목표 − 오늘 먹은 양, 0 아래면 0) × 이 끼니 몫 → { proteinG, carbsG, fatG }
//   daily: dailyMacroGoal() 결과, dayMeals: 그날 식사 기록. 하루 목표나 몫을 모르면 null
export function mealMacroGoalOf(daily, plan, dayMeals, mealType) {
  const share = mealShareOf(plan, mealType);
  if (!daily || share === null) return null;
  const eaten = mealTotals(dayMeals ?? []);
  const part = (goal, ate) => round1(Math.max(0, goal - (ate ?? 0)) * share);
  return {
    proteinG: part(daily.proteinG, eaten.proteinG),
    carbsG: part(daily.carbsG, eaten.carbsG),
    fatG: part(daily.fatG, eaten.fatG),
  };
}
// 최근 기록에 이 식단 메모가 있는지
function recentlyUsed(template, recentMeals) {
  const memo = recommendMemo(template.name);
  return (recentMeals ?? []).some((m) => (m.memo ?? '').trim() === memo);
}

const sideIds = (v) => v.lines.filter((l) => l.side).map((l) => l.side.id);

// 이 묶음에 넣을 곁들임 조합 고르기 (level 이 클수록 너그럽게):
//   0: 이미 고른 카드들과 곁들임이 하나도 안 겹치는 조합
//   1: 곁들임 조합이 똑같지만 않은 조합 (곁들임 없는 조합은 항상 괜찮음)
//   2: 가장 좋은 조합
function findVariant(rec, usedSides, usedKeys, level) {
  if (level === 0) return rec.variants.find((v) => sideIds(v).every((id) => !usedSides.has(id))) ?? null;
  if (level === 1) return rec.variants.find((v) => !v.sideKey || !usedKeys.has(v.sideKey)) ?? null;
  return rec.variants[0];
}

// 점수가 높은 순서를 3개씩 끊되, 한 묶음(3개) 안에서는
//   - 분류가 겹치지 않게 (남은 식단의 분류가 모자라면 그때만 겹친다)
//   - 곁들임 조합이 똑같지 않게, 가능하면 곁들임끼리도 서로 다르게
//   찾는 순서: 새 분류+곁들임 안 겹침 → 새 분류+조합만 다름 → 곁들임 안 겹침 → 조합만 다름 → 새 분류 → 아무거나
//   (곁들임 조합이 똑같은 카드가 생길 바에는 분류가 겹치는 쪽을 고른다)
// 이 식단이 지금 칸에 들어와도 묶음 규칙을 지킬 수 있는지
//   strict: 최소 개수까지 지킴 / false: 첫 카드·최대 개수만 지킴 (최소를 채울 식단이 남지 않았을 때)
function fitsPageRule(rule, page, slotsInPage, r, strict) {
  if (!rule) return true;
  const i = page.length;
  if (i === 0 && rule.first === 'korean' && !r.korean) return false;
  if (i === 0 && rule.first === 'notKorean' && r.korean) return false;
  if (i === 0 && rule.first === 'diet' && !r.diet) return false;
  const k = page.filter((p) => p.korean).length + (r.korean ? 1 : 0);
  const d = page.filter((p) => p.diet).length + (r.diet ? 1 : 0);
  if (k > rule.korean[1] || d > rule.diet[1]) return false;
  if (!strict) return true;
  // 남은 칸으로 최소 개수를 채울 수 있어야 (한식과 식단식은 겹치지 않음)
  const left = slotsInPage - i - 1;
  return Math.max(0, rule.korean[0] - k) + Math.max(0, rule.diet[0] - d) <= left;
}

// 20일차: 분류 안 겹치기·곁들임 다양하게는 탄단지가 충분히 맞는 카드끼리만
//   (남은 카드 중 가장 잘 맞는 카드보다 탄단지 차이가 0.1 이내 → 없으면 0.2 → 0.3 → 제한 없음)
//   단백질이 끼니 목표를 많이 넘는 카드(overCap)는 그렇지 않은 카드가 남아 있으면 쓰지 않는다.
//   한식 비중·식단식 개수 규칙(pageRule)은 이것보다 먼저 지킨다.
const MACRO_GATES = [0.1, 0.2, 0.3, Infinity];

function arrangePages(sorted, pageRule = null) {
  const rest = [...sorted];
  const pages = [];
  while (rest.length) {
    const page = [];
    const usedCategories = new Set();
    const usedSides = new Set();
    const usedKeys = new Set();
    while (page.length < PAGE_SIZE && rest.length) {
      let idx = -1;
      let pick = null;
      // 이 묶음의 칸 수 (마지막 묶음은 3개보다 적을 수 있음)
      const slotsInPage = Math.min(PAGE_SIZE, page.length + rest.length);
      // 규칙 단계: 최소까지 지킴 → 첫 카드·최대만 → 규칙 없음 (맞는 식단이 남아 있는 가장 엄한 단계)
      const ruleLevel = [true, false].find((strict) =>
        rest.some((r) => fitsPageRule(pageRule, page, slotsInPage, r, strict))
      );
      const allowed = (r) => ruleLevel === undefined || fitsPageRule(pageRule, page, slotsInPage, r, ruleLevel);
      const tries = [
        [true, 0],
        [true, 1],
        [false, 0],
        [false, 1],
        [true, 2],
        [false, 2],
      ];
      const pool = rest.filter(allowed);
      const anyUnder = pool.some((r) => !r.overCap);
      const bestErr = Math.min(...pool.filter((r) => !anyUnder || !r.overCap).map((r) => r.macroError ?? 0));
      search: for (const gate of MACRO_GATES) {
        const good = (r) =>
          gate === Infinity || ((!anyUnder || !r.overCap) && (r.macroError ?? 0) <= bestErr + gate + 1e-9);
        for (const [newCategory, level] of tries) {
          idx = rest.findIndex(
            (r) =>
              allowed(r) &&
              good(r) &&
              (!newCategory || !usedCategories.has(r.template.category)) &&
              findVariant(r, usedSides, usedKeys, level) !== null
          );
          if (idx !== -1) {
            pick = findVariant(rest[idx], usedSides, usedKeys, level);
            break search;
          }
        }
      }
      const [rec] = rest.splice(idx, 1);
      usedCategories.add(rec.template.category);
      for (const l of pick.lines) if (l.side) usedSides.add(l.side.id);
      if (pick.sideKey) usedKeys.add(pick.sideKey);
      page.push(pick);
    }
    pages.push(page);
  }
  return pages;
}


/*
  끼니 식단 추천
  입력:
    mealType:    '아침' | '점심' | '저녁' | '간식'
    mealKcal:    그 끼니 남은 권장 칼로리 (planMealTargets 의 recommendedKcal 그대로, 없으면 null)
    macroGoal:   이 끼니 탄단지 목표 { proteinG, carbsG, fatG } (mealMacroGoalOf, 없으면 null → 칼로리만 본다)
    mode:        '기본' | 'GLP-1' | '유지기'
    koreanPref:  '낮음' | '보통' | '높음' (프로필 한식 비중, 없으면 '보통'. 간식은 영향 없음)
    dairyPref:   '우유 빼기' | '모두 먹어요' | '유제품 모두 빼기' (프로필 유제품, 없으면 '우유 빼기')
    recentMeals: 최근 3일 식사 기록 (lib/storage 의 식사 기록 모양, memo 로 같은 식단 확인)
    todayMeals:  그날 식사 기록 (같은 곁들임 하루 1번·우유 하루 1번 확인)
  (목표 칼로리 자체를 모르는 경우는 화면에서 먼저 따로 안내한다)
  결과:
    { status: 'too-low', mealKcal }                   100kcal 미만 → 숫자만 표시
    { status: 'ok', mealKcal, proteinTargetG, macroGoal, pages, excluded } pages: [[추천, 추천, 추천], ...] (비어 있을 수 있음)
      excluded: 아침·점심·저녁 기준(튀김·크림 / 칼로리 못 맞춤)·유제품 설정·단백질 넘침 때문에 빠진 식단
  추천 = 맞춘 결과(곁들임 조합 하나) + { score, kcalScore, macroError, recent, korean, diet, basis }
    basis: 카드 근거 한 줄 ("탄 52% · 단 21% · 지 27% · 채소 2가지 · 밥 1공기")
  점수 = 칼로리 근접 − 탄단지 차이 (단백질은 모드 비중) − 곁들임 개수 − 최근 3일 같은 식단
  단백질이 끼니 목표를 많이 넘거나(115% 이상이면서 목표 + 5g 이상) 많이 모자란(85% 미만이면서 목표 − 5g 미만) 카드는 빼고 (그런 카드뿐이면 그대로),
  가장 잘 맞는 카드보다 탄단지 차이가 0.5 넘게 큰 카드도 뺀 뒤 점수 순
  한식 비중·식단식은 점수가 아니라 묶음(3개)을 나눌 때 개수 규칙으로 (PAGE_RULES)
*/
export function recommendMeals({ mealType, mealKcal, macroGoal, mode, koreanPref, dairyPref, recentMeals, todayMeals }) {
  const kcal = isNum(mealKcal) ? Math.max(0, mealKcal) : 0; // 남은 칼로리가 0 이하면 권장이 null → 0
  if (kcal < MIN_RECOMMEND_KCAL) return { status: 'too-low', mealKcal: kcal };

  const goal = macroGoal ?? null;
  const proteinTargetG = goal ? Math.round(goal.proteinG) : null;
  const proteinWeight = PROTEIN_WEIGHT[mode] ?? 1;
  const ctx = recommendContext(dairyPref, todayMeals);

  const results = [];
  const excluded = []; // 빠진 식단: { template, reason: 'heavy' | 'kcal' | 'veg' | 'dairy' | 'protein' }
  for (const original of MEAL_TEMPLATES) {
    if (!original.meals.includes(mealType)) continue;
    const template = applyDairy(original, ctx);
    if (!template) {
      excluded.push({ template: original, reason: 'dairy' });
      continue;
    }
    const opts = { mealType, macroGoal: goal, proteinWeight, ctx };
    let fit;
    if (MAIN_MEALS.includes(mealType)) {
      const r = fitMainMeal(template, kcal, opts);
      fit = r.fit;
      if (!fit) excluded.push({ template, reason: r.reason });
    } else {
      fit = fitTemplate(template, kcal, opts);
    }
    if (!fit) continue;
    const recent = recentlyUsed(template, recentMeals);
    const korean = isKoreanTemplate(template);
    const diet = isDietTemplate(template);
    // 조합마다 점수 (곁들임 조합 순서는 fitTemplate 이 정한 순서 그대로)
    const variants = fit.variants.map((v) => {
      const { kcalScore, macroError: error, value } = scoreOf(v, kcal, goal, proteinWeight);
      const score = value - SIDE_PENALTY * v.sideCount - (recent ? RECENT_PENALTY : 0);
      return { ...v, kcalScore, macroError: error, recent, korean, diet, score, basis: basisText(v, mealType) };
    });
    results.push({ ...variants[0], variants });
  }
  const overCap = goal ? Math.max(goal.proteinG * PROTEIN_CAP, goal.proteinG + PROTEIN_SLACK_G) : Infinity;
  const underFloor = goal ? Math.min(goal.proteinG * PROTEIN_FLOOR, goal.proteinG - PROTEIN_SLACK_G) : -Infinity;
  for (const r of results) r.overCap = r.proteinG > overCap || r.proteinG < underFloor; // 단백질이 목표에서 많이 벗어남
  const notOver = results.some((r) => !r.overCap) ? results.filter((r) => !r.overCap) : results;
  const bestErr = Math.min(...notOver.map((r) => r.macroError));
  const shown = notOver.filter((r) => r.macroError <= bestErr + MACRO_HIDE + 1e-9);
  // 23일차: 간식은 목표가 작아(1,400kcal 이면 140kcal) 위 조건으로 3장이 안 될 때가 많음
  //   → 3장이 안 되면 빠진 카드 중 탄단지가 가까운 순으로 채워 3장까지 (칼로리 ±10% 는 그대로 지킴)
  if (mealType === '간식' && shown.length < PAGE_SIZE) {
    const fill = results
      .filter((r) => !shown.includes(r))
      .sort((a, b) => a.macroError - b.macroError || b.score - a.score);
    shown.push(...fill.slice(0, PAGE_SIZE - shown.length));
  }
  for (const r of results) if (!shown.includes(r)) excluded.push({ template: r.template, reason: 'protein' });
  shown.sort((a, b) => b.score - a.score || Math.abs(a.diffKcal) - Math.abs(b.diffKcal));
  return {
    status: 'ok',
    mealKcal: kcal,
    proteinTargetG,
    macroGoal: goal,
    pages: arrangePages(shown, pageRuleFor(mealType, koreanPref)),
    excluded,
  };
}


// "목표 대비 +20kcal" / "목표 대비 −35kcal" / "목표 대비 0kcal"
export function diffText(diffKcal) {
  const n = Math.round(diffKcal);
  if (n === 0) return '목표 대비 0kcal';
  return `목표 대비 ${n > 0 ? '+' : '−'}${formatNumber(Math.abs(n), 0)}kcal`;
}

// 확인 화면에 저장할 양 글자: 양 안내가 있으면 "2/3공기 (140g)", 아니면 기존 방식 ("140g" / "1인분 (400g)")
export function recommendAmountText(food, amount, multiplier, portion) {
  const base = amountLabel(food, amount, multiplier);
  if (isNum(multiplier)) return base;
  const p = portionText(amount, portion);
  return p ? `${p} (${base})` : base;
}
