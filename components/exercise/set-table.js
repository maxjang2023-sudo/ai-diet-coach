import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { setsVolume } from '../../lib/exercise-stats';
import { formatNumber, toNumber } from '../../lib/number-input';
import SetRow, { COLUMN } from './set-row';

// 세트 표: 세트 번호 | 무게 kg | 횟수 (시간 운동이면 초) | 완료 체크
//   - 워밍업 세트는 번호 대신 "W". 본 세트 번호·완료 수·볼륨에서 빠진다
//   - "세트 추가": 바로 위 세트의 무게·횟수를 복사해서 한 줄 추가 (완료는 꺼진 채로)
//   - 세트 줄을 왼쪽으로 밀거나 × 를 눌러 삭제
//   - 볼륨(완료한 세트의 무게 × 횟수 합계)을 실시간으로 보여 준다
// sets: [{ key, weight, reps, sec, completed, warmup }]  (weight/reps/sec 는 입력 중이라 글자)
// timed: true 면 횟수 대신 초.  onChange(새 세트 목록)

let keySeed = 0;
export function newSetKey() {
  keySeed += 1;
  return `set-${Date.now()}-${keySeed}`;
}

// 입력 중 세트(글자) → 계산용 세트(숫자)
//   timed: true 면 초만, false 면 횟수만 쓴다 (안 보이는 칸은 비움)
export function setsFromForm(sets, timed = false) {
  return sets.map((s) => ({
    weightKg: toNumber(s.weight),
    reps: timed ? null : toNumber(s.reps),
    durationSec: timed ? toNumber(s.sec ?? '') : null,
    completed: s.completed,
    warmup: Boolean(s.warmup),
  }));
}

export default function SetTable({ sets, timed = false, onChange }) {
  const volume = setsVolume(setsFromForm(sets, timed));
  const working = sets.filter((s) => !s.warmup);
  const completedCount = working.filter((s) => s.completed).length;
  // 번호: 본 세트만 1, 2, 3… (워밍업은 W)
  let no = 0;
  const labels = sets.map((s) => (s.warmup ? 'W' : String((no += 1))));

  function updateSet(index, changes) {
    onChange(sets.map((s, i) => (i === index ? { ...s, ...changes } : s)));
  }

  function removeSet(index) {
    onChange(sets.filter((_, i) => i !== index));
  }

  function addSet() {
    const last = working[working.length - 1] ?? sets[sets.length - 1]; // 본 세트를 복사 (워밍업 말고)
    onChange([
      ...sets,
      { key: newSetKey(), weight: last?.weight ?? '', reps: last?.reps ?? '', sec: last?.sec ?? '', completed: false, warmup: false },
    ]);
  }

  return (
    <View>
      <View style={styles.header}>
        <Text style={[styles.headerText, { width: COLUMN.number }]}>세트</Text>
        <Text style={[styles.headerText, styles.flex]}>무게 kg</Text>
        <Text style={[styles.headerText, styles.flex]}>{timed ? '시간 초' : '횟수'}</Text>
        <Text style={[styles.headerText, { width: COLUMN.check }]}>완료</Text>
        <View style={{ width: COLUMN.remove }} />
      </View>

      {sets.map((s, i) => (
        <SetRow
          key={s.key}
          label={labels[i]}
          set={s}
          timed={timed}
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

      {/* 33일차: 한 줄로 짧게 (볼륨 = 완료한 본 세트의 무게 × 횟수 합계, 워밍업 빼고) */}
      <View style={styles.volumeBox} accessible accessibilityLabel={`완료 ${completedCount}/${working.length}세트, 볼륨 ${volume === null ? '없음' : `${formatNumber(volume, 1)}킬로그램`}`}>
        <Text style={styles.volumeLabel}>
          완료 <Text style={styles.volumeStrong}>{completedCount}/{working.length}</Text>세트
        </Text>
        <Text style={styles.volumeLabel}>
          볼륨 <Text style={styles.volumeStrong}>{volume === null ? '0' : formatNumber(volume, 1)}</Text> kg
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: COLUMN.gap, marginBottom: 6 },
  headerText: { fontSize: 12, fontWeight: '600', color: colors.subText, textAlign: 'center' },
  addButton: {
    marginTop: 4,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontSize: 15, fontWeight: '700', color: colors.primary },
  pressed: { opacity: 0.7 },
  volumeBox: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  volumeLabel: { fontSize: 13, color: colors.subText },
  volumeStrong: { fontSize: 16, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
});
