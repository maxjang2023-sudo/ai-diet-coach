import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import { colors } from '../../constants/theme';

// 운동 수정 화면 아래에 붙는 막대 두 가지
//   1) 휴식 타이머: 남은 시간(크게) · "+15초" · "건너뛰기". 끝나면 진동 2번 → onFinish()
//      endAt(끝나는 시각, ms)으로 계산하므로 앱이 백그라운드에 갔다 와도 맞다.
//   2) 다음 운동: 마지막 세트 ✓ 후 "다음 운동 · 이름" 버튼 → onNext()

const fmt = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const remainingOf = (endAt) => Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
const LATE_MS = 3000; // 끝난 지 3초 넘게 지나서 알아챘으면(백그라운드에서 돌아옴) 진동 생략 (알림이 이미 알려 줌)

async function buzzTwice() {
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await new Promise((r) => setTimeout(r, 350));
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch (e) {
    // 진동을 못 하는 기기는 그냥 넘어감
  }
}

// onLayout: 막대의 실제 높이를 화면에 알려 줌 (그만큼 스크롤 아래에 여백 → 저장 버튼이 가려지지 않게)
export function RestTimerBar({ endAt, totalSec, onAdd15, onSkip, onFinish, onLayout }) {
  const [left, setLeft] = useState(() => remainingOf(endAt));
  const finished = useRef(false);

  useEffect(() => {
    finished.current = false;
    function tick() {
      const sec = remainingOf(endAt);
      setLeft(sec);
      if (sec <= 0 && !finished.current) {
        finished.current = true;
        if (Date.now() - endAt < LATE_MS) buzzTwice();
        onFinish();
      }
    }
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [endAt, onFinish]);

  return (
    <View style={styles.bar} accessibilityLiveRegion="polite" onLayout={onLayout}>
      <View style={styles.timeBox}>
        <Text style={styles.label}>휴식 {totalSec}초</Text>
        <Text style={styles.time} accessibilityLabel={`남은 휴식 ${left}초`}>
          {fmt(left)}
        </Text>
      </View>
      <Pressable
        onPress={onAdd15}
        style={({ pressed }) => [styles.smallButton, pressed && styles.pressed]}
        accessibilityRole="button"
        hitSlop={6}
      >
        <Text style={styles.smallText}>+15초</Text>
      </Pressable>
      <Pressable
        onPress={onSkip}
        style={({ pressed }) => [styles.smallButton, styles.skip, pressed && styles.pressed]}
        accessibilityRole="button"
        hitSlop={6}
      >
        <Text style={[styles.smallText, styles.skipText]}>건너뛰기</Text>
      </Pressable>
    </View>
  );
}

export function NextExerciseBar({ nextName, saving, onNext, onLayout }) {
  return (
    <View style={styles.bar} onLayout={onLayout}>
      <Pressable
        onPress={onNext}
        disabled={saving}
        style={({ pressed }) => [styles.nextButton, (pressed || saving) && styles.pressed]}
        accessibilityRole="button"
        accessibilityHint="지금 운동을 저장하고 다음 운동 수정 화면으로 넘어가요"
      >
        <Text style={styles.nextText} numberOfLines={1}>
          {saving ? '저장 중…' : `다음 운동 · ${nextName}`}
        </Text>
      </Pressable>
    </View>
  );
}

// 막대 높이를 재기 전에 쓰는 어림값 (실제 높이는 onLayout 으로 잰다)
export const BAR_HEIGHT = 120;

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  timeBox: { flex: 1 },
  label: { fontSize: 13, color: colors.subText },
  time: { fontSize: 40, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  smallButton: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  skip: { backgroundColor: colors.primary },
  skipText: { color: '#fff' },
  nextButton: {
    flex: 1,
    height: 54,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  nextText: { fontSize: 18, fontWeight: '700', color: '#fff' },
  pressed: { opacity: 0.8 },
});
