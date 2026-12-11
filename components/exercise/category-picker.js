import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { CATEGORIES } from '../../lib/exercise-stats';

// 구분 버튼 4개 (근력 / 유산소 / 하이록스 / 기타)
export default function CategoryPicker({ value, onChange }) {
  return (
    <View style={styles.row}>
      {CATEGORIES.map((c) => {
        const selected = c === value;
        return (
          <Pressable
            key={c}
            onPress={() => onChange(c)}
            style={[styles.button, selected && styles.selected]}
            accessibilityRole="button"
            accessibilityState={{ selected }}
          >
            <Text style={[styles.text, selected && styles.textSelected]}>{c}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// 디자인 (33일차): 회색 바탕 위에서 하나 고르기 (끼니 고르기와 같은 모양)
const styles = StyleSheet.create({
  row: { flexDirection: 'row', backgroundColor: colors.background, borderRadius: 14, padding: 3 },
  button: { flex: 1, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: colors.primary },
  text: { fontSize: 15, fontWeight: '700', color: colors.subText },
  textSelected: { color: '#fff' },
});
