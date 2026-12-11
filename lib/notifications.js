// 기기 안에서 예약하는 알림 (로컬 알림, 서버 푸시 아님). 시간은 서울 기준.
// - 아침 미션·저녁 체크인: 앞으로 7일치를 날짜별로 하나씩 예약
// - 주간 리포트: 다가오는 월요일 2번을 예약 (지난주 체중 평균 변화 숫자 1개)
//   (예약 알림은 문구를 미리 정해야 해서, 앱을 열 때마다·기록을 저장할 때마다 최신 숫자로 다시 예약)
// - 주사 예정일 (21일차, GLP-1 모드): 다가오는 예정일 4번. 이름표가 따로라 다시 예약할 때 이것만 지운다
//   (예정일 = 프로필의 마지막 맞은 날 + 주기 반복. lib/injection-schedule.js)
// - 물 한 잔: 하루 1번, 앞으로 7일치. 오늘 최소량을 채우면 오늘 것만 뺀다. 이름표 water- (이것만 지우고 다시 예약)
// - 몸 사진 (24일차): 마지막으로 찍은 날 + 주기(7·14·28일)에, 앞으로 2번. 사진이 없으면 안 옴. 이름표 bodyphoto-
//   누르면 몸 사진 화면. 사진을 저장·삭제하면 다시 예약.
// - 영양제 (26일차): 하루 1번, 앞으로 7일치. 지금 먹는 영양제가 없으면 안 옴, 오늘 다 체크했으면 오늘 것만 뺀다. 이름표 supp-
// - 아침·저녁·주사·물 알림을 누르면 "오늘 기록" 탭, 주간 리포트 알림을 누르면 주간 리포트(지난주)를 연다.
// 문구는 lib/coach-notifications.js, 설정 저장은 lib/notification-settings.js 에 있다.

import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';

import {
  buildEveningMessage,
  buildMorningMessage,
  buildWeeklyMessage,
  MORNING_TITLE,
  WEEKLY_TITLE,
} from './coach-notifications';
import { addDays, seoulDateTime, seoulTodayKey, startOfWeek, todayKey } from './date';
import { latestBodyPhotoDate } from './body-photos';
import { FEATURES } from './features';
import { loadChecks, loadSupplements } from './supplements';
import { upcomingInjectionDates } from './injection-schedule';
import { loadNotificationSettings } from './notification-settings';
import { targetsForProfile } from './nutrition-targets';
import {
  loadDailyRecord,
  loadDailyRecords,
  loadExerciseLogs,
  loadLatestWeight,
  loadMeals,
  loadProfile,
} from './storage';
import { waterGoalForTargets } from './water-goal';
import { weekWeightChange } from './weekly-report';

const SCHEDULE_PREFIX = 'coach-'; // 예약 알림 이름표 (다시 예약할 때 이것만 지움)
const INJECTION_PREFIX = 'injection-'; // 주사 예정일 알림 이름표 (coach- 와 따로: 서로의 예약을 지우지 않음)
const INJECTION_AHEAD = 4; // 주사 예정일은 앞으로 4번
const INJECTION_TITLE = '주사 예정일';
const INJECTION_BODY = '오늘은 주사 맞는 날이에요';
const WATER_PREFIX = 'water-'; // 물 알림 이름표 (다른 알림과 따로: 서로의 예약을 지우지 않음)
const WATER_TITLE = '물 한 잔';
const WATER_BODY = '물 한 잔 마실 시간이에요';
const BODY_PREFIX = 'bodyphoto-'; // 몸 사진 알림 이름표 (다른 알림과 따로)
const BODY_AHEAD = 2;
const BODY_TITLE = '몸 사진';
const BODY_BODY = '몸 사진 찍는 날이에요. 지난번과 같은 자세로 찍어 비교해 보세요';
const OPEN_BODY = 'open-body-photos';
const SUPP_PREFIX = 'supp-'; // 영양제 알림 이름표
const SUPP_TITLE = '영양제';
const TEST_PREFIX = 'test-'; // 테스트 알림은 다시 예약할 때 지워지지 않게 다른 이름표
const DAYS_AHEAD = 7;
const WEEKLY_AHEAD = 2; // 주간 리포트는 다가오는 월요일 2번
const OPEN_TODAY = 'open-today';
const OPEN_WEEKLY = 'open-weekly';
const ANDROID_CHANNEL = 'reminders';

