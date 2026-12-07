// 아침·저녁 알림 문구 만들기 (AI 안 씀, 코드로만 만든다).
// 화면·알림 예약과 상관없는 순수 계산만 둔다. 예약은 lib/notifications.js 가 한다.
// 규칙: 판정·경고 문구 없음 ("좋아요/나빠요", "초과" 등 금지). 숫자와 할 일만.

import { daysBetween } from './date';
import { doneExercises } from './exercise-stats';
import { MEAL_TYPES } from './meal-plan';
import { formatNumber, formatSigned } from './number-input';

export const MORNING_TITLE = '아침 미션';
export const EVENING_TITLE = '저녁 체크인';
export const WEEKLY_TITLE = '주간 리포트';

// 날짜에 따라 하루에 하나씩 돌아가는 미션 목록
export const MORNING_MISSIONS = [
  '단백질 반찬 1가지 먼저 챙기기',
  '물 1L 마시기',
  '근력운동 20분',
  '식사 후 10분 걷기',
  '채소 반찬 한 접시 더하기',
  '먹은 음식 바로 기록하기',
  '스트레칭 10분',
];

// 저녁 체크인에서 확인하는 끼니 (간식은 안 먹는 날도 많아서 빼고 안내)
const CHECK_MEALS = MEAL_TYPES.filter((t) => t !== '간식');

const MISSION_BASE_DATE = '2026-01-01';

// 그날의 미션 (같은 날이면 항상 같은 미션)
export function missionForDate(dateKey) {
  const n = MORNING_MISSIONS.length;
  const index = ((daysBetween(MISSION_BASE_DATE, dateKey) % n) + n) % n;
  return MORNING_MISSIONS[index];
}

/*
  아침 알림 문구
  targets: targetsForProfile() 결과 (없으면 숫자 줄 없이 미션만)
  → { title, body }
*/
export function buildMorningMessage({ dateKey, targets }) {
  const lines = [];
  const kcal = targets?.targetKcal;
  const protein = targets?.protein?.targetG;
  if (Number.isFinite(kcal) && Number.isFinite(protein)) {
    lines.push(`오늘 목표: ${formatNumber(kcal, 0)}kcal · 단백질 ${formatNumber(protein, 0)}g`);
  } else if (Number.isFinite(kcal)) {
    lines.push(`오늘 목표: ${formatNumber(kcal, 0)}kcal`);
  }
  lines.push(`오늘의 미션: ${missionForDate(dateKey)}`);
  return { title: MORNING_TITLE, body: lines.join('\n') };
}

/*
  아직 안 적은 것 목록
  record: 그날 매일 기록 (없으면 null), meals: 그날 식사 기록, exercises: 그날 운동 기록
  → ['체중', '점심·저녁 끼니', '운동(했다면)']
*/
export function missingRecords({ record, meals, exercises }) {
  const missing = [];
  if (!record || record.weightKg === null || record.weightKg === undefined) missing.push('체중');
  const eaten = new Set((meals ?? []).map((m) => m.mealType));
  const notEaten = CHECK_MEALS.filter((t) => !eaten.has(t));
  if (notEaten.length) missing.push(`${notEaten.join('·')} 끼니`);
  if (!doneExercises(exercises).length) missing.push('운동(했다면)'); // 완료한 운동만 (루틴 미리 채우기만 한 것은 안 셈)
  return missing;
}

// 주간 리포트 알림 문구. weightChangeKg: 지난주 체중 평균 - 그 전 주 평균 (없으면 숫자 없이 문구만)
export function buildWeeklyMessage({ weightChangeKg }) {
  const lines = ['지난주 리포트가 준비됐어요'];
  if (Number.isFinite(weightChangeKg)) {
    lines.push(`지난주 체중 평균 변화 ${formatSigned(weightChangeKg, 1)}kg`);
  }
  return { title: WEEKLY_TITLE, body: lines.join('\n') };
}

// 저녁 알림 문구 → { title, body }
export function buildEveningMessage({ record, meals, exercises }) {
  const missing = missingRecords({ record, meals, exercises });
  const second = missing.length
    ? `아직 안 적은 것: ${missing.join(', ')}`
    : '체중·끼니·운동이 모두 적혀 있어요. 컨디션과 메모를 남겨 보세요.';
  return { title: EVENING_TITLE, body: `오늘 기록을 마무리해볼까요?\n${second}` };
}
