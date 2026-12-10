// 운동 사전 (18일차): data/exercise-dictionary.json (트레이너 검토 완료, 사람이 고치는 파일)
// 이름·다른 이름(aliases)으로 운동 찾기. 화면과 상관없는 순수 계산만 둔다.
//   예전 기록 이름(예: "데드리프트")도 aliases 로 같은 운동(예: "컨벤셔널 데드리프트")으로 본다.

import dictionaryData from '../data/exercise-dictionary.json';
import { exercisesByBrandWords } from './equipment-search';

export const EXERCISES = dictionaryData.exercises;

const BY_NAME = new Map(EXERCISES.map((e) => [e.name, e]));
// 이름·다른 이름 → 사전 항목
const BY_ANY = new Map();
for (const e of EXERCISES) {
  for (const n of [e.name, ...(e.aliases ?? [])]) if (!BY_ANY.has(n)) BY_ANY.set(n, e);
}

// 앱 이름으로만 찾기
export const exerciseByName = (name) => BY_NAME.get((name ?? '').trim()) ?? null;

// 이름 또는 다른 이름으로 찾기 (없으면 null)
export const findExercise = (name) => BY_ANY.get((name ?? '').trim()) ?? null;

// 같은 운동으로 보는 이름들 (사전에 없으면 그 이름 하나)
export function sameExerciseNames(name) {
  const trimmed = (name ?? '').trim();
  const e = findExercise(trimmed);
  if (!e) return trimmed ? [trimmed] : [];
  return [...new Set([e.name, ...(e.aliases ?? []), trimmed])];
}

// 두 이름이 같은 운동인지 (이름 또는 다른 이름 중 하나라도 같으면)
export function isSameExercise(a, b) {
  const x = (a ?? '').trim();
  const y = (b ?? '').trim();
  if (!x || !y) return false;
  if (x === y) return true;
  const e = findExercise(x);
  return Boolean(e) && e === findExercise(y);
}

// 시간(초)으로 하는 운동인지 (플랭크 등). 운동 수정 화면이 "초" 입력으로 바꿀 때
export const isTimedExerciseName = (name) => findExercise(name)?.measure === 'sec';

// 주운동으로 쓰이는 운동인지 (루틴이 아닌 기록의 휴식 시간: 주운동 90초 · 그 밖 60초)
export const isMainExerciseName = (name) => Boolean(findExercise(name)?.roles?.includes('주운동'));

// ───── 종목 이름 찾기 (운동 추가·수정 화면에서 글자를 치는 동안) ─────
// 띄어쓰기·대소문자를 무시하고 비교한다. 예: "레그컬" → "라잉 레그 컬"
const squash = (s) => (s ?? '').replace(/\s+/g, '').toLowerCase();

// 구분에 맞는 사전 운동: 근력은 유산소가 아닌 것, 유산소·하이록스는 유산소, 기타는 전부
function dictionaryFor(category) {
  if (category === '근력') return EXERCISES.filter((e) => e.part !== '유산소');
  if (category === '유산소' || category === '하이록스') return EXERCISES.filter((e) => e.part === '유산소');
  return EXERCISES;
}

// query 가 들어간 종목 이름 (최대 limit 개). 예전에 입력한 이름(previous) 먼저, 그다음 운동 사전.
//   같은 운동(사전의 다른 이름 포함)은 한 번만. 각 묶음 안에서는 글자가 앞쪽에서 맞는 것부터
export function searchExerciseNames(query, { previous = [], category, limit = 5 } = {}) {
  const q = squash(query);
  if (!q) return [];
  const score = (names) => {
    const hits = names.map((n) => squash(n).indexOf(q)).filter((i) => i >= 0);
    return hits.length ? Math.min(...hits) : -1;
  };
  const ranked = (list) =>
    list
      .map((item) => ({ ...item, at: score(item.match) }))
      .filter((item) => item.at >= 0)
      .sort((a, b) => a.at - b.at);

  const mine = ranked(previous.map((name) => ({ name, match: [name] })));
  const dict = ranked(dictionaryFor(category).map((e) => ({ name: e.name, match: [e.name, ...(e.aliases ?? [])] })));

  // 이름으로 찾은 것 다음에, 머신 브랜드로 찾은 것 (예: "해머 하이로우", "파나타 펜듈럼")
  const allowed = new Set(dictionaryFor(category).map((e) => e.name));
  const byBrand = exercisesByBrandWords(query).filter((name) => allowed.has(name)).map((name) => ({ name }));

  const result = [];
  const seen = new Set();
  for (const { name } of [...mine, ...dict, ...byBrand]) {
    const key = findExercise(name)?.name ?? name.trim(); // 같은 운동이면 같은 key
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(name);
    if (result.length >= limit) break;
  }
  return result;
}
