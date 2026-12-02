import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../constants/theme';

// 종목 이름 입력 + 예전에 입력한 종목 칩 (눌러서 고르기)
// value, onChange(이름), suggestions: ['스쿼트', ...], placeholder
export default function ExerciseNameField({ value, onChange, suggestions, placeholder }) {
  const chips = (suggestions ?? []).slice(0, 15);
  return (
    <View>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.subText}
        autoCorrect={false}
        returnKeyType="done"
      />
      {chips.length ? (
        <View style={styles.chips}>
          {chips.map((n) => {
            const selected = n === value.trim();
            return (
              <Pressable
                key={n}
                onPress={() => onChange(n)}
                style={[styles.chip, selected && styles.chipSelected]}
                accessibilityRole="button"
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    color: colors.text,
    backgroundColor: '#fff',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.primaryLight },
  chipSelected: { backgroundColor: colors.primary },
  chipText: { fontSize: 15, color: colors.primary, fontWeight: '600' },
  chipTextSelected: { color: '#fff' },
});
