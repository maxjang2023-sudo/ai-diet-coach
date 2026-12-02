import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import { formatDayWithWeekday } from '../lib/date';

// 리포트 맨 위 요약 카드. 숫자만 보여 준다. (좋다/나쁘다 판정 없음)
// summary: lib/weight-stats 의 summarizeWeight() 결과

const DASH = '—';

function kg(n) {
  return n === null || n === undefined ? DASH : `${n.toFixed(1)} kg`;
}

// 변화: +0.3 kg / −0.3 kg / 0.0 kg
export function formatChange(n) {
  if (n === null || n === undefined) return DASH;
  if (n > 0) return `+${n.toFixed(1)} kg`;
  if (n < 0) return `−${Math.abs(n).toFixed(1)} kg`;
  return '0.0 kg';
}

function Row({ label, value, sub }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.right}>
        <Text style={styles.value}>{value}</Text>
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </View>
    </View>
  );
}

export default function WeightSummary({ summary }) {
  const { latest, start, thisWeek, lastWeek, weekChange, totalChange } = summary;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>체중 요약</Text>
      <Row
        label="최근 체중"
        value={kg(latest?.weight)}
        sub={latest ? formatDayWithWeekday(latest.date) : '체중 기록 없음'}
      />
      <Row
        label="이번 주 평균"
        value={kg(thisWeek.average)}
        sub={`월~일 · ${thisWeek.count}일 기록`}
      />
      <Row
        label="지난주 평균"
        value={kg(lastWeek.average)}
        sub={`월~일 · ${lastWeek.count}일 기록`}
      />
      <Row label="지난주 대비" value={formatChange(weekChange)} />
      <Row
        label="시작 체중 대비"
        value={formatChange(totalChange)}
        sub={start ? `시작 ${kg(start.weight)} · ${formatDayWithWeekday(start.date)}` : null}
      />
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
  label: { fontSize: 16, color: colors.subText },
  right: { alignItems: 'flex-end', flexShrink: 1, marginLeft: 12 },
  value: { fontSize: 20, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  sub: { marginTop: 2, fontSize: 13, color: colors.subText },
});
