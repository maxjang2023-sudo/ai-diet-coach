// 운동 사전 (18일차): data/exercise-dictionary.json (트레이너 검토 완료, 사람이 고치는 파일)
// 이름·다른 이름(aliases)으로 운동 찾기. 화면과 상관없는 순수 계산만 둔다.
//   예전 기록 이름(예: "데드리프트")도 aliases 로 같은 운동(예: "컨벤셔널 데드리프트")으로 본다.

import dictionaryData from '../data/exercise-dictionary.json';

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
