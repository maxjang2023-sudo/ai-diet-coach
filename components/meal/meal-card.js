import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { formatNumber } from '../../lib/number-input';
import FoodRow from './food-row';

// 끼니 카드 하나 (아침·점심·저녁·간식): 권장 칼로리 · 먹은 칼로리 · 음식 목록 · "+ 음식 추가" · "사진으로 추가"
// plan: planMealTargets() 결과의 끼니 한 줄 { label, baseKcal, eaten, eatenKcal, recommendedKcal }
// foods: 그 끼니 음식들, onAdd(), onPressFood(meal)
// onPhoto(): "사진으로 추가" (없으면 버튼 숨김), photoBusy: 사진 고르는 중, photoRemainingText: "오늘 남은 사진 분석 7/10"
// onRecommend(): "추천 보기" (아직 기록 없는 끼니에만 보임 → app/recommend-meal.js)
const DASH = '—';
const kcal = (n) => (n === null || n === undefined ? DASH : `${formatNumber(n, 0)} kcal`);

export default function MealCard({
  plan,
  foods,
  onAdd,
  onPressFood,
  onPhoto,
  photoBusy,
  photoRemainingText,
  onRecommend,
}) {
  // "추천 보기"는 아직 아무것도 기록하지 않은 끼니에만
  const showRecommend = Boolean(onRecommend) && !plan.eaten && foods.length === 0;
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{plan.label}</Text>
        <View style={styles.numbers}>
          {plan.eaten ? (
            <>
              <Text style={styles.main}>먹은 {kcal(plan.eatenKcal)}</Text>
              <Text style={styles.sub}>처음 배분 {kcal(plan.baseKcal)}</Text>
            </>
          ) : (
            <>
              <Text style={styles.main}>권장 {kcal(plan.recommendedKcal)}</Text>
              <Text style={styles.sub}>처음 배분 {kcal(plan.baseKcal)}</Text>
            </>
          )}
        </View>
      </View>

      {foods.map((m) => (
        <FoodRow key={String(m.id)} meal={m} onPress={onPressFood} />
      ))}

      {showRecommend ? (
        <View style={styles.buttons}>
          <Pressable
            onPress={onAdd}
            style={({ pressed }) => [styles.add, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${plan.label}에 음식 추가`}
          >
            <Text style={styles.addText}>+ 음식 추가</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={styles.buttons}>
        {!showRecommend ? (
          <Pressable
            onPress={onAdd}
            style={({ pressed }) => [styles.add, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${plan.label}에 음식 추가`}
          >
            <Text style={styles.addText}>+ 음식 추가</Text>
          </Pressable>
        ) : null}
        {onPhoto ? (
          <Pressable
            onPress={onPhoto}
            disabled={photoBusy}
            style={({ pressed }) => [styles.add, styles.photo, (pressed || photoBusy) && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${plan.label}에 사진으로 추가`}
          >
            <Text style={styles.photoText}>📷 사진으로 추가</Text>
          </Pressable>
        ) : null}
        {showRecommend ? (
          <Pressable
            onPress={onRecommend}
            style={({ pressed }) => [styles.add, styles.photo, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${plan.label} 식단 추천 보기`}
          >
            <Text style={styles.photoText}>🍱 추천 보기</Text>
          </Pressable>
        ) : null}
      </View>
      {onPhoto && photoRemainingText ? <Text style={styles.photoRemaining}>{photoRemainingText}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  title: { fontSize: 19, fontWeight: '700', color: colors.text },
  numbers: { alignItems: 'flex-end' },
  main: { fontSize: 17, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  sub: { marginTop: 2, fontSize: 12, color: colors.subText },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 8 },
  add: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: { backgroundColor: '#fff', borderWidth: 1.5, borderColor: colors.primary },
  pressed: { opacity: 0.7 },
  addText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  photoText: { fontSize: 16, fontWeight: '700', color: colors.primary },
  photoRemaining: { marginTop: 6, fontSize: 12, color: colors.subText, textAlign: 'right' },
});
