import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import { formatNumber, toNumber } from '../lib/number-input';
import { DISCLAIMER } from './profile/targets-summary';

// 오늘 기록 탭 맨 위 "오늘 목표" 카드: 목표 칼로리, 단백질(입력값 / 목표), 진행 막대. 판정 문구 없음.
// targets: targetsForProfile() 결과, proteinText: 지금 화면 단백질 입력칸 값(글자), title: 카드 제목
export default function TodayTargetCard({ targets, loading, proteinText, title }) {
  const protein = toNumber(proteinText ?? '');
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
                {protein === null ? '—' : formatNumber(protein, 0)} / {formatNumber(goal, 0)}g
              </Text>
            </View>
            <View
              style={styles.track}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: goal, now: protein ?? 0 }}
            >
              <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
            </View>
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
  missing: { fontSize: 15, color: colors.subText },
  disclaimer: { marginTop: 6, marginHorizontal: 4, fontSize: 12, lineHeight: 17, color: colors.subText },
});
