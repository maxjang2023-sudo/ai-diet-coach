import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { setsVolume } from '../../lib/exercise-stats';
import { formatNumber, toNumber } from '../../lib/number-input';
import SetRow, { COLUMN } from './set-row';

// 세트 표: 세트 번호 | 무게 kg | 횟수 | 완료 체크
//   - "세트 추가": 바로 위 세트의 무게·횟수를 복사해서 한 줄 추가 (완료는 꺼진 채로)
//   - 세트 줄을 왼쪽으로 밀거나 × 를 눌러 삭제
//   - 볼륨(완료한 세트의 무게 × 횟수 합계)을 실시간으로 보여 준다
// sets: [{ key, weight, reps, completed }]  (weight/reps 는 입력 중이라 글자)
// onChange(새 세트 목록)

let keySeed = 0;
export function newSetKey() {
  keySeed += 1;
  return `set-${Date.now()}-${keySeed}`;
}

// 입력 중 세트(글자) → 계산용 세트(숫자)
export function setsFromForm(sets) {
  return sets.map((s) => ({
    weightKg: toNumber(s.weight),
    reps: toNumber(s.reps),
    completed: s.completed,
  }));
}

export default function SetTable({ sets, onChange }) {
  const volume = setsVolume(setsFromForm(sets));
  const completedCount = sets.filter((s) => s.completed).length;

  function updateSet(index, changes) {
    onChange(sets.map((s, i) => (i === index ? { ...s, ...changes } : s)));
  }

  function removeSet(index) {
    onChange(sets.filter((_, i) => i !== index));
  }

  function addSet() {
    const last = sets[sets.length - 1];
    onChange([
      ...sets,
      { key: newSetKey(), weight: last?.weight ?? '', reps: last?.reps ?? '', completed: false },
    ]);
  }

  return (
    <View>
      <View style={styles.header}>
        <Text style={[styles.headerText, { width: COLUMN.number }]}>세트</Text>
        <Text style={[styles.headerText, styles.flex]}>무게 kg</Text>
        <Text style={[styles.headerText, styles.flex]}>횟수</Text>
        <Text style={[styles.headerText, { width: COLUMN.check }]}>완료</Text>
        <View style={{ width: COLUMN.remove }} />
      </View>

      {sets.map((s, i) => (
        <SetRow
          key={s.key}
          number={i + 1}
          set={s}
          onChange={(changes) => updateSet(i, changes)}
          onDelete={() => removeSet(i)}
        />
      ))}

      <Pressable
        onPress={addSet}
        style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <Text style={styles.addText}>+ 세트 추가</Text>
      </Pressable>

      <View style={styles.volumeBox}>
        <Text style={styles.volumeLabel}>
          볼륨 (완료 {completedCount}/{sets.length}세트, 무게 × 횟수 합계)
        </Text>
        <Text style={styles.volumeValue}>{volume === null ? '—' : `${formatNumber(volume, 1)} kg`}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: COLUMN.gap, marginBottom: 6 },
  headerText: { fontSize: 13, fontWeight: '600', color: colors.subText, textAlign: 'center' },
  addButton: {
    marginTop: 4,
    height: 46,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  pressed: { opacity: 0.7 },
  volumeBox: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    backgroundColor: colors.primaryLight,
  },
  volumeLabel: { fontSize: 13, color: colors.text, flexShrink: 1, marginRight: 8 },
  volumeValue: { fontSize: 20, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
});
