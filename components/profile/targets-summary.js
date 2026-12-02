import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { formatDayWithWeekday } from '../../lib/date';
import { formatNumber } from '../../lib/number-input';

// 계산된 목표 숫자 보여 주기 (처음 설정 마지막 단계, 내 정보). 판정 문구 없음.
// targets: lib/nutrition-targets 의 targetsForProfile() 결과
export const DISCLAIMER = '참고용 목표예요. 질환이 있거나 약을 복용 중이면 의료진과 상의하세요.';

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

export default function TargetsSummary({ targets }) {
  if (!targets) {
    return <Text style={styles.missing}>목표를 계산하려면 프로필 항목을 모두 입력해 주세요.</Text>;
  }
  const weightSub =
    targets.weightSource === 'log' && targets.weightDate
      ? `최근 기록 · ${formatDayWithWeekday(targets.weightDate)}`
      : '시작 체중';
  const kcalSub =
    targets.deficitKcal > 0
      ? `유지 칼로리 − ${targets.deficitKcal}${targets.floorApplied ? ` · 하한 ${formatNumber(targets.kcalFloor, 0)}` : ''}`
      : '유지 칼로리';

  return (
    <View>
      <Row label="목표 칼로리" value={`${formatNumber(targets.targetKcal, 0)} kcal`} sub={kcalSub} />
      <Row
        label="단백질 목표"
        value={`${formatNumber(targets.protein.targetG, 0)} g`}
        sub={`범위 ${targets.protein.minG}~${targets.protein.maxG} g`}
      />
      <Row label="유지 칼로리" value={`${formatNumber(targets.maintenanceKcal, 0)} kcal`} sub={`활동계수 ${targets.activityFactor}`} />
      <Row label="기초대사량" value={`${formatNumber(targets.bmrKcal, 0)} kcal`} />
      <Row label="계산에 쓴 체중" value={`${formatNumber(targets.weightKg, 1)} kg`} sub={weightSub} />
      <Text style={styles.disclaimer}>{DISCLAIMER}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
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
  missing: { fontSize: 15, color: colors.subText },
  disclaimer: { marginTop: 12, fontSize: 13, lineHeight: 19, color: colors.subText },
});
