// 끼니 식단 추천 계산 모음 (화면과 상관없는 순수 계산, AI 안 씀).
// 식단 목록은 lib/meal-templates.json (scripts/build-meal-templates.js 가 foods 에서 영양값을 채워 만든 파일).
// 영양값은 lib/food-nutrition.js 의 nutritionForAmount 로 계산한다 (기록 저장 때와 같은 계산).
// 판정 문구 없이 숫자만 만든다.

import { amountLabel, nutritionForAmount, unitOf } from './food-nutrition';
import templatesData from './meal-templates.json';
import { formatNumber } from './number-input';

export const MEAL_TEMPLATES = templatesData.templates;
export const MEAL_SIDES = templatesData.sides ?? []; // 곁들임 (삶은달걀·우유·바나나·두부·닭가슴살·견과류·고구마), 각 1개씩
export const MAX_SIDES = { 아침: 2, 점심: 2, 저녁: 2, 간식: 1 }; // 끼니별 곁들임 최대 개수
export const RECOMMEND_MEMO_PREFIX = '추천: ';
export const MIN_RECOMMEND_KCAL = 150; // 끼니 남은 권장 칼로리가 이보다 적으면 추천 없이 숫자만
export const KCAL_TOLERANCE = 0.1; // 목표 칼로리 ±10% 안에 맞춘다
export const ADJUST_MIN = 0.5; // 조절 가능한 음식: 원래 양의 50%~150%
export const ADJUST_MAX = 1.5;
export const PAGE_SIZE = 3;

// 점수 비중
const KCAL_WEIGHT = 1;
const PROTEIN_WEIGHT = { 기본: 1, 'GLP-1': 2, 유지기: 1 };
const RECENT_PENALTY = 1; // 최근 3일에 같은 식단으로 기록했으면 빼는 점수
const SIDE_PENALTY = 0.15; // 곁들임 1개당 빼는 점수: 곁들임 없이 맞는 식단이 있으면 그쪽이 먼저
// 끼니별 단백질 비중 배수: 간식은 단백질 채우기가 주목적이라 점심·저녁보다 높게 (모드 비중에 곱한다)
const MEAL_PROTEIN_FACTOR = { 아침: 1, 점심: 1, 저녁: 1, 간식: 1.5 };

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

