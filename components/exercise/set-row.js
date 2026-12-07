import { useRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../constants/theme';
import { cleanNumber } from '../../lib/number-input';

// 세트 표의 한 줄: 번호 | 무게 | 횟수(또는 초) | 완료 | ×
// 왼쪽으로 밀면 뒤에 숨은 "삭제" 버튼이 나온다. (× 버튼으로도 삭제)
// set: { weight: '60', reps: '10', sec: '', completed: false, warmup: false }  (입력 중이라 글자로 들고 있음)
// label: 번호 칸 글자 (본 세트 '1', '2'… / 워밍업 'W'), timed: true 면 횟수 대신 초 입력

export const ACTION_WIDTH = 76;

export default function SetRow({ label, set, timed = false, onChange, onDelete }) {
  const number = set.warmup ? '워밍업' : label; // 읽어 주기용
  const translateX = useRef(new Animated.Value(0)).current;
  const isOpen = useRef(false);

  function snap(open) {
    isOpen.current = open;
    Animated.spring(translateX, {
      toValue: open ? -ACTION_WIDTH : 0,
      useNativeDriver: true,
      bounciness: 0,
    }).start();
  }

  const pan = useRef(
    PanResponder.create({
      // 옆으로 확실히 밀 때만 잡는다 (위아래 스크롤은 그대로)
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => {
        const base = isOpen.current ? -ACTION_WIDTH : 0;
        translateX.setValue(Math.min(0, Math.max(-ACTION_WIDTH * 1.4, base + g.dx)));
      },
      onPanResponderRelease: (_, g) => {
        const base = isOpen.current ? -ACTION_WIDTH : 0;
        snap(base + g.dx < -ACTION_WIDTH / 2);
      },
      onPanResponderTerminate: () => snap(isOpen.current),
      onPanResponderTerminationRequest: () => false,
    })
  ).current;

  return (
    <View style={styles.wrap}>
      {/* 밀었을 때 보이는 삭제 버튼 */}
      <Pressable
        onPress={onDelete}
        style={styles.swipeAction}
        accessibilityRole="button"
        accessibilityLabel={`${number}세트 삭제`}
      >
        <Text style={styles.swipeActionText}>삭제</Text>
      </Pressable>

      <Animated.View style={[styles.row, { transform: [{ translateX }] }]} {...pan.panHandlers}>
        <Text style={[styles.number, set.warmup && styles.warmup]}>{label}</Text>
        <TextInput
          style={[styles.input, set.completed && styles.inputDone]}
          value={set.weight}
          onChangeText={(t) => onChange({ weight: cleanNumber(t, 2) })}
          keyboardType="decimal-pad"
          placeholder="—"
          placeholderTextColor={colors.subText}
          accessibilityLabel={`${number}세트 무게`}
        />
        {timed ? (
          <TextInput
            style={[styles.input, set.completed && styles.inputDone]}
            value={set.sec}
            onChangeText={(t) => onChange({ sec: cleanNumber(t, 0) })}
            keyboardType="number-pad"
            placeholder="—"
            placeholderTextColor={colors.subText}
            accessibilityLabel={`${number}세트 시간 초`}
          />
        ) : (
          <TextInput
            style={[styles.input, set.completed && styles.inputDone]}
            value={set.reps}
            onChangeText={(t) => onChange({ reps: cleanNumber(t, 0) })}
            keyboardType="number-pad"
            placeholder="—"
            placeholderTextColor={colors.subText}
            accessibilityLabel={`${number}세트 횟수`}
          />
        )}
        <Pressable
          onPress={() => onChange({ completed: !set.completed })}
          style={[styles.check, set.completed && styles.checkOn]}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: set.completed }}
          accessibilityLabel={`${number}세트 완료`}
          hitSlop={4}
        >
          <Text style={[styles.checkText, set.completed && styles.checkTextOn]}>✓</Text>
        </Pressable>
        <Pressable
          onPress={onDelete}
          style={styles.remove}
          accessibilityRole="button"
          accessibilityLabel={`${number}세트 삭제`}
          hitSlop={6}
        >
          <Text style={styles.removeText}>×</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

// 세트 표 머리줄과 칸 너비를 맞추기 위해 내보낸다
export const COLUMN = { number: 34, check: 44, remove: 30, gap: 8 };

const styles = StyleSheet.create({
  wrap: { marginBottom: 8, borderRadius: 10, overflow: 'hidden' },
  swipeAction: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: ACTION_WIDTH,
    backgroundColor: '#D32F2F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeActionText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: COLUMN.gap,
    backgroundColor: colors.card,
    paddingVertical: 2,
  },
  number: { width: COLUMN.number, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.text },
  warmup: { color: colors.subText, fontSize: 15 },
  input: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 10,
    fontSize: 18,
    textAlign: 'center',
    color: colors.text,
    backgroundColor: '#fff',
  },
  inputDone: { backgroundColor: colors.primaryLight, borderColor: colors.primaryLight },
  check: {
    width: COLUMN.check,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkText: { fontSize: 20, fontWeight: '700', color: colors.border },
  checkTextOn: { color: '#fff' },
  remove: { width: COLUMN.remove, height: 44, alignItems: 'center', justifyContent: 'center' },
  removeText: { fontSize: 24, color: colors.subText },
});
