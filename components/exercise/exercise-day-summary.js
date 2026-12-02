import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { formatNumber } from '../../lib/number-input';

// 운동 탭 요약 카드. 숫자만 보여 준다. (판정 문구 없음)
// day: summarizeExerciseDay() 결과, week: summarizeExerciseWeek() 결과, weekLabel: 주 이름
// day/week 가 null 이면 불러오는 중
const DASH = '—';

function Row({ label, value }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

export default function ExerciseDaySummary({ day, week, weekLabel }) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>그날 요약</Text>
      {day && week ? (
        <>
          <Row label="근력운동" value={day.didStrength ? '✅' : DASH} />
          <Row
            label="근력 완료 세트"
            value={day.strengthCompletedSets === null ? DASH : `${day.strengthCompletedSets}세트`}
          />
          <Row
            label="유산소 시간"
            value={day.cardioDurationMin === null ? DASH : `${formatNumber(day.cardioDurationMin, 1)}분`}
          />
          <Row label={weekLabel} value={`${week.strengthDays}일`} />
        </>
      ) : (
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 6 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  label: { fontSize: 16, color: colors.subText, flexShrink: 1, marginRight: 12 },
  value: { fontSize: 19, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  loading: { marginVertical: 20 },
});