const REST_TIMER_ID = 'rest-timer'; // 휴식 타이머 알림 (다시 예약할 때 지워지지 않게 coach- 가 아닌 이름표)
const REST_TIMER_ACTION = 'rest-timer';

// 앱을 보고 있을 때 도착한 알림도 위에 띄운다.
// 단, 휴식 타이머 알림은 화면의 타이머가 진동으로 알려 주므로 앱을 보고 있을 때는 띄우지 않는다.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const rest = notification?.request?.content?.data?.action === REST_TIMER_ACTION;
    return {
      shouldShowBanner: !rest,
      shouldShowList: !rest,
      shouldPlaySound: !rest,
      shouldSetBadge: false,
    };
  },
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
    name: '코치 알림',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

// ───────── 문구에 쓸 최신 숫자 ─────────

// 못 불러오면 비어 있는 값으로 (그래도 미션·안내 문구는 나감)
async function loadMessageData(dateKey) {
  try {
    const [profile, latest, record, meals, exercises, records] = await Promise.all([
      loadProfile(),
      loadLatestWeight(),
      loadDailyRecord(dateKey),
      loadMeals({ from: dateKey, to: dateKey }),
      loadExerciseLogs({ from: dateKey, to: dateKey }),
      // 주간 리포트용: 그 전 주 2주 + 이번 주
      loadDailyRecords({ from: addDays(startOfWeek(dateKey), -14), to: dateKey }),
    ]);
    return {
      targets: targetsForProfile(profile, latest, new Date().getFullYear()),
      today: { record, meals, exercises },
      records,
    };
  } catch {
    return { targets: null, today: null, records: [] };
  }
}

function contentFor(message, data = { action: OPEN_TODAY }) {
  return { title: message.title, body: message.body, sound: true, data };
}

// 월요일 monday 에 보내는 주간 리포트 = 그 전 주(monday-7 ~ monday-1) 리포트
function weeklyFor(monday, records) {
  const reportWeek = addDays(monday, -7);
  return {
    message: buildWeeklyMessage({ weightChangeKg: weekWeightChange(records, reportWeek) }),
    data: { action: OPEN_WEEKLY, week: reportWeek },
  };
}

async function schedule(identifier, content, date) {
  await Notifications.scheduleNotificationAsync({
    identifier,
    content,
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: ANDROID_CHANNEL },
  });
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
  const daily = ['morning', 'evening'].filter((k) => settings[k].enabled);
  const weekly = settings.weekly.enabled;
  if (!daily.length && !weekly) return;
  if ((await getPermissionStatus()) !== 'granted') return;
  await prepareAndroidChannel();

  const today = seoulTodayKey();
  const { targets, today: todayData, records } = await loadMessageData(today);
  const isFuture = (date) => date.getTime() > Date.now() + 30 * 1000; // 이미 지난 시간은 건너뜀

  // 아침·저녁
  for (let i = 0; i < DAYS_AHEAD; i += 1) {
    const dateKey = addDays(today, i);
    for (const kind of daily) {
      const date = seoulDateTime(dateKey, settings[kind].hour, settings[kind].minute);
      if (!isFuture(date)) continue;
      const message =
        kind === 'morning'
          ? buildMorningMessage({ dateKey, targets })
          : // 오늘 저녁은 지금까지 적은 기록 기준, 앞으로의 날은 아직 아무것도 안 적은 상태
            buildEveningMessage(i === 0 && todayData ? todayData : { record: null, meals: [], exercises: [] });
      await schedule(`${SCHEDULE_PREFIX}${kind}-${dateKey}`, contentFor(message), date);
    }
  }

  // 주간 리포트: 이번 주 월요일부터 보며 아직 안 지난 월요일 2번
  if (weekly) {
    let monday = startOfWeek(today);
    let count = 0;
    while (count < WEEKLY_AHEAD) {
      const date = seoulDateTime(monday, settings.weekly.hour, settings.weekly.minute);
      if (isFuture(date)) {
        const { message, data } = weeklyFor(monday, records);
        await schedule(`${SCHEDULE_PREFIX}weekly-${monday}`, contentFor(message, data), date);
        count += 1;
      }
      monday = addDays(monday, 7);
    }
  }
}

