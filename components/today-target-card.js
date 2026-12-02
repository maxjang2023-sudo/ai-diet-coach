import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import { formatNumber } from '../lib/number-input';
import { DISCLAIMER } from './profile/targets-summary';

// 오늘 기록 탭 맨 위 "오늘 목표" 카드: 목표 칼로리, 단백질(먹은 양 / 목표), 진행 막대. 판정 문구 없음.
// targets: targetsForProfile() 결과, protein: 단백질 g (없으면 null), proteinSource: 어디서 온 값인지 작은 글씨
export default function TodayTargetCard({ targets, loading, protein, proteinSource, title }) {
  const goal = targets?.protein.targetG ?? null;
  const ratio = goal && protein !== null ? Math.min(1, Math.max(0, protein / goal)) : 0;

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        {loading ? (
          <ActivityIndicator style={styles.loading} color={colors.primary} />
        ) : targets ? (
          <>
            <View style={styles.row}>
              <Text style={styles.label}>목표 칼로리</Text>
              <Text style={styles.value}>{formatNumber(targets.targetKcal, 0)} kcal</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>단백질</Text>
              <Text style={styles.value}>
                {protein === null || protein === undefined ? '—' : formatNumber(protein, 1)} / {formatNumber(goal, 0)}g
              </Text>
            </View>
            <View
              style={styles.track}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: goal, now: protein ?? 0 }}
            >
              <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
            </View>
            {proteinSource ? <Text style={styles.source}>단백질: {proteinSource}</Text> : null}
          </>
        ) : (
          <Text style={styles.missing}>내 정보에서 프로필을 확인해 주세요.</Text>
        )}
      </View>
      <Text style={styles.disclaimer}>{DISCLAIMER}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 12 },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 8 },
  loading: { marginVertical: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  label: { fontSize: 16, color: colors.subText },
  value: { fontSize: 20, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  track: { marginTop: 8, height: 10, borderRadius: 5, backgroundColor: colors.primaryLight, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5, backgroundColor: colors.primary },
  source: { marginTop: 6, fontSize: 12, color: colors.subText },
  missing: { fontSize: 15, color: colors.subText },
  disclaimer: { marginTop: 6, marginHorizontal: 4, fontSize: 12, lineHeight: 17, color: colors.subText },
});
