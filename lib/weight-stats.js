// 체중 평균·변화 계산 모음.
// 화면과 상관없는 순수 계산만 둔다. (리포트 화면과 나중에 AI 코치가 같이 쓴다)
// 입력 records 는 lib/storage 의 기록 모양 ({ date, weightKg, ... }) 배열이다.
// 숫자는 kg, 소수 첫째 자리로 반올림한다. 계산할 값이 없으면 null.

import { addDays, daysBetween, startOfWeek } from './date';

// 소수 첫째 자리 반올림 (-0 은 0 으로)
export function round1(n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return null;
  const r = Math.round(n * 10) / 10;
  return r === 0 ? 0 : r;
}

// 체중을 적은 날만 골라 날짜 오래된 순으로 → [{ date, weight }]
export function weightEntries(records) {
  return records
    .filter((r) => r.weightKg !== null && r.weightKg !== undefined && Number.isFinite(r.weightKg))
    .map((r) => ({ date: r.date, weight: r.weightKg }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// 기간(from~to, 둘 다 포함) 안 체중 평균 → { from, to, average, count }
export function averageWeightBetween(entries, from, to) {
  const inRange = entries.filter((e) => e.date >= from && e.date <= to);
  const sum = inRange.reduce((acc, e) => acc + e.weight, 0);
  return {
    from,
    to,
    average: inRange.length ? round1(sum / inRange.length) : null,
    count: inRange.length,
  };
}

// 7일 이동평균: 체중을 적은 날마다, 그날 포함 최근 7일(달력 기준) 안에 적은 체중들의 평균.
// 체중을 안 적은 날은 계산에서 빠진다. → [{ date, weight, average }]
export function movingAverage(entries, days = 7) {
  let windowStart = 0;
  let windowSum = 0;
  return entries.map((e, i) => {
    windowSum += e.weight;
    while (daysBetween(entries[windowStart].date, e.date) >= days) {
      windowSum -= entries[windowStart].weight;
      windowStart += 1;
    }
    const count = i - windowStart + 1;
    return { date: e.date, weight: e.weight, average: round1(windowSum / count) };
  });
}

// 두 값의 차이 (b - a). 하나라도 없으면 null.
export function difference(a, b) {
  if (a === null || a === undefined || b === null || b === undefined) return null;
  return round1(b - a);
}

/*
  리포트 요약. today: 'YYYY-MM-DD' (이번 주를 정하는 기준 날짜)
  {
    latest:  { date, weight } | null,   // 가장 최근에 적은 체중
    start:   { date, weight } | null,   // 처음 적은 체중 (시작 체중)
    thisWeek: { from, to, average, count },  // 이번 주(월~일)
    lastWeek: { from, to, average, count },  // 지난주(월~일)
    weekChange: number | null,   // 이번 주 평균 - 지난주 평균
    totalChange: number | null,  // 최근 체중 - 시작 체중
  }
*/
export function summarizeWeight(records, today) {
  const entries = weightEntries(records);
  const latest = entries.length ? entries[entries.length - 1] : null;
  const start = entries.length ? entries[0] : null;

  const thisMonday = startOfWeek(today);
  const lastMonday = addDays(thisMonday, -7);
  const thisWeek = averageWeightBetween(entries, thisMonday, addDays(thisMonday, 6));
  const lastWeek = averageWeightBetween(entries, lastMonday, addDays(lastMonday, 6));

  return {
    latest,
    start,
    thisWeek,
    lastWeek,
    weekChange: difference(lastWeek.average, thisWeek.average),
    totalChange: latest && start ? difference(start.weight, latest.weight) : null,
  };
}
