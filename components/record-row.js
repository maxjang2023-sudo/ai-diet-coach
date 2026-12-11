import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import { formatDayWithWeekday } from '../lib/date';

// 리포트의 기록 목록 한 줄. 누르면 onPress(날짜) 가 불린다.
// record: lib/storage 의 기록 모양
// 디자인 (33일차): 목록 전체가 흰 카드 하나처럼 (first/last 줄만 둥글게), 값이 있는 것만 한 줄로

function hasStrongSideEffect(record) {
  return Object.values(record.sideEffects ?? {}).some((v) => v !== null && v >= 2);
}

const has = (n) => n !== null && n !== undefined;

// showGlp1: GLP-1 모드일 때만 💉·부작용 표시
// injection: 💉를 보여줄지 (리포트 탭이 lib/injection-schedule 의 showInjectionOn 으로 정해서 넘김)
// proteinG: 보여줄 단백질 (식사 기록 합계 또는 예전 입력값, 리포트 탭이 정해서 넘김)
// first / last: 목록의 첫 줄·마지막 줄 (둥근 모서리)
export default function RecordRow({ record, proteinG, onPress, showGlp1 = false, injection = false, first = false, last = false }) {
  const strongSideEffect = showGlp1 && hasStrongSideEffect(record);
  const details = [
    has(record.appetite) ? `식욕 ${record.appetite}` : null,
    has(proteinG) ? `단백질 ${Math.round(proteinG)}g` : null,
    has(record.waterL) ? `물 ${record.waterL}L` : null,
  ].filter(Boolean);

  return (
    <Pressable
      onPress={() => onPress(record.date)}
      style={({ pressed }) => [styles.row, first && styles.first, last && styles.last, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint="이 날짜 기록을 열어 수정할 수 있어요"
    >
      <View style={styles.left}>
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
        {details.length ? <Text style={styles.details}>{details.join(' · ')}</Text> : null}
      </View>
      <Text style={[styles.weight, !has(record.weightKg) && styles.weightEmpty]}>
        {has(record.weightKg) ? record.weightKg.toFixed(1) : '—'}
        {has(record.weightKg) ? <Text style={styles.unit}> kg</Text> : null}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  first: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 16 },
  last: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20, borderBottomWidth: 0, paddingBottom: 16 },
  pressed: { backgroundColor: colors.primaryLight },
  left: { flex: 1, marginRight: 12 },
  dateBox: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  date: { fontSize: 15, fontWeight: '700', color: colors.text },
  injection: { fontSize: 13 },
  sideBadge: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warningBorder,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  sideBadgeText: { fontSize: 11, fontWeight: '700', color: colors.warningText },
  details: { marginTop: 3, fontSize: 13, color: colors.subText },
  weight: { fontSize: 17, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  weightEmpty: { color: '#B8BEC7' },
  unit: { fontSize: 13, fontWeight: '600', color: colors.subText },
});
