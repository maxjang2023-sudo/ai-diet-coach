import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { formatNumber } from '../../lib/number-input';
import ProgressBar from '../progress-bar';

// 식사 탭 합계 카드: 섭취 칼로리 / 목표(막대), 단백질 / 목표(막대), 탄수화물·지방(입력된 것만 작게).
// 숫자만 보여 준다 (목표를 넘어도 경고 문구 없음).
// totals: mealTotals() 결과, targets: targetsForProfile() 결과, title: 카드 제목
const DASH = '—';
const fmt = (n, d = 0) => (n === null || n === undefined ? DASH : formatNumber(n, d));

export default function MealDayTotals({ title, totals, targets, loading }) {
  const kcalGoal = targets?.targetKcal ?? null;
  const proteinGoal = targets?.protein.targetG ?? null;
  const extras = [];
  if (totals?.carbsG !== null && totals?.carbsG !== undefined) extras.push(`탄수화물 ${fmt(totals.carbsG, 1)}g`);
  if (totals?.fatG !== null && totals?.fatG !== undefined) extras.push(`지방 ${fmt(totals.fatG, 1)}g`);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      {loading || !totals ? (
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      ) : (
        <>
          <View style={styles.row}>
            <Text style={styles.label}>칼로리</Text>
            <Text style={styles.value}>
              {fmt(totals.kcal)} / {fmt(kcalGoal)} kcal
            </Text>
          </View>
          <ProgressBar value={totals.kcal ?? 0} max={kcalGoal} />

          <View style={[styles.row, styles.gap]}>
            <Text style={styles.label}>단백질</Text>
            <Text style={styles.value}>
              {fmt(totals.proteinG, 1)} / {fmt(proteinGoal)} g
            </Text>
          </View>
          <ProgressBar value={totals.proteinG ?? 0} max={proteinGoal} />

          {extras.length ? <Text style={styles.extras}>{extras.join(' · ')}</Text> : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 8 },
  loading: { marginVertical: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  gap: { marginTop: 14 },
  label: { fontSize: 16, color: colors.subText },
  value: { fontSize: 19, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  extras: { marginTop: 12, fontSize: 14, color: colors.subText },
});
