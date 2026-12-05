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

/*
  식단 하나를 목표 칼로리에 맞추기.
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
function arrangePages(sorted) {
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
    recentMeals:       최근 3일 식사 기록 (lib/storage 의 식사 기록 모양, memo 로 같은 식단 확인)
  (목표 칼로리 자체를 모르는 경우는 화면에서 먼저 따로 안내한다)
  결과:
    { status: 'too-low', mealKcal }                   150kcal 미만 → 숫자만 표시
    { status: 'ok', mealKcal, proteinTargetG, pages } pages: [[추천, 추천, 추천], ...] (비어 있을 수 있음)
  추천 = fitTemplate 결과(곁들임 조합 하나) + { score, proteinScore, kcalScore, recent }
*/
export function recommendMeals({ mealType, mealKcal, remainingProteinG, proteinShare, mode, recentMeals }) {
  const kcal = isNum(mealKcal) ? Math.max(0, mealKcal) : 0; // 남은 칼로리가 0 이하면 권장이 null → 0
  if (kcal < MIN_RECOMMEND_KCAL) return { status: 'too-low', mealKcal: kcal };

  const proteinTargetG =
    isNum(remainingProteinG) && isNum(proteinShare) ? Math.max(0, Math.round(remainingProteinG * proteinShare)) : null;
  const proteinWeight = PROTEIN_WEIGHT[mode] ?? 1;

  const results = [];
  for (const template of MEAL_TEMPLATES) {
    if (!template.meals.includes(mealType)) continue;
    const fit = fitTemplate(template, kcal, { mealType, proteinTargetG, proteinWeight });
    if (!fit) continue;
    const recent = recentlyUsed(template, recentMeals);
    // 조합마다 점수 (곁들임 조합 순서는 fitTemplate 이 정한 순서 그대로)
    const variants = fit.variants.map((v) => {
      const { kcalScore, proteinScore, value } = baseScore(v, kcal, proteinTargetG, proteinWeight);
      const score = value - SIDE_PENALTY * v.sideCount - (recent ? RECENT_PENALTY : 0);
      return { ...v, kcalScore, proteinScore, recent, score };
    });
    results.push({ ...variants[0], variants });
  }
  results.sort((a, b) => b.score - a.score || Math.abs(a.diffKcal) - Math.abs(b.diffKcal));

  return { status: 'ok', mealKcal: kcal, proteinTargetG, pages: arrangePages(results) };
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
