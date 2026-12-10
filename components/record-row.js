import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import { formatDayWithWeekday } from '../lib/date';

// 리포트의 기록 목록 한 줄. 누르면 onPress(날짜) 가 불린다.
// record: lib/storage 의 기록 모양

const DASH = '—';

function hasStrongSideEffect(record) {
  return Object.values(record.sideEffects ?? {}).some((v) => v !== null && v >= 2);
}

function withUnit(n, unit) {
  return n === null || n === undefined ? DASH : `${n}${unit}`;
}

// showGlp1: GLP-1 모드일 때만 💉·부작용 표시
// injection: 💉를 보여줄지 (리포트 탭이 lib/injection-schedule 의 showInjectionOn 으로 정해서 넘김)
// proteinG: 보여줄 단백질 (식사 기록 합계 또는 예전 입력값, 리포트 탭이 정해서 넘김)
export default function RecordRow({ record, proteinG, onPress, showGlp1 = false, injection = false }) {
  const weight = record.weightKg == null ? DASH : `${record.weightKg.toFixed(1)} kg`;
  const strongSideEffect = showGlp1 && hasStrongSideEffect(record);

  return (
    <Pressable
      onPress={() => onPress(record.date)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint="이 날짜 기록을 열어 수정할 수 있어요"
    >
      <View style={styles.top}>
        <View style={styles.dateBox}>
          <Text style={styles.date}>{formatDayWithWeekday(record.date)}</Text>
          {showGlp1 && injection ? (
            <Text style={styles.injection} accessibilityLabel="주사한 날">
              💉
            </Text>
          ) : null}
          {strongSideEffect ? (
            <View style={styles.sideBadge} accessibilityLabel="부작용 2점 이상">
              <Text style={styles.sideBadgeText}>부작용</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.weight}>{weight}</Text>
      </View>
      <Text style={styles.details}>
        식욕 {withUnit(record.appetite, '')}
        {'  ·  '}단백질 {withUnit(proteinG, 'g')}
        {'  ·  '}물 {withUnit(record.waterL, 'L')}
      </Text>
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
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateBox: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  date: { fontSize: 17, fontWeight: '600', color: colors.text },
  injection: { fontSize: 15 },
  sideBadge: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warningBorder,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  sideBadgeText: { fontSize: 11, fontWeight: '700', color: colors.warningText },
  weight: { fontSize: 18, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  details: { marginTop: 6, fontSize: 14, color: colors.subText },
});
