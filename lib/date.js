// 날짜를 다루는 작은 도구들.
// 날짜는 "2026-12-01" 같은 글자로 다룬다. (저장할 때 이름표로 쓰기 좋음)

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

// Date → "YYYY-MM-DD" (휴대폰의 현지 시간 기준)
export function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// "YYYY-MM-DD" → Date
function fromDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

// 오늘 날짜 글자
export function todayKey() {
  return toDateKey(new Date());
}

// 날짜를 하루 앞/뒤로 옮긴다. (days: -1 이면 전날, 1 이면 다음날)
export function addDays(key, days) {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

// "YYYY-MM-DD" 모양의 진짜 날짜인지 확인 (예: "2026-02-30"은 아님)
export function isDateKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  return toDateKey(fromDateKey(key)) === key;
}

// 그 날짜가 속한 주의 월요일 (한 주 = 월~일)
export function startOfWeek(key) {
  const day = fromDateKey(key).getDay(); // 0=일, 1=월, … 6=토
  const back = day === 0 ? 6 : day - 1;
  return addDays(key, -back);
}

// 두 날짜 사이가 며칠인지 (b가 a보다 뒤면 양수)
export function daysBetween(a, b) {
  return Math.round((fromDateKey(b) - fromDateKey(a)) / 86400000);
}

// 짧은 날짜. 예: "12/1"
export function formatMonthDay(key) {
  const date = fromDateKey(key);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

// 목록용 날짜. 예: "12월 1일 (화)"
export function formatDayWithWeekday(key) {
  const date = fromDateKey(key);
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`;
}

// 화면에 보여줄 한국어 날짜. 예: "2026년 12월 1일 (화)"
export function formatKoreanDate(key) {
  const date = fromDateKey(key);
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`;
}
