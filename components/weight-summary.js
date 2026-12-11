import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import { formatDayWithWeekday } from '../lib/date';

// 리포트 맨 위 요약 카드. 숫자만 보여 준다. (좋다/나쁘다 판정 없음 → 변화 칩도 중립 색)
// summary: lib/weight-stats 의 summarizeWeight() 결과
// 디자인 (33일차): 큰 최근 체중 + 변화 칩 2개(지난주 대비 · 시작 대비) + 이번 주 / 지난주 평균 두 칸

const DASH = '—';

function kgText(n) {
  return n === null || n === undefined ? DASH : n.toFixed(1);
}

// 변화: +0.3 kg / −0.3 kg / 0.0 kg
export function formatChange(n) {
  if (n === null || n === undefined) return DASH;
  if (n > 0) return `+${n.toFixed(1)} kg`;
  if (n < 0) return `−${Math.abs(n).toFixed(1)} kg`;
  return '0.0 kg';
}

function Chip({ label, value }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipLabel}>{label}</Text>
      <Text style={styles.chipValue}>{value}</Text>
    </View>
  );
}

function Avg({ label, value, count }) {
  return (
    <View style={styles.avg}>
      <Text style={styles.avgLabel}>{label}</Text>
      <Text style={styles.avgValue}>
        {kgText(value)}
        <Text style={styles.avgUnit}> kg</Text>
      </Text>
      <Text style={styles.avgSub}>{count}일 기록</Text>
    </View>
  );
}

export default function WeightSummary({ summary }) {
  const { latest, start, thisWeek, lastWeek, weekChange, totalChange } = summary;

  return (
    <View style={styles.card}>
      <Text style={styles.label}>최근 체중</Text>
      <View style={styles.heroRow}>
        <Text style={styles.hero}>
          {kgText(latest?.weight)}
          <Text style={styles.heroUnit}> kg</Text>
        </Text>
        <Text style={styles.heroDate}>{latest ? formatDayWithWeekday(latest.date) : '체중 기록 없음'}</Text>
      </View>

      <View style={styles.chips}>
        <Chip label="지난주 대비" value={formatChange(weekChange)} />
        <Chip label="시작 대비" value={formatChange(totalChange)} />
      </View>
      {start ? (
        <Text style={styles.startText}>
          시작 {kgText(start.weight)} kg · {formatDayWithWeekday(start.date)}
        </Text>
      ) : null}

      <View style={styles.avgRow}>
        <Avg label="이번 주 평균" value={thisWeek.average} count={thisWeek.count} />
        <View style={styles.divider} />
        <Avg label="지난주 평균" value={lastWeek.average} count={lastWeek.count} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 18, marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '600', color: colors.subText },
  heroRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 2 },
  hero: { fontSize: 34, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  heroUnit: { fontSize: 17, fontWeight: '700', color: colors.subText },
  heroDate: { fontSize: 13, color: colors.subText },
  chips: { flexDirection: 'row', gap: 8, marginTop: 12 },
  chip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  chipLabel: { fontSize: 13, color: colors.subText },
  chipValue: { fontSize: 15, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  startText: { marginTop: 6, fontSize: 12, color: colors.subText, textAlign: 'right' },
  avgRow: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  avg: { flex: 1, alignItems: 'center' },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  avgLabel: { fontSize: 13, color: colors.subText },
  avgValue: { marginTop: 2, fontSize: 20, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  avgUnit: { fontSize: 13, fontWeight: '600', color: colors.subText },
  avgSub: { marginTop: 1, fontSize: 12, color: colors.subText },
});
