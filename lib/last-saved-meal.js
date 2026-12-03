// 음식 추가/수정 창 → 식사 탭으로 "방금 어느 날짜·끼니를 저장했는지" 넘겨주는 쪽지.
// 저장할 때 markMealSaved(), 식사 탭에 돌아오면 takeMealSaved() 로 한 번만 꺼낸다.
// (오래된 쪽지는 무시: 저장하고 1분 안에 식사 탭으로 돌아온 경우만)

const MAX_AGE_MS = 60 * 1000;
let note = null;

export function markMealSaved(date, mealType) {
  note = { date, mealType, at: Date.now() };
}

// 꺼내면 지워진다. 없거나 오래됐으면 null.
export function takeMealSaved() {
  const current = note;
  note = null;
  if (!current || Date.now() - current.at > MAX_AGE_MS) return null;
  return { date: current.date, mealType: current.mealType };
}
