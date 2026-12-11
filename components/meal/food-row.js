import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { displayFoodName } from '../../lib/food-nutrition';
import { formatNumber } from '../../lib/number-input';

// 끼니 카드 안의 음식 한 줄: 이름 · 양 / 오른쪽 kcal (아래 단백질). 누르면 onPress(meal) → 수정
export default function FoodRow({ meal, onPress }) {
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
        </Text>
        {meal.amountText || meal.memo ? (
          <Text style={styles.sub} numberOfLines={1}>
            {[meal.amountText, meal.memo].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </View>
      <View style={styles.right}>
        <Text style={styles.kcal}>{meal.kcal !== null ? `${formatNumber(meal.kcal, 0)} kcal` : '—'}</Text>
        {meal.proteinG !== null ? <Text style={styles.sub}>단백질 {formatNumber(meal.proteinG, 1)}g</Text> : null}
      </View>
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
  name: { fontSize: 15, fontWeight: '700', color: colors.text },
  sub: { marginTop: 2, fontSize: 12, color: colors.subText },
  right: { alignItems: 'flex-end' },
  kcal: { fontSize: 14, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
});
