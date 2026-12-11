import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { colors } from '../../constants/theme';
import { formatNumber } from '../../lib/number-input';

// 운동 탭 요약 (디자인 6단계, 32일차): 작은 칸 3개 한 줄 — 근력 완료 세트 / 유산소 / 그 주 근력일. 숫자만 (판정 문구 없음)
// day: summarizeExerciseDay() 결과, week: summarizeExerciseWeek() 결과, weekLabel: 주 이름 (예: "이번 주(월~일) 근력운동")
// day/week 가 null 이면 불러오는 중

export default function ExerciseDaySummary({ day, week, weekLabel }) {
  if (!day || !week) {
    return (
      <View style={[styles.row, styles.loadingBox]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  const thisWeek = weekLabel?.startsWith('이번 주');
  return (
    <View style={styles.row}>
      <Tile
        icon="dumbbell"
        label="근력 완료"
        value={String(day.strengthCompletedSets ?? 0) /* 기록이 없으면 0 */}
        unit="세트"
      />
      <Tile
        icon="run"
        label="유산소"
        value={formatNumber(day.cardioDurationMin ?? 0, 0)}
        unit="분"
      />
      <Tile icon="calendar-check-outline" label={thisWeek ? '이번 주 근력' : '그 주 근력'} value={String(week.strengthDays)} unit="일" />
    </View>
  );
}

function Tile({ icon, label, value, unit }) {
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label} ${value}${unit}`}>
      <MaterialCommunityIcons name={icon} size={20} color={colors.primary} />
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>
        {value}
        <Text style={styles.unit}> {unit}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  loadingBox: { height: 96, alignItems: 'center', justifyContent: 'center' },
  tile: { flex: 1, backgroundColor: colors.card, borderRadius: 18, padding: 14, gap: 4 },
  label: { fontSize: 13, color: colors.subText },
  value: { fontSize: 20, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  unit: { fontSize: 12, fontWeight: '500', color: colors.subText },
});
