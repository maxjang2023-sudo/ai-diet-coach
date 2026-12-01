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

// 화면에 보여줄 한국어 날짜. 예: "2026년 12월 1일 (화)"
export function formatKoreanDate(key) {
  const date = fromDateKey(key);
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`;
}
