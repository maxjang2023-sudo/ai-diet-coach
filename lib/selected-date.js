import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isDateKey, todayKey } from './date';

// "오늘 기록 · 식사 · 운동" 탭이 같이 쓰는 "선택한 날짜" 하나.
// 한 탭에서 날짜를 바꾸면 다른 탭도 같은 날짜로 보인다. (리포트 탭은 따로)
// - 앱을 새로 켜면 오늘로 시작한다.
// - 앱을 켜둔 채 날짜(자정)가 지난 뒤 다시 열면 오늘로 바꾼다.
// 추가·수정 화면은 열 때 받은 날짜를 그대로 쓰므로, 열어 둔 사이 날짜가 바뀌어도 원래 날짜에 저장된다.

const SelectedDateContext = createContext(null);

export function SelectedDateProvider({ children }) {
  const [dateKey, setDateKeyState] = useState(todayKey);
  const lastTodayRef = useRef(todayKey()); // 마지막으로 확인한 "오늘"

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const now = todayKey();
      if (now !== lastTodayRef.current) {
        lastTodayRef.current = now;
        setDateKeyState(now);
      }
    });
    return () => sub.remove();
  }, []);

  // 오늘보다 뒤 날짜는 고를 수 없다
  const setDateKey = useCallback((next) => {
    if (!isDateKey(next)) return;
    const today = todayKey();
    setDateKeyState(next > today ? today : next);
  }, []);

  const value = useMemo(() => ({ dateKey, setDateKey }), [dateKey, setDateKey]);
  return <SelectedDateContext.Provider value={value}>{children}</SelectedDateContext.Provider>;
}

// 탭 화면에서: const { dateKey, setDateKey } = useSelectedDate();
export function useSelectedDate() {
  const value = useContext(SelectedDateContext);
  if (!value) throw new Error('useSelectedDate 는 SelectedDateProvider 안에서만 쓸 수 있어요.');
  return value;
}
