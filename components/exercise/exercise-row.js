import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { describeExercise } from '../../lib/exercise-format';
import { STRENGTH, summarizeSets } from '../../lib/exercise-stats';
import { isTimedExerciseName } from '../../lib/workout-recommend';

// 운동 목록 한 줄. 누르면 onPress(entry)
//   근력: "3세트 · 완료 2/3 · 워밍업 1 · 60kg × 10회 · 볼륨 1,200kg" (모두 완료면 오른쪽 ✓)   유산소·하이록스: "30분 · 5km"
//   유산소·하이록스·기타: 오른쪽 ✓ 로 완료 체크 (onToggleCompleted(entry)). 근력은 수정 화면에서 세트마다 ✓
//   시간으로 하는 코어 운동(플랭크 등)은 "코어"로 표시 (저장된 구분은 근력 그대로)
//   selecting(운동 탭 "선택" 중): 왼쪽에 체크칸(selected), 오른쪽 완료 체크는 숨김. 줄을 누르면 onPress(entry) = 체크

// 목록에 보이는 구분 이름
function badgeOf(entry) {
  const timed = isTimedExerciseName(entry.name) || (entry.sets ?? []).some((s) => s.durationSec !== null && s.durationSec !== undefined);
  return entry.category === STRENGTH && timed ? '코어' : entry.category;
}

export default function ExerciseRow({ entry, onPress, onToggleCompleted, selecting = false, selected = false }) {
  const detail = describeExercise(entry);
  const checkable = !selecting && entry.category !== STRENGTH && onToggleCompleted;
  // 근력: 본 세트를 모두 완료했으면 오른쪽에 ✓ (누르는 버튼 아님, 세트 ✓ 는 수정 화면에서)
  const sets = entry.category === STRENGTH ? summarizeSets(entry.sets) : null;
  const allDone = !selecting && Boolean(sets && sets.setCount > 0 && sets.completedCount === sets.setCount);
  return (
    <Pressable
      onPress={() => onPress(entry)}
      style={({ pressed }) => [styles.row, (pressed || (selecting && selected)) && styles.pressed]}
      accessibilityRole={selecting ? 'checkbox' : 'button'}
      accessibilityState={selecting ? { checked: selected } : undefined}
      accessibilityHint={selecting ? '눌러서 선택하거나 선택을 풀 수 있어요' : '눌러서 수정하거나 삭제할 수 있어요'}
    >
      <View style={styles.top}>
        {selecting ? (
          <View style={[styles.select, selected && styles.checkOn]}>
            <Text style={[styles.checkText, selected && styles.checkTextOn]}>✓</Text>
          </View>
        ) : null}
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badgeOf(entry)}</Text>
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {entry.name}
        </Text>
        {allDone ? (
          <View style={[styles.check, styles.checkOn]} accessibilityLabel={`${entry.name} 모든 세트 완료`}>
            <Text style={[styles.checkText, styles.checkTextOn]}>✓</Text>
          </View>
        ) : null}
        {checkable ? (
          <Pressable
            onPress={() => onToggleCompleted(entry)}
            style={[styles.check, entry.completed && styles.checkOn]}
            hitSlop={8}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: entry.completed }}
            accessibilityLabel={`${entry.name} 완료`}
          >
            <Text style={[styles.checkText, entry.completed && styles.checkTextOn]}>✓</Text>
          </Pressable>
        ) : null}
      </View>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      {entry.memo ? (
        <Text style={styles.memo} numberOfLines={1}>
          {entry.memo}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 디자인 6단계 (32일차): 둥근 체크, 글자 조금 작게
  row: {
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { backgroundColor: colors.primaryLight },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { backgroundColor: colors.primaryLight, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  name: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  check: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  select: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkText: { fontSize: 18, fontWeight: '700', color: colors.border },
  checkTextOn: { color: '#fff' },
  detail: { marginTop: 6, fontSize: 14, color: colors.subText, fontVariant: ['tabular-nums'] },
  memo: { marginTop: 4, fontSize: 13, color: colors.subText },
});
