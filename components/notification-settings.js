import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import {
  BODY_PHOTO_INTERVALS,
  DEFAULT_SETTINGS,
  formatTime,
  loadNotificationSettings,
  saveNotificationSettings,
} from '../lib/notification-settings';
import {
  ensurePermission,
  getPermissionStatus,
  rescheduleBodyPhotoReminders,
  rescheduleSupplementReminders,
  rescheduleInjectionReminders,
  rescheduleNotifications,
  rescheduleWaterReminders,
  sendTestNotification,
} from '../lib/notifications';
import { FEATURES } from '../lib/features';
import { useProfile } from '../lib/profile';

// 내 정보 화면의 "알림 설정" 칸: 알림마다 켜기/끄기 + 시간 바꾸기 + 테스트 알림.
// 바꾸면 바로 이 기기에 저장하고 알림 예약을 바로 다시 건다.
// onSaveStatus('saving' | 'saved'): 내 정보 화면 위쪽 저장 상태에 알려 줌 (실패는 이 칸의 안내 문구로)

const ITEMS = [
  { key: 'morning', title: '아침 미션', desc: '오늘 목표 칼로리·단백질과 오늘의 미션 1가지' },
  { key: 'evening', title: '저녁 체크인', desc: '아직 안 적은 기록(체중·끼니·운동) 안내' },
  { key: 'weekly', title: '주간 리포트', desc: '매주 월요일, 지난주 체중 평균 변화', dayLabel: '매주 월요일' },
  // GLP-1 모드일 때만 보임. 예정일은 위 "주사 주기"(마지막 맞은 날 + 주기)로 계산
  { key: 'injection', title: '주사 예정일', desc: '예정일에 "오늘은 주사 맞는 날이에요"', dayLabel: '예정일', glp1Only: true },
  // 내 정보의 "물 섭취량 안내"가 켜져 있을 때만 보임. 오늘 최소량을 채운 날은 그날만 안 옴
  { key: 'water', title: '물 한 잔', desc: '하루 1번 "물 한 잔 마실 시간이에요"', dayLabel: '매일', waterOnly: true },
  // 몸 사진 (24일차): 마지막으로 찍은 날 + 주기. 사진이 없으면 안 옴
  // 영양제 (26일차): 지금 먹는 영양제가 있을 때만. 오늘 다 체크하면 그날은 안 옴
  { key: 'supplement', feature: 'supplements', title: '영양제', desc: '하루 1번 "영양제 챙길 시간이에요" (다 체크한 날은 안 옴)', dayLabel: '매일' },
  { key: 'bodyPhoto', title: '몸 사진', desc: '마지막으로 찍은 날부터 정한 주기마다', dayLabel: '예정일', interval: true },
];

const MINUTE_STEP = 10;
const DENIED_MESSAGE = '알림이 꺼져 있어요. 아이폰 설정 > Expo Go > 알림에서 켤 수 있어요.';

function shiftTime({ hour, minute }, part, direction) {
  if (part === 'hour') return { hour: (hour + direction + 24) % 24, minute };
  const total = (hour * 60 + Math.round(minute / MINUTE_STEP) * MINUTE_STEP + direction * MINUTE_STEP + 1440) % 1440;
  return { hour: Math.floor(total / 60), minute: total % 60 };
}

