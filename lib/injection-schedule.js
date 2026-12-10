// 주사 예정일 계산 (GLP-1 모드). 화면·알림이 같이 쓴다.
// 예정일 = 마지막 맞은 날 + 주기 × 1, 2, 3, …
//   예: 마지막 맞은 날 12/7, 주기 7일 → 12/14, 12/21, 12/28, …
// 예정일은 계산만 한다. "맞은 기록"으로 저장하지 않는다.
// 주기·용량은 사용자가 의료진과 정한 값을 그대로 쓴다 (앱이 추천하지 않음).

import { addDays, daysBetween, isDateKey } from './date';

export const INJECTION_INTERVAL_DEFAULT = 7;
export const INJECTION_INTERVAL_MIN = 1;
export const INJECTION_INTERVAL_MAX = 90;

export function isValidInterval(days) {
  return Number.isInteger(days) && days >= INJECTION_INTERVAL_MIN && days <= INJECTION_INTERVAL_MAX;
}

// fromKey 날짜(그날 포함)부터 예정일 count 개. 마지막 맞은 날이 없거나 주기가 이상하면 []
export function upcomingInjectionDates(baseDate, intervalDays, fromKey, count) {
  if (!isDateKey(baseDate) || !isValidInterval(intervalDays) || !isDateKey(fromKey)) return [];
  const gap = daysBetween(baseDate, fromKey);
  // fromKey 이후(그날 포함) 첫 번째 n (n ≥ 1)
  const n = Math.max(1, Math.ceil(gap / intervalDays));
  const dates = [];
  for (let i = 0; i < count; i += 1) {
    dates.push(addDays(baseDate, (n + i) * intervalDays));
  }
  return dates;
}

// 다음 예정일 (오늘 포함). 없으면 null
export function nextInjectionDate(baseDate, intervalDays, todayKey) {
  return upcomingInjectionDates(baseDate, intervalDays, todayKey, 1)[0] ?? null;
}

// 그날이 예정일인지 (마지막 맞은 날 자체는 예정일이 아님)
export function isInjectionDay(baseDate, intervalDays, dateKey) {
  return nextInjectionDate(baseDate, intervalDays, dateKey) === dateKey;
}

// ───────── 화면에 💉를 보여줄 날 (리포트·주간 리포트·AI 코치 요약이 같이 씀) ─────────
// 화면 표시만 정한다. DB 의 예전 injection_day 기록은 고치거나 지우지 않는다.
//   - 마지막 맞은 날이 비어 있으면: 예전 체크 그대로
//   - 마지막 맞은 날 ~ 오늘: 마지막 맞은 날 + 주기 × 0, 1, 2, … 인 날만 (이 기간의 예전 체크는 안 씀)
//   - 마지막 맞은 날보다 전: 예전 체크. 단 마지막 맞은 날 전, 주기보다 짧은 기간 안의 체크는 숨김
//     (예: 주기 7일이면 1~6일 전 체크는 숨기고 7일 전부터는 보여 줌. 날짜를 고친 것으로 봄)
//   - 오늘보다 뒤: 표시 안 함
function scheduleOf(profile) {
  const base = profile?.injectionBaseDate;
  const interval = profile?.injectionIntervalDays;
  return isDateKey(base) && isValidInterval(interval) ? { base, interval } : null;
}

// dateKey 날에 💉를 보여줄지. checked: 그날 예전 기록의 주사 체크 (기록이 없으면 false)
export function showInjectionOn(dateKey, checked, profile, todayKey) {
  const s = scheduleOf(profile);
  if (!s) return Boolean(checked);
  if (dateKey > todayKey) return false;
  if (dateKey >= s.base) return daysBetween(s.base, dateKey) % s.interval === 0;
  if (daysBetween(dateKey, s.base) < s.interval) return false;
  return Boolean(checked);
}

// from~to 사이에 💉를 보여줄 날짜 목록 (기록이 없는 예정일도 포함). records: lib/storage 의 기록 목록
export function injectionDatesBetween(from, to, records, profile, todayKey) {
  const checked = new Set((records ?? []).filter((r) => r.injection).map((r) => r.date));
  const dates = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (showInjectionOn(d, checked.has(d), profile, todayKey)) dates.push(d);
  }
  return dates;
}
