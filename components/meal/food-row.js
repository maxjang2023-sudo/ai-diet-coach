import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { displayFoodName } from '../../lib/food-nutrition';
import { formatNumber } from '../../lib/number-input';

// 끼니 카드 안의 음식 한 줄: 이름 · 양 · kcal · 단백질. 누르면 onPress(meal) → 수정
export default function FoodRow({ meal, onPress }) {
  const nums = [];
  if (meal.kcal !== null) nums.push(`${formatNumber(meal.kcal, 0)} kcal`);
  if (meal.proteinG !== null) nums.push(`단백질 ${formatNumber(meal.proteinG, 1)}g`);

  return (
    <Pressable
      onPress={() => onPress(meal)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint="눌러서 수정하거나 삭제할 수 있어요"
    >
      <View style={styles.left}>
        <Text style={styles.name} numberOfLines={1}>
          {displayFoodName(meal.foodName)}
          {meal.amountText ? <Text style={styles.amount}> · {meal.amountText}</Text> : null}
        </Text>
        {meal.memo ? (
          <Text style={styles.memo} numberOfLines={1}>
            {meal.memo}
          </Text>
        ) : null}
      </View>
      <Text style={styles.nums}>{nums.length ? nums.join(' · ') : '—'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pressed: { backgroundColor: colors.primaryLight },
  left: { flex: 1, marginRight: 8 },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  amount: { fontWeight: '400', color: colors.subText },
  memo: { marginTop: 2, fontSize: 12, color: colors.subText },
  nums: { fontSize: 14, color: colors.text, fontVariant: ['tabular-nums'] },
});
