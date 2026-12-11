import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { colors } from '../constants/theme';
import { dailyMacroGoal } from '../lib/nutrition-targets';
import { formatNumber } from '../lib/number-input';

// 오늘 기록 탭 맨 위 요약 (디자인 2단계, 28일차) — 시안의 "남은 칼로리 원 + 탄단지 막대 + 작은 카드 3개".
//   숫자만 보여 준다 (판정 문구 없음). 먹은 양은 그날 식사 기록 합계.
//   props:
//     targets: targetsForProfile 결과 (없으면 목표 칸은 "—")
//     eaten: 그날 식사 합계 { kcal, proteinG, carbsG, fatG } | null
//     weightKg, waterL, waterGoalMl: 작은 카드 숫자 (없으면 "—")
//     injection: 다음 주사 예정일 'YYYY-MM-DD' | null (GLP-1 모드일 때만 넘김) → 없으면 단백질 카드
//     loading: 목표 계산 중

const RING = 120;
const STROKE = 13;
const R = (RING - STROKE) / 2;
const C = 2 * Math.PI * R;

const num = (n, d = 0) => (n === null || n === undefined || !Number.isFinite(n) ? '—' : formatNumber(n, d));
const shortDate = (key) => `${Number(key.slice(5, 7))}/${Number(key.slice(8, 10))}`;

export default function TodaySummary({ targets, eaten, weightKg, waterL, waterGoalMl, injection, loading }) {
  const targetKcal = targets?.targetKcal ?? null;
  const proteinGoal = targets?.protein?.targetG ?? null;
  const goal = targetKcal !== null && proteinGoal !== null ? dailyMacroGoal(targetKcal, proteinGoal) : null;
  const ate = eaten?.kcal ?? 0;
  const left = targetKcal !== null ? targetKcal - ate : null;
  const ratio = targetKcal ? Math.min(1, Math.max(0, ate / targetKcal)) : 0;

  const macros = [
    { label: '탄수', now: eaten?.carbsG ?? 0, goal: goal?.carbsG ?? null, color: colors.primary },
    { label: '단백질', now: eaten?.proteinG ?? 0, goal: goal?.proteinG ?? null, color: colors.text },
    { label: '지방', now: eaten?.fatG ?? 0, goal: goal?.fatG ?? null, color: '#8A919C' },
  ];

  const third = injection
    ? { icon: 'needle', label: '다음 주사', value: shortDate(injection), unit: '' }
    : {
        icon: 'egg-outline',
        label: '단백질',
        value: num(eaten?.proteinG ?? 0),
        unit: proteinGoal !== null ? ` / ${num(proteinGoal)}g` : 'g',
      };

  return (
    <View>
      <View style={styles.card}>
        <View style={styles.top}>
          <View style={styles.ringBox} accessibilityLabel={`남은 칼로리 ${left === null ? '모름' : num(left)} 킬로칼로리`}>
            <Svg width={RING} height={RING}>
              <Circle cx={RING / 2} cy={RING / 2} r={R} stroke="#EEF0F3" strokeWidth={STROKE} fill="none" />
              {ratio > 0 ? (
              <Circle
                cx={RING / 2}
                cy={RING / 2}
                r={R}
                stroke={colors.primary}
                strokeWidth={STROKE}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${C * ratio} ${C}`}
                transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
              />
              ) : null /* 0일 때 그리면 둥근 끝 때문에 점 하나가 보임 */}
            </Svg>
            <View style={styles.ringText} pointerEvents="none">
              <Text style={styles.ringLabel}>남은 칼로리</Text>
              <Text style={styles.ringValue}>{loading ? '…' : num(left)}</Text>
              <Text style={styles.ringLabel}>kcal</Text>
            </View>
          </View>
          <View style={styles.kcalCol}>
            <View>
              <Text style={styles.kcalLabel}>먹은 양</Text>
              <Text style={styles.kcalValue}>
                {num(ate)} <Text style={styles.kcalUnit}>kcal</Text>
              </Text>
            </View>
            <View>
              <Text style={styles.kcalLabel}>목표</Text>
              <Text style={styles.kcalValue}>
                {loading ? '…' : num(targetKcal)} <Text style={styles.kcalUnit}>kcal</Text>
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.macroRow}>
          {macros.map((m) => {
            const pct = m.goal ? Math.min(100, Math.round((m.now / m.goal) * 100)) : 0;
            return (
              <View key={m.label} style={styles.macro}>
                <Text style={styles.macroLabel}>{m.label}</Text>
                <View style={styles.bar}>
                  <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: m.color }]} />
                </View>
                <Text style={styles.macroValue}>
                  {num(m.now)}
                  <Text style={styles.macroGoal}> / {m.goal === null ? '—' : num(m.goal)}g</Text>
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.miniRow}>
        <Mini icon="scale-bathroom" label="체중" value={num(weightKg, 1)} unit=" kg" />
        <Mini
          icon="water-outline"
          label="물"
          value={num(waterL ?? 0, 1)}
          unit={waterGoalMl ? ` / ${num(waterGoalMl / 1000, 1)}L` : ' L'}
        />
        <Mini icon={third.icon} label={third.label} value={third.value} unit={third.unit} />
      </View>
    </View>
  );
}

function Mini({ icon, label, value, unit }) {
  return (
    <View style={styles.mini} accessible accessibilityLabel={`${label} ${value}${unit}`}>
      <MaterialCommunityIcons name={icon} size={22} color={colors.primary} />
      <Text style={styles.miniLabel}>{label}</Text>
      <Text style={styles.miniValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        <Text style={styles.miniUnit}>{unit}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 20, marginBottom: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  ringBox: { width: RING, height: RING },
  ringText: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  ringLabel: { fontSize: 12, color: colors.subText },
  ringValue: { fontSize: 24, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  kcalCol: { flex: 1, gap: 12 },
  kcalLabel: { fontSize: 13, color: colors.subText },
  kcalValue: { fontSize: 20, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  kcalUnit: { fontSize: 13, fontWeight: '500', color: colors.subText },
  macroRow: { flexDirection: 'row', gap: 12, marginTop: 18 },
  macro: { flex: 1, gap: 6 },
  macroLabel: { fontSize: 13, color: colors.subText },
  bar: { height: 8, borderRadius: 4, backgroundColor: '#EEF0F3', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  macroValue: { fontSize: 14, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  macroGoal: { fontWeight: '400', color: colors.subText },
  miniRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  mini: { flex: 1, backgroundColor: colors.card, borderRadius: 18, padding: 14, gap: 4 },
  miniLabel: { fontSize: 13, color: colors.subText },
  miniValue: { fontSize: 18, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  miniUnit: { fontSize: 12, fontWeight: '500', color: colors.subText },
});
