// 알림 설정 (켜기/끄기, 시간)을 이 기기 안(AsyncStorage)에 저장하고 불러온다.
// 로그인한 계정이 아니라 휴대폰마다 따로 저장된다.

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'notification-settings:v1';

// 아침·저녁은 처음에 꺼져 있다 (켤 때 알림 권한을 물어보기 위해).
// 주간 리포트는 기본 켜짐 (매주 월요일). 알림 권한이 허락된 뒤부터 실제로 예약된다.
export const DEFAULT_SETTINGS = {
  morning: { enabled: false, hour: 8, minute: 0 },
  evening: { enabled: false, hour: 21, minute: 0 },
  weekly: { enabled: true, hour: 8, minute: 30 },
  // 주사 예정일 (21일차, GLP-1 모드 + 마지막 맞은 날이 있을 때만 예약). 기본 켜짐·오전 9시
  injection: { enabled: true, hour: 9, minute: 0 },
  // 물 한 잔 (하루 1번, 내 정보의 "물 섭취량 안내"가 켜져 있을 때만 예약). 기본 켜짐·오후 3시
  water: { enabled: true, hour: 15, minute: 0 },
  // 몸 사진 (24일차): 마지막으로 찍은 날 + 주기(기본 14일)에. 사진이 한 장도 없으면 안 옴. 기본 켜짐·오후 8시
  bodyPhoto: { enabled: true, hour: 20, minute: 0, intervalDays: 14 },
  // 영양제 (26일차): 하루 1번, 지금 먹는 영양제가 있을 때만. 오늘 다 체크하면 오늘 것은 안 옴. 기본 켜짐·오전 9시
  supplement: { enabled: true, hour: 9, minute: 0 },
};

// 몸 사진 알림 주기 (일)
export const BODY_PHOTO_INTERVALS = [7, 14, 28];

const KINDS = Object.keys(DEFAULT_SETTINGS);

function cleanOne(value, fallback) {
  const hour = Number.isInteger(value?.hour) && value.hour >= 0 && value.hour <= 23 ? value.hour : fallback.hour;
  const minute =
    Number.isInteger(value?.minute) && value.minute >= 0 && value.minute <= 59 ? value.minute : fallback.minute;
  // 저장된 적 없는 알림(예: 새로 생긴 주간 리포트)은 기본값을 따른다
  const enabled = typeof value?.enabled === 'boolean' ? value.enabled : fallback.enabled;
  const out = { enabled, hour, minute };
  // 주기가 있는 알림(몸 사진)만: 고를 수 있는 값이 아니면 기본값
  if ('intervalDays' in fallback) {
    out.intervalDays = BODY_PHOTO_INTERVALS.includes(value?.intervalDays) ? value.intervalDays : fallback.intervalDays;
  }
  return out;
}

export async function loadNotificationSettings() {
  try {
    const text = await AsyncStorage.getItem(KEY);
    const saved = text ? JSON.parse(text) : {};
    return Object.fromEntries(KINDS.map((k) => [k, cleanOne(saved[k], DEFAULT_SETTINGS[k])]));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveNotificationSettings(settings) {
  await AsyncStorage.setItem(KEY, JSON.stringify(settings));
}

// 21, 0 → "오후 9:00"
export function formatTime(hour, minute) {
  const ampm = hour < 12 ? '오전' : '오후';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${ampm} ${h12}:${String(minute).padStart(2, '0')}`;
}