// 다시 예약 (여러 번 겹쳐 불려도 차례대로 하나씩 실행)
let chain = Promise.resolve();
export function rescheduleNotifications() {
  chain = chain.catch(() => {}).then(doReschedule);
  return chain;
}

// ───────── 주사 예정일 알림 (GLP-1 모드) ─────────

async function cancelInjectionScheduled() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => n.identifier.startsWith(INJECTION_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

// savedProfile: 방금 저장한 프로필 (내 정보에서 바꾼 직후 → DB 를 다시 읽지 않고 이 값으로 바로 예약)
async function doRescheduleInjection(savedProfile) {
  const settings = await loadNotificationSettings();
  // 프로필을 못 불러오면 (인터넷 끊김 등) 예전 예약을 그대로 둔다
  let profile = savedProfile;
  if (!profile) {
    try {
      profile = await loadProfile();
    } catch {
      return;
    }
  }
  await cancelInjectionScheduled();
  if (!settings.injection.enabled) return;
  if (profile?.mode !== 'GLP-1' || !profile.injectionBaseDate) return;
  if ((await getPermissionStatus()) !== 'granted') return;
  await prepareAndroidChannel();

  const { hour, minute } = settings.injection;
  const isFuture = (date) => date.getTime() > Date.now() + 30 * 1000; // 오늘 예정일이 이미 지난 시간이면 건너뜀
  const dates = upcomingInjectionDates(
    profile.injectionBaseDate,
    profile.injectionIntervalDays,
    seoulTodayKey(),
    INJECTION_AHEAD + 1
  )
    .map((dateKey) => ({ dateKey, date: seoulDateTime(dateKey, hour, minute) }))
    .filter((d) => isFuture(d.date))
    .slice(0, INJECTION_AHEAD);
  for (const { dateKey, date } of dates) {
    await schedule(
      `${INJECTION_PREFIX}${dateKey}`,
      contentFor({ title: INJECTION_TITLE, body: INJECTION_BODY }),
      date
    );
  }
}

// 주사 알림만 다시 예약 (설정·모드·주사 주기가 바뀌었을 때, 앱을 열 때). 아침·저녁·주간 예약은 건드리지 않는다.
// savedProfile: 내 정보에서 방금 저장한 프로필 (없으면 DB 에서 읽음)
export function rescheduleInjectionReminders(savedProfile = null) {
  chain = chain.catch(() => {}).then(() => doRescheduleInjection(savedProfile));
  return chain;
}

// ───────── 물 알림 (하루 1번) ─────────
// 앞으로 7일치를 날짜별로 하나씩 예약. 오늘 최소량을 이미 채웠으면 오늘 것만 빼고 예약한다 (다음 날부터는 그대로).
// 내 정보의 "물 섭취량 안내"가 꺼져 있으면 예약하지 않는다.

async function cancelWaterScheduled() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => n.identifier.startsWith(WATER_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

// savedProfile: 내 정보에서 방금 저장한 프로필 (없으면 DB 에서 읽음)
async function doRescheduleWater(savedProfile) {
  const settings = await loadNotificationSettings();
  const today = seoulTodayKey();
  // 프로필·오늘 물을 못 불러오면 (인터넷 끊김 등) 예전 예약을 그대로 둔다
  let profile;
  let latest;
  let record;
  try {
    [profile, latest, record] = await Promise.all([
      savedProfile ?? loadProfile(),
      loadLatestWeight(),
      loadDailyRecord(today),
    ]);
  } catch {
    return;
  }
  await cancelWaterScheduled();
  if (!settings.water.enabled) return;
  if (!profile || profile.waterGuide === false) return;
  if ((await getPermissionStatus()) !== 'granted') return;
  await prepareAndroidChannel();

  const goalMl = waterGoalForTargets(targetsForProfile(profile, latest, new Date().getFullYear()));
  const todayMl = Math.round((record?.waterL ?? 0) * 1000); // 1.9999… 같은 소수 오차 없애기
  const doneToday = goalMl !== null && todayMl >= goalMl;
  const { hour, minute } = settings.water;
  const isFuture = (date) => date.getTime() > Date.now() + 30 * 1000; // 이미 지난 시간은 건너뜀

  for (let i = 0; i < DAYS_AHEAD; i += 1) {
    if (i === 0 && doneToday) continue; // 오늘 최소량을 채웠으면 오늘 것만 뺀다
    const dateKey = addDays(today, i);
    const date = seoulDateTime(dateKey, hour, minute);
    if (!isFuture(date)) continue;
    await schedule(`${WATER_PREFIX}${dateKey}`, contentFor({ title: WATER_TITLE, body: WATER_BODY }), date);
  }
}

// 물 알림만 다시 예약 (설정·물 섭취량 안내가 바뀌었을 때, 오늘 물을 저장했을 때, 앱을 열 때).
// 다른 알림 예약은 건드리지 않는다.
export function rescheduleWaterReminders(savedProfile = null) {
  chain = chain.catch(() => {}).then(() => doRescheduleWater(savedProfile));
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

// ───────── 휴식 타이머 알림 (운동 수정 화면) ─────────
// 앱이 백그라운드에 있어도 휴식이 끝난 걸 알 수 있게 끝나는 시각에 알림 1개. 같은 이름표라 새로 예약하면 예전 것은 바뀐다.
// 권한이 없으면 조용히 넘어간다 (화면의 타이머·진동은 그대로).
export async function scheduleRestTimerAlert(seconds) {
  try {
    if ((await getPermissionStatus()) !== 'granted') return false;
    await prepareAndroidChannel();
    await Notifications.cancelScheduledNotificationAsync(REST_TIMER_ID).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier: REST_TIMER_ID,
      content: { title: '휴식 끝', body: '다음 세트를 시작하세요', sound: true, data: { action: REST_TIMER_ACTION } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(1, Math.round(seconds)),
        channelId: ANDROID_CHANNEL,
      },
    });
    return true;
  } catch (e) {
    return false;
  }
}

export async function cancelRestTimerAlert() {
  await Notifications.cancelScheduledNotificationAsync(REST_TIMER_ID).catch(() => {});
}

// 테스트 알림: 10초 뒤 도착. kind: 'morning'(오늘 아침 문구) | 'weekly'(이번 주 월요일 기준 = 지난주 리포트)
// 권한이 없으면 false.
export async function sendTestNotification(kind = 'morning') {
  if (!(await ensurePermission())) return false;
  await prepareAndroidChannel();
  const dateKey = seoulTodayKey();
  const { targets, records } = await loadMessageData(dateKey);
  let content;
  if (kind === 'weekly') {
    const { message, data } = weeklyFor(startOfWeek(dateKey), records);
    content = contentFor({ ...message, title: `[테스트] ${WEEKLY_TITLE}` }, data);
  } else {
    const message = buildMorningMessage({ dateKey, targets });
    content = contentFor({ ...message, title: `[테스트] ${MORNING_TITLE}` });
  }
  await Notifications.scheduleNotificationAsync({
    identifier: `${TEST_PREFIX}${kind}-${Date.now()}`,
    content,
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 10,
      channelId: ANDROID_CHANNEL,
    },
  });
  return true;
}

