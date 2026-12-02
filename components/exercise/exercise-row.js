import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { describeExercise } from '../../lib/exercise-format';

// 운동 목록 한 줄. 누르면 onPress(entry)
//   근력: "4세트 · 60kg × 10회 · 볼륨 2,400kg"   유산소·하이록스: "30분 · 5km"
export default function ExerciseRow({ entry, onPress }) {
  const detail = describeExercise(entry);
  return (
    <Pressable
      onPress={() => onPress(entry)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint="눌러서 수정하거나 삭제할 수 있어요"
    >
      <View style={styles.top}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{entry.category}</Text>
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {entry.name}
        </Text>
        {entry.rpe !== null && entry.rpe !== undefined ? (
          <Text style={styles.rpe}>힘든 정도 {entry.rpe}</Text>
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
  row: {
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { backgroundColor: colors.primaryLight },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { backgroundColor: colors.primaryLight, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  badgeText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  name: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text },
  rpe: { fontSize: 12, color: colors.subText },
  detail: { marginTop: 6, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
  memo: { marginTop: 4, fontSize: 13, color: colors.subText },
});
