import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { dailyMacroGoal } from '../../lib/nutrition-targets';
import { formatNumber } from '../../lib/number-input';
import ProgressBar from '../progress-bar';

// 식사 탭 합계 카드 (디자인 4단계, 30일차): 큰 칼로리 숫자 + 막대, 아래 탄수·단백질·지방 막대 3칸.
// 숫자만 보여 준다 (목표를 넘어도 경고 문구 없음).
// totals: mealTotals() 결과, targets: targetsForProfile() 결과, title: 카드 제목, note: 아래 작은 글씨(사진 분석 남은 횟수 등)
const DASH = '—';
const fmt = (n, d = 0) => (n === null || n === undefined || !Number.isFinite(n) ? DASH : formatNumber(n, d));

export default function MealDayTotals({ title, totals, targets, loading, note }) {
  const kcalGoal = targets?.targetKcal ?? null;
  const proteinGoal = targets?.protein?.targetG ?? null;
  const goal = kcalGoal !== null && proteinGoal !== null ? dailyMacroGoal(kcalGoal, proteinGoal) : null;
  const macros = [
    { label: '탄수', now: totals?.carbsG ?? 0, goal: goal?.carbsG ?? null, color: colors.primary },
    { label: '단백질', now: totals?.proteinG ?? 0, goal: goal?.proteinG ?? null, color: colors.text },
    { label: '지방', now: totals?.fatG ?? 0, goal: goal?.fatG ?? null, color: '#8A919C' },
  ];

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      {loading || !totals ? (
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      ) : (
        <>
          <Text style={styles.kcal}>
            {fmt(totals.kcal ?? 0) /* 아직 안 먹었으면 0 */}
            <Text style={styles.kcalGoal}> / {fmt(kcalGoal)} kcal</Text>
          </Text>
          <View style={styles.bar}>
            <ProgressBar value={totals.kcal ?? 0} max={kcalGoal} height={10} />
          </View>
          <View style={styles.macroRow}>
            {macros.map((m) => {
              const pct = m.goal ? Math.min(100, Math.round((m.now / m.goal) * 100)) : 0;
              return (
                <View key={m.label} style={styles.macro}>
                  <Text style={styles.macroLabel}>{m.label}</Text>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${pct}%`, backgroundColor: m.color }]} />
                  </View>
                  <Text style={styles.macroValue}>
                    {fmt(m.now)}
                    <Text style={styles.macroGoal}> / {m.goal === null ? DASH : fmt(m.goal)}g</Text>
                  </Text>
                </View>
              );
            })}
          </View>
        </>
      )}
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 18, marginBottom: 12 },
  title: { fontSize: 14, fontWeight: '700', color: colors.subText },
  loading: { marginVertical: 16 },
  kcal: { marginTop: 4, fontSize: 28, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  kcalGoal: { fontSize: 15, fontWeight: '500', color: colors.subText },
  bar: { marginTop: 10 },
  macroRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
  macro: { flex: 1, gap: 6 },
  macroLabel: { fontSize: 13, color: colors.subText },
  track: { height: 8, borderRadius: 4, backgroundColor: '#EEF0F3', overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  macroValue: { fontSize: 14, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  macroGoal: { fontWeight: '400', color: colors.subText },
  note: { marginTop: 12, fontSize: 12, color: colors.subText, textAlign: 'right' },
});