// ───────── 몸 사진 알림 (24일차) ─────────

async function cancelBodyScheduled() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => n.identifier.startsWith(BODY_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

async function doRescheduleBodyPhoto() {
  const settings = await loadNotificationSettings();
  let last;
  try {
    last = await latestBodyPhotoDate();
  } catch {
    return; // 못 불러오면 예전 예약을 그대로 둔다 (표가 아직 없을 때도)
  }
  await cancelBodyScheduled();
  const { enabled, hour, minute, intervalDays } = settings.bodyPhoto;
  if (!enabled || !last) return;
  if ((await getPermissionStatus()) !== 'granted') return;
  await prepareAndroidChannel();

  const today = seoulTodayKey();
  const isFuture = (date) => date.getTime() > Date.now() + 30 * 1000;
  // 다음 예정일: 마지막 날 + 주기. 이미 지났으면 오늘(시간이 지났으면 내일)부터
  let day = addDays(last, intervalDays);
  if (day < today) day = today;
  let count = 0;
  for (let guard = 0; count < BODY_AHEAD && guard < 10; guard += 1) {
    const date = seoulDateTime(day, hour, minute);
    if (isFuture(date)) {
      await schedule(`${BODY_PREFIX}${day}`, contentFor({ title: BODY_TITLE, body: BODY_BODY }, { action: OPEN_BODY }), date);
      count += 1;
      day = addDays(day, intervalDays);
    } else {
      day = addDays(day, 1);
    }
  }
}

// 몸 사진 알림만 다시 예약 (설정이 바뀌었을 때, 사진을 저장·삭제했을 때, 앱을 열 때)
export function rescheduleBodyPhotoReminders() {
  chain = chain.catch(() => {}).then(doRescheduleBodyPhoto);
  return chain;
}

// ───────── 영양제 알림 (26일차) ─────────

async function cancelSuppScheduled() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => n.identifier.startsWith(SUPP_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

async function doRescheduleSupplement() {
  // 영양제 기능을 숨긴 동안에는 예약된 영양제 알림도 지우고 끝
  if (!FEATURES.supplements) {
    await cancelSuppScheduled();
    return;
  }
  const settings = await loadNotificationSettings();
  const today = seoulTodayKey();
  let list;
  let checks;
  try {
    [list, checks] = await Promise.all([loadSupplements({ activeOnly: true }), loadChecks(today)]);
  } catch {
    return; // 못 불러오면 (표가 아직 없을 때도) 예전 예약 그대로
  }
  await cancelSuppScheduled();
  if (!settings.supplement.enabled || !list.length) return;
  if ((await getPermissionStatus()) !== 'granted') return;
  await prepareAndroidChannel();

  const doneToday = list.every((s) => checks.has(s.id));
  const names = list.map((s) => s.name);
  const body = `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` 외 ${names.length - 3}개` : ''} 챙길 시간이에요`;
  const { hour, minute } = settings.supplement;
  const isFuture = (date) => date.getTime() > Date.now() + 30 * 1000;
  for (let i = 0; i < DAYS_AHEAD; i += 1) {
    if (i === 0 && doneToday) continue;
    const dateKey = addDays(today, i);
    const date = seoulDateTime(dateKey, hour, minute);
    if (!isFuture(date)) continue;
    await schedule(`${SUPP_PREFIX}${dateKey}`, contentFor({ title: SUPP_TITLE, body }), date);
  }
}

// 영양제 알림만 다시 예약 (설정·목록이 바뀌었을 때, 오늘 체크했을 때, 앱을 열 때)
export function rescheduleSupplementReminders() {
  chain = chain.catch(() => {}).then(doRescheduleSupplement);
  return chain;
}

// ───────── 화면에서 쓰는 도우미 (로그인 후 탭 화면에서 한 번만 부른다) ─────────

// 앱을 열 때·앱으로 돌아올 때마다 최신 숫자로 다시 예약
export function useNotificationScheduler() {
  useEffect(() => {
    rescheduleNotifications().catch(() => {});
    rescheduleInjectionReminders().catch(() => {});
    rescheduleWaterReminders().catch(() => {});
    rescheduleBodyPhotoReminders().catch(() => {});
    rescheduleSupplementReminders().catch(() => {});
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        rescheduleNotifications().catch(() => {});
        rescheduleInjectionReminders().catch(() => {});
        rescheduleWaterReminders().catch(() => {});
        rescheduleBodyPhotoReminders().catch(() => {});
        rescheduleSupplementReminders().catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);
}

// 알림을 누르면: 아침·저녁·주사 → "오늘 기록" 탭의 오늘, 주간 리포트 → 주간 리포트 화면(그 지난주)
export function useNotificationTapNavigation() {
  useEffect(() => {
    function handle(response) {
      if (!response) return;
      if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      const data = response.notification?.request?.content?.data ?? {};
      const t = String(Date.now()); // 같은 화면이 이미 열려 있어도 다시 이동하게
      if (data.action === OPEN_TODAY) {
        Notifications.clearLastNotificationResponse();
        router.navigate({ pathname: '/', params: { date: todayKey(), t } });
      } else if (data.action === OPEN_BODY) {
        Notifications.clearLastNotificationResponse();
        router.navigate({ pathname: '/body-photos', params: { t } });
      } else if (data.action === OPEN_WEEKLY) {
        Notifications.clearLastNotificationResponse();
        router.navigate({ pathname: '/weekly-report', params: { week: data.week, t } });
      }
    }
    // 앱이 꺼져 있다가 알림을 눌러서 켜진 경우
    handle(Notifications.getLastNotificationResponse());
    // 앱이 켜져 있을 때 알림을 누른 경우
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  }, []);
}
