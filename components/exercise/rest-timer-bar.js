import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';

import { colors } from '../../constants/theme';

// 운동 수정 화면 아래에 붙는 막대 두 가지
//   1) 휴식 타이머: 남은 시간(크게) · "+15초" · "건너뛰기". 끝나기 3초 전 짧게 1번, 끝나면 "부르르" 3번 → onFinish()
//      endAt(끝나는 시각, ms)으로 계산하므로 앱이 백그라운드에 갔다 와도 맞다.
//   2) 다음 운동: 마지막 세트 ✓ 후 "다음 운동 · 이름" 버튼 → onNext()

const fmt = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
const remainingOf = (endAt) => Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
const LATE_MS = 3000; // 끝난 지 3초 넘게 지나서 알아챘으면(백그라운드에서 돌아옴) 진동 생략 (알림이 이미 알려 줌)

const WARN_MS = 3000; // 끝나기 3초 전 미리 알림

// 진동 (react-native Vibration: 기기 진동 모터라 가벼운 햅틱보다 훨씬 셈)
//   iOS: 한 번 진동 길이는 정해져 있고(약 0.4초), 배열 숫자 = 다음 진동까지 쉬는 시간
//   Android: [쉬기, 진동, 쉬기, 진동, …] (밀리초)
function buzzEnd() {
  Vibration.vibrate(Platform.OS === 'ios' ? [0, 600, 600] : [0, 400, 150, 400, 150, 400]); // 부르르 × 3
}
function buzzWarn() {
  if (Platform.OS === 'ios') Vibration.vibrate(); // 1번 (iOS 는 길이를 못 바꿈)
  else Vibration.vibrate(150); // 짧게 1번
}

// onLayout: 막대의 실제 높이를 화면에 알려 줌 (그만큼 스크롤 아래에 여백 → 저장 버튼이 가려지지 않게)
export function RestTimerBar({ endAt, totalSec, onAdd15, onSkip, onFinish, onLayout }) {
  const [left, setLeft] = useState(() => remainingOf(endAt));
  const finished = useRef(false);
  const warned = useRef(false);

  useEffect(() => {
    finished.current = false;
    warned.current = false;
    function tick() {
      const ms = endAt - Date.now();
      const sec = remainingOf(endAt);
      setLeft(sec);
      // 3초 전: 막 3초 안으로 들어왔을 때만 (백그라운드에서 늦게 돌아온 경우는 건너뜀)
      if (!warned.current && ms > 0 && ms <= WARN_MS) {
        warned.current = true;
        if (ms > WARN_MS - 1000) buzzWarn();
      }
      if (sec <= 0 && !finished.current) {
        finished.current = true;
        Vibration.cancel(); // 미리 알림 진동이 남아 있으면 멈추고
        if (Date.now() - endAt < LATE_MS) buzzEnd();
        onFinish();
      }
    }
    tick();
    const id = setInterval(tick, 250);
    return () => {
      clearInterval(id);
      // 끝나기 전에 건너뛰기·+15초·화면 닫기 → 미리 알림 진동 멈춤 (끝난 뒤 "부르르"는 끊지 않음)
      if (!finished.current) Vibration.cancel();
    };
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
