import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { displayFoodName } from '../../lib/food-nutrition';
import { formatNumber } from '../../lib/number-input';

// "최근 먹은 음식" 칩. 누르면 onPick(음식) — 이름·양·영양값이 모두 채워진다.
// foods: loadRecentFoods() 결과 [{ foodName, amountText, kcal, proteinG, carbsG, fatG }]
export default function RecentFoodChips({ foods, onPick }) {
  if (!foods?.length) return null;
  return (
    <View>
      <Text style={styles.title}>최근 먹은 음식</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {foods.map((f) => (
          <Pressable
            key={`${f.foodName}|${f.amountText}`}
            onPress={() => onPick(f)}
            style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.name} numberOfLines={1}>
              {displayFoodName(f.foodName)}
              {f.amountText ? ` · ${f.amountText}` : ''}
            </Text>
            {f.kcal !== null ? <Text style={styles.kcal}>{formatNumber(f.kcal, 0)} kcal</Text> : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 15, fontWeight: '600', color: colors.text, marginBottom: 8 },
  row: { gap: 8, paddingRight: 8 },
  chip: {
    maxWidth: 200,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
  },
  pressed: { opacity: 0.6 },
  name: { fontSize: 15, fontWeight: '600', color: colors.primary },
  kcal: { marginTop: 2, fontSize: 12, color: colors.subText },
});
