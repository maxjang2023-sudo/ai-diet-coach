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

// ───────── 지난 주기 (22일차, profiles.injection_periods) ─────────
// 지난 주기 = [{ start: 'YYYY-MM-DD', intervalDays: 7 }, …] (그 주기의 시작일과 주기)
// 마지막 맞은 날을 바꿔도 지난 💉 날짜가 리포트에 남게 한다. 목록은 뒤에 붙이기만 한다 (지우지 않음).
export function isInjectionPeriod(p) {
  return isDateKey(p?.start) && isValidInterval(p?.intervalDays);
}

// "새로 맞았어요" · 주기 변경: 지금 주기(base·intervalDays)를 지난 주기 목록 뒤에 붙인 새 목록
export function withPastPeriod(periods, base, intervalDays) {
  const list = Array.isArray(periods) ? periods : [];
  if (!isDateKey(base) || !isValidInterval(intervalDays)) return list;
  return [...list, { start: base, intervalDays }];
}

// 주기를 바꿀 때: 어제까지 지나간 가장 최근 예정일 (마지막 맞은 날 자체는 빼고). 없으면 null
//   예: 마지막 맞은 날 12/7, 주기 7일, 오늘 12/22 → 12/21
export function lastPassedInjectionDate(base, intervalDays, todayKey) {
  if (!isDateKey(base) || !isValidInterval(intervalDays) || !isDateKey(todayKey)) return null;
  const k = Math.floor(daysBetween(base, addDays(todayKey, -1)) / intervalDays);
  return k >= 1 ? addDays(base, k * intervalDays) : null;
}

// ───────── 화면에 💉를 보여줄 날 (리포트·주간 리포트·AI 코치 요약이 같이 씀) ─────────
// 화면 표시만 정한다. DB 의 예전 injection_day 기록은 고치거나 지우지 않는다.
// 주기 구간 = 지난 주기들 + 지금 주기(마지막 맞은 날~). 구간은 다음 구간 시작일 전날까지.
//   - 구간이 하나도 없으면 (마지막 맞은 날도 지난 주기도 없음): 예전 체크 그대로
//   - 구간 안: 그 구간 시작일 + 주기 × 0, 1, 2, … 인 날만 (이 기간의 예전 체크는 안 씀)
//     단 다음 시작일 전, 그 주기보다 짧은 기간 안의 예정일은 숨김 (주사가 밀린 날)
//     예: 12/7·7일 구간, 다음 시작일 12/30 → 12/7, 12/14, 12/21 보이고 12/28 은 숨김
//   - 첫 구간보다 전: 예전 체크. 단 첫 시작일 전, 주기보다 짧은 기간 안의 체크는 숨김
//     (예: 주기 7일이면 1~6일 전 체크는 숨기고 7일 전부터는 보여 줌. 날짜를 고친 것으로 봄)
//   - 오늘보다 뒤: 표시 안 함
function scheduleOf(profile) {
  const base = profile?.injectionBaseDate;
  const interval = profile?.injectionIntervalDays;
  return isDateKey(base) && isValidInterval(interval) ? { base, interval } : null;
}

// 주기 구간 목록 (시작일 순) → [{ start, interval, end }] (end: 다음 구간 시작일, 마지막 구간은 null)
// 지금 주기의 시작일(마지막 맞은 날) 이후에 시작하는 지난 주기는 쓰지 않는다 (지금 주기가 우선).
// 시작일이 같은 지난 주기가 여럿이면 나중에 넣은 것을 쓴다.
function segmentsOf(profile) {
  const current = scheduleOf(profile);
  const byStart = new Map();
  for (const p of profile?.injectionPeriods ?? []) {
    if (!isInjectionPeriod(p)) continue;
    if (current && p.start >= current.base) continue;
    byStart.set(p.start, p.intervalDays);
  }
  const list = [...byStart.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([start, interval]) => ({ start, interval }));
  if (current) list.push({ start: current.base, interval: current.interval });
  return list.map((s, i) => ({ ...s, end: list[i + 1]?.start ?? null }));
}

// 가장 이른 주기 시작일 (지난 주기 포함). 없으면 null. 리포트 목록이 이 날부터 💉 날짜를 찾는다
export function firstInjectionStart(profile) {
  return segmentsOf(profile)[0]?.start ?? null;
}

// dateKey 날에 💉를 보여줄지. checked: 그날 예전 기록의 주사 체크 (기록이 없으면 false)
export function showInjectionOn(dateKey, checked, profile, todayKey) {
  const segments = segmentsOf(profile);
  if (!segments.length) return Boolean(checked);
  if (dateKey > todayKey) return false;
  const first = segments[0];
  if (dateKey < first.start) {
    if (daysBetween(dateKey, first.start) < first.interval) return false;
    return Boolean(checked);
  }
  const seg = segments.filter((s) => s.start <= dateKey).pop();
  const offset = daysBetween(seg.start, dateKey);
  if (offset % seg.interval !== 0) return false;
  // 시작일(맞은 날)은 늘 보여 줌. 그 뒤 예정일은 다음 시작일까지 주기보다 짧게 남았으면 숨김
  if (offset > 0 && seg.end && daysBetween(dateKey, seg.end) < seg.interval) return false;
  return true;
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
