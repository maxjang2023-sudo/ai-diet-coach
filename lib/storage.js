// 매일 기록을 저장하고 불러오는 곳.
// 지금은 휴대폰 안(AsyncStorage)에 저장한다.
// 나중에 Supabase로 옮길 때는 이 파일 안의 두 함수만 바꾸면 된다.
// (화면 코드는 loadDailyRecord / saveDailyRecord 이름만 알고 있으면 됨)

import AsyncStorage from '@react-native-async-storage/async-storage';

// 날짜마다 다른 이름표로 저장한다. 예: "daily-record:2026-12-01"
const KEY_PREFIX = 'daily-record:';

/*
  저장되는 기록 모양 (값이 없으면 null):
  {
    date: '2026-12-01',
    weightKg: 72.4,
    appetite: 5,              // 1~10
    sideEffects: { nausea, constipation, diarrhea, vomiting, heartburn, fatigue }, // 각 0~3
    waterL: 1.75,
    proteinG: 80,
    sleepHours: 7.5,
    condition: 7,             // 1~10
    injection: true,          // 주사한 날
    memo: '...',
    updatedAt: '2026-12-01T09:30:00.000Z',
  }
*/

// 그날 기록을 불러온다. 기록이 없으면 null.
export async function loadDailyRecord(dateKey) {
  const text = await AsyncStorage.getItem(KEY_PREFIX + dateKey);
  return text ? JSON.parse(text) : null;
}

// 그날 기록을 저장한다. 같은 날짜에 다시 저장하면 덮어쓴다.
export async function saveDailyRecord(dateKey, record) {
  const data = { ...record, date: dateKey, updatedAt: new Date().toISOString() };
  await AsyncStorage.setItem(KEY_PREFIX + dateKey, JSON.stringify(data));
  return data;
}
