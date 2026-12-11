import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { colors } from '../../constants/theme';
import { formatNumber } from '../../lib/number-input';
import FoodRow from './food-row';

// 끼니 카드 하나 (아침·점심·저녁·간식) — 디자인 4단계 (30일차): 둥근 카드, 오른쪽 위 칼로리 한 줄, 아래 작은 버튼 한 줄.
// plan: planMealTargets() 결과의 끼니 한 줄 { label, baseKcal, eaten, eatenKcal, recommendedKcal }
// foods: 그 끼니 음식들, onAdd(), onPressFood(meal)
// onPhoto(): "사진" (없으면 버튼 숨김), photoBusy: 사진 고르는 중
// onRecommend(): "추천" (아직 기록 없는 끼니에만 보임 → app/recommend-meal.js)
// (사진 분석 남은 횟수는 끼니마다 쓰지 않고 위 합계 카드에 한 번만)
const ICONS = { 아침: 'weather-sunset-up', 점심: 'white-balance-sunny', 저녁: 'weather-night', 간식: 'cookie-outline' };
const kcal = (n) => (n === null || n === undefined ? '—' : formatNumber(n, 0));

export default function MealCard({ plan, foods, onAdd, onPressFood, onPhoto, photoBusy, onRecommend }) {
  const showRecommend = Boolean(onRecommend) && !plan.eaten && foods.length === 0;
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <MaterialCommunityIcons name={ICONS[plan.label] ?? 'silverware-fork-knife'} size={20} color={colors.primary} />
        </View>
        <Text style={styles.title}>{plan.label}</Text>
        <Text style={styles.kcal}>
          {plan.eaten ? kcal(plan.eatenKcal) : kcal(plan.recommendedKcal)}
          <Text style={styles.kcalSub}> kcal {plan.eaten ? '먹음' : '권장'}</Text>
        </Text>
      </View>

      {foods.map((m) => (
        <FoodRow key={String(m.id)} meal={m} onPress={onPressFood} />
      ))}

      <View style={styles.buttons}>
        <Chip icon="plus" label="음식 추가" onPress={onAdd} a11y={`${plan.label}에 음식 추가`} primary />
        {onPhoto ? (
          <Chip icon="camera-outline" label="사진" onPress={onPhoto} disabled={photoBusy} a11y={`${plan.label}에 사진으로 추가`} />
        ) : null}
        {showRecommend ? (
          <Chip icon="lightbulb-on-outline" label="추천" onPress={onRecommend} a11y={`${plan.label} 식단 추천 보기`} />
        ) : null}
      </View>
    </View>
  );
}

function Chip({ icon, label, onPress, disabled, a11y, primary }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.chip, primary && styles.chipPrimary, (pressed || disabled) && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <MaterialCommunityIcons name={icon} size={18} color={primary ? '#fff' : colors.primary} />
      <Text style={[styles.chipText, primary && styles.chipTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  iconWrap: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 17, fontWeight: '800', color: colors.text },
  kcal: { fontSize: 17, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  kcalSub: { fontSize: 12, fontWeight: '500', color: colors.subText },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 10 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    backgroundColor: colors.primaryLight,
  },
  chipPrimary: { backgroundColor: colors.primary },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  chipTextPrimary: { color: '#fff' },
  pressed: { opacity: 0.7 },
});
