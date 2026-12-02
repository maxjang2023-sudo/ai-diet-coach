// 운동 기록을 화면에 보여줄 짧은 문장으로 바꾸는 곳. (숫자만, 판정 문구 없음)

import { STRENGTH, summarizeSets } from './exercise-stats';
import { formatNumber } from './number-input';

const kg = (n) => formatNumber(n, 2);
const count = (n) => formatNumber(n, 0);

// "60kg" 또는 "50~60kg" (무게가 없으면 '')
function weightText(s) {
  if (s.minWeightKg === null) return '';
  return s.minWeightKg === s.maxWeightKg
    ? `${kg(s.minWeightKg)}kg`
    : `${kg(s.minWeightKg)}~${kg(s.maxWeightKg)}kg`;
}

// "10회" 또는 "8~10회" (횟수가 없으면 '')
function repsText(s) {
  if (s.minReps === null) return '';
  return s.minReps === s.maxReps ? `${count(s.minReps)}회` : `${count(s.minReps)}~${count(s.maxReps)}회`;
}

// 무게·횟수 부분. 세트마다 무게가 다르면 무게 범위만: "50~60kg"
function loadText(s) {
  const w = weightText(s);
  const sameWeight = s.minWeightKg !== null && s.minWeightKg === s.maxWeightKg;
  if (w && !sameWeight) return w;
  const r = repsText(s);
  return [w, r].filter(Boolean).join(' × ');
}

// 목록용: "4세트 · 60kg × 10회 · 볼륨 2,400kg" / "4세트 · 50~60kg · 볼륨 2,200kg"
// 완료 안 한 세트가 있으면 "4세트 (완료 3)"
export function describeSets(sets) {
  const s = summarizeSets(sets);
  if (!s.setCount) return '';
  const parts = [
    s.completedCount < s.setCount ? `${s.setCount}세트 (완료 ${s.completedCount})` : `${s.setCount}세트`,
  ];
  const load = loadText(s);
  if (load) parts.push(load);
  if (s.volumeKg !== null) parts.push(`볼륨 ${formatNumber(s.volumeKg, 1)}kg`);
  return parts.join(' · ');
}

// "지난번" 표시용: "60kg × 10회 × 4세트" / "50~60kg × 8~10회 × 4세트"
export function describeLastTime(sets) {
  const s = summarizeSets(sets);
  if (!s.setCount) return '';
  return [weightText(s), repsText(s), `${s.setCount}세트`].filter(Boolean).join(' × ');
}

// 유산소·하이록스: "30분 · 5km"
export function describeCardio(entry) {
  const parts = [];
  if (entry.durationMin !== null && entry.durationMin !== undefined) {
    parts.push(`${formatNumber(entry.durationMin, 1)}분`);
  }
  if (entry.distanceKm !== null && entry.distanceKm !== undefined) {
    parts.push(`${formatNumber(entry.distanceKm, 2)}km`);
  }
  return parts.join(' · ');
}

// 구분에 맞는 한 줄 설명
export function describeExercise(entry) {
  if (entry.category === STRENGTH) return describeSets(entry.sets);
  if (entry.category === '유산소' || entry.category === '하이록스') return describeCardio(entry);
  return [describeSets(entry.sets), describeCardio(entry)].filter(Boolean).join(' · ');
}
