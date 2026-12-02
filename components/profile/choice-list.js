import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';

// 선택지 버튼 묶음.
// options: [{ value, label, description? }], value: 지금 고른 값, onChange(value)
// horizontal: true 면 가로로 나란히 (성별·약 이름처럼 짧은 것), 아니면 설명이 붙은 세로 목록
export default function ChoiceList({ options, value, onChange, horizontal = false }) {
  return (
    <View style={horizontal ? styles.row : styles.column}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[
              horizontal ? styles.chip : styles.item,
              selected && styles.selected,
            ]}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>{o.label}</Text>
            {!horizontal && o.description ? (
              <Text style={[styles.description, selected && styles.descriptionSelected]}>
                {o.description}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  column: { gap: 10 },
  chip: {
    flexGrow: 1,
    minWidth: 72,
    height: 50,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  item: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  label: { fontSize: 18, fontWeight: '700', color: colors.text },
  labelSelected: { color: '#fff' },
  description: { marginTop: 4, fontSize: 15, color: colors.subText },
  descriptionSelected: { color: '#E8F5E9' },
});