// 점수: 칼로리가 목표에 가까울수록(0~1) + 끼니 단백질 목표를 채울수록(0~1, 비중은 모드별)
//   proteinTargetG 가 없거나 0 이면 단백질 점수는 0 (칼로리만 본다)
function baseScore(totals, targetKcal, proteinTargetG, proteinWeight) {
  const kcalScore = 1 - Math.abs(totals.kcal - targetKcal) / (targetKcal * KCAL_TOLERANCE);
  const proteinScore = proteinTargetG ? Math.min(1, totals.proteinG / proteinTargetG) : 0;
  return { kcalScore, proteinScore, value: KCAL_WEIGHT * kcalScore + proteinWeight * proteinScore };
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
    side: { id: side.id, name: displayName },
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
    sideCount: sideLines.length,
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

// ───────── 아침·점심·저녁: 다이어트 기본 식단 기준 ─────────
export const MAIN_MEALS = ['아침', '점심', '저녁'];
const RICE_OPTIONS = [105, 140, 210]; // 밥: 1/2공기 · 2/3공기 · 1공기 (최대 1공기)
const PROTEIN_MAX = 1.5; // 단백질 메인: 최대 150%
const VEG_MAX = 1.5; // 채소: 최대 150%
export const MIN_PROTEIN_RATIO = 0.2; // 카드 합계 칼로리 중 단백질 20% 미만이면 뺀다
const EXCLUDED_MAIN_TYPES = ['튀김', '크림'];
const MAIN_SIDE_ROLES = ['protein']; // 단백질 곁들임 (탄수 곁들임은 식단에 탄수 메뉴가 없을 때만)

const hasCarbMenu = (template) => template.items.some((it) => it.role === 'carb' || it.role === 'dish');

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
// 단계별로 쓸 수 있는 양: 0 그대로(탄수 줄이기만) → 1 단백질 메인 늘리기 → 2 단백질 곁들임 → 3 채소 늘리기 → 4 밥·면 늘리기
function optionsAtStage(item, stage) {
  if (item.role === 'protein') return stage >= 1 ? proteinUpOptions(item) : [item.baseG];
  if (item.role === 'veg') return stage >= 3 ? vegUpOptions(item) : [item.baseG];
  if (item.role === 'carb') return carbOptions(item, stage >= 4);
  return [item.baseG];
}

/*
  아침·점심·저녁 식단 맞추기 (다이어트 기본 식단 기준)
  - 메인이 튀김·크림이면 뺀다 (reason: 'heavy')
  - 칼로리가 모자라면 이 순서로 채운다. 앞 단계로 맞출 수 있으면 뒤 단계는 쓰지 않는다:
      1 단백질 메인 양 (최대 150%) → 2 단백질 곁들임 (최대 2개) → 3 채소 (최대 150%) → 4 밥 (최대 1공기)·면 (1인분, 곱빼기 없음)
    칼로리가 많으면 밥·탄수부터 줄인다 (밥 최소 1/2공기, 그 밖 탄수 최소 50%). 단계 0~3 에서는 탄수를 늘리지 않는다.
  - 곁들임: 단백질 곁들임만 (삶은달걀·두부·닭가슴살·우유). 탄수 곁들임(고구마·바나나)은 식단에 탄수 메뉴가 없을 때만.
    음료·달걀·이미 있는 음식 중복 규칙은 그대로.
  - 결과 카드의 단백질이 칼로리의 20% 미만이면 쓰지 않는다 (맞는 게 없으면 reason: 'protein')
  결과: { fit, stage, reason }  fit 은 fitTemplate 과 같은 모양 (+ stage), 못 맞추면 fit = null, reason = 'heavy' | 'protein' | 'kcal'
*/
export function fitMainMeal(template, targetKcal, opts = {}) {
  if (EXCLUDED_MAIN_TYPES.includes(template.mainType)) return { fit: null, stage: null, reason: 'heavy' };
  if (!isNum(targetKcal) || targetKcal <= 0) return { fit: null, stage: null, reason: 'kcal' };
  const tolerance = targetKcal * KCAL_TOLERANCE;
  const items = template.items;

  // 곁들임 후보
  const hasDrink = items.some((it) => it.drink);
  const hasEgg = items.some((it) => it.egg);
  const carbMenu = hasCarbMenu(template);
  const sides = MEAL_SIDES.filter(
    (sd) =>
      sd.meals.includes(opts.mealType) &&
      (MAIN_SIDE_ROLES.includes(sd.role) || (sd.role === 'carb' && !carbMenu)) &&
      !(hasDrink && sd.drink) &&
      !(hasEgg && sd.egg) &&
      !items.some((it) => it.food.id === sd.food.id)
  );
  const sideNut = sides.map((sd) => nutritionForAmount(sd.food, sd.baseG));
  const allSets = sideSets(sides.map((sd, i) => i), MAX_SIDES[opts.mealType] ?? 0); // 곁들임 번호 묶음

  // 음식 × 양 → 영양 (미리 계산해서 조합마다 더하기만)
  const nutCache = new Map();
  const nutOf = (i, amount) => {
    const key = `${i}:${amount}`;
    if (!nutCache.has(key)) nutCache.set(key, nutritionForAmount(items[i].food, amount));
    return nutCache.get(key);
  };

  let sawKcalFit = false;
  for (let stage = 0; stage <= 4; stage += 1) {
    const optionLists = items.map((it) => optionsAtStage(it, stage));
    const setList = stage < 2 ? [[]] : stage === 2 ? allSets : [[], ...allSets];
    const best = new Map(); // 곁들임 조합별 가장 좋은 것
    for (const amounts of combinations(optionLists)) {
      let kcal = 0, protein = 0, change = 0;
      amounts.forEach((a, i) => {
        const n = nutOf(i, a);
        kcal += n.kcal ?? 0;
        protein += n.proteinG ?? 0;
        change += Math.abs(a - items[i].baseG) / items[i].baseG;
      });
      for (const set of setList) {
        let k = kcal, p = protein;
        for (const si of set) { k += sideNut[si].kcal ?? 0; p += sideNut[si].proteinG ?? 0; }
        if (Math.abs(k - targetKcal) > tolerance) continue;
        sawKcalFit = true;
        if (k <= 0 || (p * 4) / k < MIN_PROTEIN_RATIO) continue;
        const score =
          baseScore({ kcal: k, proteinG: p }, targetKcal, opts.proteinTargetG ?? null, opts.proteinWeight ?? 1).value -
          SIDE_PENALTY * set.length -
          0.01 * change;
        const key = set.join('+');
        if (!best.has(key) || score > best.get(key).score) best.set(key, { amounts, set, score });
      }
    }
    if (best.size) {
      const list = [...best.values()]
        .sort((a, b) => b.score - a.score)
        .map(({ amounts, set }) => ({ ...toFit(template, [...itemLines(template, amounts), ...set.map((si) => sideLine(sides[si]))], targetKcal), stage }));
      return { fit: { ...list[0], variants: list }, stage, reason: null };
    }
  }
  return { fit: null, stage: null, reason: sawKcalFit ? 'protein' : 'kcal' };
}

// 카드 근거 한 줄 (숫자만): "단백질 24% · 채소 2가지 · 밥 1공기"
//   채소 = 역할이 채소인 음식 수 (김치 포함), 밥 = 밥 양 / 면 = 1인분 / 그 밖 탄수는 첫 번째 탄수 음식 양
export function basisText(rec, mealType) {
  const parts = [];
  if (rec.kcal > 0) parts.push(`단백질 ${Math.round((rec.proteinG * 400) / rec.kcal)}%`);
  const food = rec.lines.filter((l) => !l.side);
  if (MAIN_MEALS.includes(mealType)) parts.push(`채소 ${food.filter((l) => l.item.role === 'veg').length}가지`);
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
     목표 ±10% 안에서 가장 가까운 조합 (같으면 원래 양에서 덜 바뀐 쪽).
  2) 그래도 못 맞추고, 최대(150%)로 늘려도 목표 −10% 에 못 미치면
     → 밥·면·빵은 최대 양으로 두고, 곁들임을 최대 2개(간식 1개)까지 더해서 ±10% 안에 맞춘다.
     - 그 끼니에 어울리는 곁들임만, 식단에 이미 있는 음식은 빼고, 같은 곁들임은 1개만
     - 식단에 음료(우유·두유 등)가 있으면 음료 곁들임은 빼기
     - 식단에 달걀 메뉴(달걀프라이·달걀말이·구운란 등)가 있으면 달걀 곁들임(삶은달걀)은 빼기
     - 맞는 조합이 여러 개면 점수(칼로리 근접 + 단백질 채움 − 곁들임 개수) 높은 순
       → 남은 단백질이 많을수록 단백질 많은 곁들임이 먼저
  못 맞추면 null.
  opts: { mealType, proteinTargetG, proteinWeight } (곁들임 고를 때만 씀. mealType 이 없으면 곁들임 안 씀)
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

  // 1) 양 조절만
  let plain = null;
  for (const amounts of combinations(template.items.map(amountOptions))) {
    const lines = itemLines(template, amounts);
    const diff = totalsOf(lines).kcal - targetKcal;
    if (Math.abs(diff) > tolerance) continue;
    const change = template.items.reduce((s, item, i) => s + Math.abs(amounts[i] - item.baseG) / item.baseG, 0);
    if (!plain || Math.abs(diff) < Math.abs(plain.diff) || (Math.abs(diff) === Math.abs(plain.diff) && change < plain.change)) {
      plain = { lines, diff, change };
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

  const hasDrink = template.items.some((it) => it.drink);
  const hasEgg = template.items.some((it) => it.egg);
  const sides = MEAL_SIDES.filter(
    (s) =>
      s.meals.includes(opts.mealType) &&
      !(hasDrink && s.drink) &&
      !(hasEgg && s.egg) &&
      !template.items.some((it) => it.food.id === s.food.id)
  );
  const variants = [];
  for (const set of sideSets(sides, MAX_SIDES[opts.mealType] ?? 0)) {
    const lines = [...maxLines, ...set.map(sideLine)];
    const totals = totalsOf(lines);
    if (Math.abs(totals.kcal - targetKcal) > tolerance) continue;
    const score =
      baseScore(totals, targetKcal, opts.proteinTargetG ?? null, opts.proteinWeight ?? 1).value - SIDE_PENALTY * set.length;
    variants.push({ fit: toFit(template, lines, targetKcal), score });
  }
  if (!variants.length) return null;
  variants.sort((a, b) => b.score - a.score || Math.abs(a.fit.diffKcal) - Math.abs(b.fit.diffKcal));
  const list = variants.map((v) => v.fit);
  return { ...list[0], variants: list };
}

// 끼니 단백질 몫: 아직 안 먹은 끼니들 중 이 끼니의 비율 (칼로리 재배분과 같은 비율)
//   plan: lib/meal-plan.js 의 planMealTargets() 결과
export function mealShareOf(plan, mealType) {
  const meal = plan?.meals?.find((m) => m.label === mealType);
  if (!meal || meal.eaten) return null;
  const total = plan.meals.filter((m) => !m.eaten).reduce((s, m) => s + m.ratio, 0);
  return total > 0 ? meal.ratio / total : null;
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
      for (const [newCategory, level] of tries) {
        idx = rest.findIndex(
          (r) =>
            allowed(r) &&
            (!newCategory || !usedCategories.has(r.template.category)) &&
            findVariant(r, usedSides, usedKeys, level) !== null
        );
        if (idx !== -1) {
          pick = findVariant(rest[idx], usedSides, usedKeys, level);
          break;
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
    mealType:          '아침' | '점심' | '저녁' | '간식'
    mealKcal:          그 끼니 남은 권장 칼로리 (planMealTargets 의 recommendedKcal 그대로, 없으면 null)
    remainingProteinG: 오늘 남은 단백질 (목표 − 먹은 양, 없으면 null)
    proteinShare:      이 끼니 몫 비율 (mealShareOf)
    mode:              '기본' | 'GLP-1' | '유지기'
    koreanPref:        '낮음' | '보통' | '높음' (프로필 한식 비중, 없으면 '보통'. 간식은 영향 없음)
    recentMeals:       최근 3일 식사 기록 (lib/storage 의 식사 기록 모양, memo 로 같은 식단 확인)
  (목표 칼로리 자체를 모르는 경우는 화면에서 먼저 따로 안내한다)
  결과:
    { status: 'too-low', mealKcal }                   150kcal 미만 → 숫자만 표시
    { status: 'ok', mealKcal, proteinTargetG, pages, excluded } pages: [[추천, 추천, 추천], ...] (비어 있을 수 있음)
      excluded: 아침·점심·저녁 기준(튀김·크림 / 단백질 20% 미만 / 칼로리 못 맞춤) 때문에 빠진 식단
  추천 = 맞춘 결과(곁들임 조합 하나) + { score, proteinScore, kcalScore, recent, korean, diet, basis }
    basis: 카드 근거 한 줄 ("단백질 24% · 채소 2가지 · 밥 1공기")
  점수 = 칼로리 근접 + 단백질 채움 × (모드 비중 × 끼니 배수) − 곁들임 개수 − 최근 3일 같은 식단
  한식 비중·식단식은 점수가 아니라 묶음(3개)을 나눌 때 개수 규칙으로 (PAGE_RULES)
*/
export function recommendMeals({ mealType, mealKcal, remainingProteinG, proteinShare, mode, koreanPref, recentMeals }) {
  const kcal = isNum(mealKcal) ? Math.max(0, mealKcal) : 0; // 남은 칼로리가 0 이하면 권장이 null → 0
  if (kcal < MIN_RECOMMEND_KCAL) return { status: 'too-low', mealKcal: kcal };

  const proteinTargetG =
    isNum(remainingProteinG) && isNum(proteinShare) ? Math.max(0, Math.round(remainingProteinG * proteinShare)) : null;
  const proteinWeight = (PROTEIN_WEIGHT[mode] ?? 1) * (MEAL_PROTEIN_FACTOR[mealType] ?? 1);

  const results = [];
  const excluded = []; // 아침·점심·저녁 기준 때문에 빠진 식단: { template, reason: 'heavy' | 'protein' | 'kcal' }
  for (const template of MEAL_TEMPLATES) {
    if (!template.meals.includes(mealType)) continue;
    let fit;
    if (MAIN_MEALS.includes(mealType)) {
      const r = fitMainMeal(template, kcal, { mealType, proteinTargetG, proteinWeight });
      fit = r.fit;
      if (!fit) excluded.push({ template, reason: r.reason });
    } else {
      fit = fitTemplate(template, kcal, { mealType, proteinTargetG, proteinWeight });
    }
    if (!fit) continue;
    const recent = recentlyUsed(template, recentMeals);
    const korean = isKoreanTemplate(template);
    const diet = isDietTemplate(template);
    // 조합마다 점수 (곁들임 조합 순서는 fitTemplate 이 정한 순서 그대로)
    const variants = fit.variants.map((v) => {
      const { kcalScore, proteinScore, value } = baseScore(v, kcal, proteinTargetG, proteinWeight);
      const score = value - SIDE_PENALTY * v.sideCount - (recent ? RECENT_PENALTY : 0);
      return { ...v, kcalScore, proteinScore, recent, korean, diet, score, basis: basisText(v, mealType) };
    });
    results.push({ ...variants[0], variants });
  }
  results.sort((a, b) => b.score - a.score || Math.abs(a.diffKcal) - Math.abs(b.diffKcal));
  return { status: 'ok', mealKcal: kcal, proteinTargetG, pages: arrangePages(results, pageRuleFor(mealType, koreanPref)), excluded };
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