export default function NotificationSettings({ onSaveStatus }) {
  const [settings, setSettings] = useState(null); // null = 불러오는 중
  const [notice, setNotice] = useState(''); // 안내 문구
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [testing, setTesting] = useState(null); // 예약 중인 테스트: 'morning' | 'weekly' | null
  const { profile } = useProfile();
  const isGlp1 = profile?.mode === 'GLP-1';
  const waterGuideOn = profile?.waterGuide !== false;

  useEffect(() => {
    let active = true;
    (async () => {
      const loaded = await loadNotificationSettings();
      if (!active) return;
      setSettings(loaded);
      // 켜 둔 알림이 있는데 아이폰 설정에서 알림이 꺼져 있으면 안내
      if ((loaded.morning.enabled || loaded.evening.enabled) && (await getPermissionStatus()) === 'denied') {
        if (active) showNotice(DENIED_MESSAGE, true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function showNotice(text, isError = false) {
    setNotice(text);
    setNoticeIsError(isError);
  }

  // key: 바뀐 알림. 주사 알림이 바뀌면 주사 알림만, 나머지는 코치 알림만 다시 예약
  async function apply(next, key) {
    setSettings(next);
    onSaveStatus?.('saving');
    try {
      await saveNotificationSettings(next);
      // 바뀐 켜기/끄기·시간으로 바로 다시 예약
      if (key === 'injection') rescheduleInjectionReminders().catch(() => {});
      else if (key === 'water') rescheduleWaterReminders().catch(() => {});
      else if (key === 'bodyPhoto') rescheduleBodyPhotoReminders().catch(() => {});
      else if (key === 'supplement') rescheduleSupplementReminders().catch(() => {});
      else rescheduleNotifications().catch(() => {});
      onSaveStatus?.('saved');
    } catch {
      onSaveStatus?.(null);
      showNotice('설정을 저장하지 못했어요. 다시 시도해 주세요.', true);
    }
  }

  async function toggle(key, value) {
    if (value) {
      // 처음 켤 때만 아이폰이 권한을 물어본다
      const ok = await ensurePermission();
      if (!ok) {
        showNotice(DENIED_MESSAGE, true);
        return;
      }
    }
    showNotice(value ? `${ITEMS.find((i) => i.key === key).title} 알림을 켰어요.` : '');
    apply({ ...settings, [key]: { ...settings[key], enabled: value } }, key);
  }

  function changeTime(key, part, direction) {
    const time = shiftTime(settings[key], part, direction);
    apply({ ...settings, [key]: { ...settings[key], ...time } }, key);
  }

  async function handleTest(kind) {
    setTesting(kind);
    try {
      const ok = await sendTestNotification(kind);
      if (ok) showNotice('10초 뒤에 테스트 알림이 와요. 홈 화면으로 나가서 기다려 보세요.');
      else showNotice(DENIED_MESSAGE, true);
    } catch {
      showNotice('테스트 알림을 예약하지 못했어요.', true);
    } finally {
      setTesting(null);
    }
  }

  const current = settings ?? DEFAULT_SETTINGS;

  return (
    <View>
      {ITEMS.filter(
        (item) => (!item.glp1Only || isGlp1) && (!item.waterOnly || waterGuideOn) && (!item.feature || FEATURES[item.feature])
      ).map((item) => {
        const s = current[item.key];
        return (
          <View key={item.key} style={styles.item}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.desc}>{item.desc}</Text>
              </View>
              <Switch
                value={s.enabled}
                onValueChange={(v) => toggle(item.key, v)}
                disabled={!settings}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#fff"
                accessibilityLabel={`${item.title} 알림`}
              />
            </View>

            {s.enabled && item.interval ? (
              <View style={styles.intervalRow}>
                {BODY_PHOTO_INTERVALS.map((d) => {
                  const on = s.intervalDays === d;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => apply({ ...settings, [item.key]: { ...s, intervalDays: d } }, item.key)}
                      style={[styles.intervalChip, on && styles.intervalChipOn]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                    >
                      <Text style={[styles.intervalText, on && styles.intervalTextOn]}>{d / 7}주마다</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {s.enabled ? (
              <View style={styles.timeRow}>
                <Text style={styles.timeText}>
                  {item.dayLabel ? `${item.dayLabel}\n` : ''}
                  {formatTime(s.hour, s.minute)}
                </Text>
                <View style={styles.stepGroup}>
                  <StepButton label="시 −" onPress={() => changeTime(item.key, 'hour', -1)} />
                  <StepButton label="시 +" onPress={() => changeTime(item.key, 'hour', 1)} />
                </View>
                <View style={styles.stepGroup}>
                  <StepButton label="분 −" onPress={() => changeTime(item.key, 'minute', -1)} />
                  <StepButton label="분 +" onPress={() => changeTime(item.key, 'minute', 1)} />
                </View>
              </View>
            ) : null}
          </View>
        );
      })}

      <Text style={styles.hint}>분은 10분 단위로 바뀌어요. 바꾸면 바로 적용돼요.</Text>

      <Text style={styles.testTitle}>테스트 알림 보내기 (10초 뒤)</Text>
      <View style={styles.testRow}>
        {[
          { kind: 'morning', label: '아침 미션' },
          { kind: 'weekly', label: '주간 리포트' },
        ].map((t) => (
          <Pressable
            key={t.kind}
            onPress={() => handleTest(t.kind)}
            disabled={testing !== null}
            style={({ pressed }) => [styles.testButton, (pressed || testing === t.kind) && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${t.label} 테스트 알림 보내기`}
          >
            <Text style={styles.testText}>{testing === t.kind ? '예약 중…' : t.label}</Text>
          </Pressable>
        ))}
      </View>

      {notice ? (
        <Text style={[styles.notice, noticeIsError && styles.noticeError]} accessibilityRole="alert">
          {notice}
        </Text>
      ) : null}
    </View>
  );
}

function StepButton({ label, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label.replace('−', '빼기').replace('+', '더하기')}
      hitSlop={4}
    >
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  item: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 18, fontWeight: '600', color: colors.text },
  desc: { marginTop: 2, fontSize: 14, color: colors.subText },
  timeRow: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  timeText: { minWidth: 92, fontSize: 20, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  stepGroup: { flexDirection: 'row', gap: 6 },
  step: {
    minWidth: 52,
    height: 44,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  intervalRow: { marginTop: 10, flexDirection: 'row', gap: 8 },
  intervalChip: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intervalChipOn: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  intervalText: { fontSize: 16, fontWeight: '600', color: colors.text },
  intervalTextOn: { color: colors.primary },
  hint: { marginTop: 10, fontSize: 13, color: colors.subText },
  testTitle: { marginTop: 14, fontSize: 15, fontWeight: '600', color: colors.text },
  testRow: { flexDirection: 'row', gap: 8 },
  testButton: {
    flex: 1,
    marginTop: 8,
    height: 50,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testText: { fontSize: 17, fontWeight: '600', color: colors.primary },
  pressed: { opacity: 0.6 },
  notice: { marginTop: 10, fontSize: 15, lineHeight: 22, color: colors.primary, fontWeight: '600' },
  noticeError: { color: colors.warningText },
});
