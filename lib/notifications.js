// 기기 안에서 예약하는 알림 (로컬 알림, 서버 푸시 아님).
// - 앞으로 7일치 아침·저녁 알림을 날짜별로 하나씩 예약한다.
//   (예약 알림은 문구를 미리 정해야 해서, 앱을 열 때마다·기록을 저장할 때마다 최신 숫자로 다시 예약)
// - 알림을 누르면 "오늘 기록" 탭을 연다.
// 문구는 lib/coach-notifications.js, 설정 저장은 lib/notification-settings.js 에 있다.

import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';

import { buildEveningMessage, buildMorningMessage, MORNING_TITLE } from './coach-notifications';
import { addDays, todayKey } from './date';
import { loadNotificationSettings } from './notification-settings';
import { targetsForProfile } from './nutrition-targets';
import { loadDailyRecord, loadExerciseLogs, loadLatestWeight, loadMeals, loadProfile } from './storage';

const SCHEDULE_PREFIX = 'coach-'; // 아침·저녁 예약 알림 이름표 (다시 예약할 때 이것만 지움)
const TEST_PREFIX = 'test-'; // 테스트 알림은 다시 예약할 때 지워지지 않게 다른 이름표
const DAYS_AHEAD = 7;
const OPEN_TODAY = 'open-today';
const ANDROID_CHANNEL = 'reminders';

// 앱을 보고 있을 때 도착한 알림도 위에 띄운다
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// ───────── 권한 ─────────

// 'granted' | 'denied' | 'undetermined'(아직 안 물어봄)
export async function getPermissionStatus() {
  const s = await Notifications.getPermissionsAsync();
  if (s.granted || s.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return 'granted';
  if (s.status === 'denied' || s.canAskAgain === false) return 'denied';
  return 'undetermined';
}

// 아직 안 물어봤을 때만 물어본다. 허락되어 있으면 true.
export async function ensurePermission() {
  const status = await getPermissionStatus();
  if (status === 'granted') return true;
  if (status === 'denied') return false;
  const result = await Notifications.requestPermissionsAsync();
  return result.granted || result.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

async function prepareAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
    name: '아침·저녁 알림',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

// ───────── 문구에 쓸 최신 숫자 ─────────

// 못 불러오면 비어 있는 값으로 (그래도 미션·안내 문구는 나감)
async function loadMessageData(dateKey) {
  try {
    const [profile, latest, record, meals, exercises] = await Promise.all([
      loadProfile(),
      loadLatestWeight(),
      loadDailyRecord(dateKey),
      loadMeals({ from: dateKey, to: dateKey }),
      loadExerciseLogs({ from: dateKey, to: dateKey }),
    ]);
    return {
      targets: targetsForProfile(profile, latest, new Date().getFullYear()),
      today: { record, meals, exercises },
    };
  } catch {
    return { targets: null, today: null };
  }
}

function atTime(dateKey, hour, minute) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

function contentFor(message) {
  return { title: message.title, body: message.body, sound: true, data: { action: OPEN_TODAY } };
}

// ───────── 예약 ─────────

async function cancelScheduled() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => n.identifier.startsWith(SCHEDULE_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

async function doReschedule() {
  const settings = await loadNotificationSettings();
  await cancelScheduled();
  const kinds = ['morning', 'evening'].filter((k) => settings[k].enabled);
  if (!kinds.length) return;
  if ((await getPermissionStatus()) !== 'granted') return;
  await prepareAndroidChannel();

  const today = todayKey();
  const { targets, today: todayData } = await loadMessageData(today);
  const now = Date.now();

  for (let i = 0; i < DAYS_AHEAD; i += 1) {
    const dateKey = addDays(today, i);
    for (const kind of kinds) {
      const { hour, minute } = settings[kind];
      const date = atTime(dateKey, hour, minute);
      if (date.getTime() <= now + 30 * 1000) continue; // 이미 지난 시간은 건너뜀
      const message =
        kind === 'morning'
          ? buildMorningMessage({ dateKey, targets })
          : // 오늘 저녁은 지금까지 적은 기록 기준, 앞으로의 날은 아직 아무것도 안 적은 상태
            buildEveningMessage(
              i === 0 && todayData ? todayData : { record: null, meals: [], exercises: [] }
            );
      await Notifications.scheduleNotificationAsync({
        identifier: `${SCHEDULE_PREFIX}${kind}-${dateKey}`,
        content: contentFor(message),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: ANDROID_CHANNEL },
      });
    }
  }
}

// 다시 예약 (여러 번 겹쳐 불려도 차례대로 하나씩 실행)
let chain = Promise.resolve();
export function rescheduleNotifications() {
  chain = chain.catch(() => {}).then(doReschedule);
  return chain;
}

// 기록을 저장한 뒤 부르는 용도: 잠깐 모아서 한 번만 다시 예약한다. 실패해도 조용히 넘어감.
let timer = null;
export function requestReschedule() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    rescheduleNotifications().catch(() => {});
  }, 1500);
}

// 테스트 알림: 10초 뒤에 오늘 아침 문구로 도착. 권한이 없으면 false.
export async function sendTestNotification() {
  if (!(await ensurePermission())) return false;
  await prepareAndroidChannel();
  const dateKey = todayKey();
  const { targets } = await loadMessageData(dateKey);
  const message = buildMorningMessage({ dateKey, targets });
  await Notifications.scheduleNotificationAsync({
    identifier: `${TEST_PREFIX}${Date.now()}`,
    content: contentFor({ ...message, title: `[테스트] ${MORNING_TITLE}` }),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 10,
      channelId: ANDROID_CHANNEL,
    },
  });
  return true;
}

// ───────── 화면에서 쓰는 도우미 (로그인 후 탭 화면에서 한 번만 부른다) ─────────

// 앱을 열 때·앱으로 돌아올 때마다 최신 숫자로 다시 예약
export function useNotificationScheduler() {
  useEffect(() => {
    rescheduleNotifications().catch(() => {});
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') rescheduleNotifications().catch(() => {});
    });
    return () => sub.remove();
  }, []);
}

// 알림을 누르면 "오늘 기록" 탭의 오늘 날짜를 연다
export function useOpenTodayOnNotificationTap() {
  useEffect(() => {
    function handle(response) {
      if (!response) return;
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      if (response.notification?.request?.content?.data?.action !== OPEN_TODAY) return;
      Notifications.clearLastNotificationResponse();
      router.navigate({ pathname: '/', params: { date: todayKey(), t: String(Date.now()) } });
    }
    // 앱이 꺼져 있다가 알림을 눌러서 켜진 경우
    handle(Notifications.getLastNotificationResponse());
    // 앱이 켜져 있을 때 알림을 누른 경우
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  }, []);
}
