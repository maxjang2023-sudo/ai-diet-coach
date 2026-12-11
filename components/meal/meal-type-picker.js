import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { MEAL_TYPES } from '../../lib/meal-plan';

// 끼니 선택 버튼 4개 (아침 / 점심 / 저녁 / 간식)
export default function MealTypePicker({ value, onChange }) {
  return (
    <View style={styles.row}>
      {MEAL_TYPES.map((t) => {
        const selected = t === value;
        return (
          <Pressable
            key={t}
            onPress={() => onChange(t)}
            style={[styles.button, selected && styles.selected]}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
          >
            <Text style={[styles.text, selected && styles.textSelected]}>{t}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// 디자인 (33일차): 테두리 없는 연한 회색 칸 · 둥근 알약 버튼
const styles = StyleSheet.create({
  row: { flexDirection: 'row', backgroundColor: colors.background, borderRadius: 14, padding: 3 },
  button: { flex: 1, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: colors.primary },
  text: { fontSize: 15, fontWeight: '700', color: colors.subText },
  textSelected: { color: '#fff' },
});
