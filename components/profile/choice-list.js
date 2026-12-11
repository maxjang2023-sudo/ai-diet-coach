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

// 디자인 (33일차): 테두리 없는 연한 회색 칸, 고르면 포인트 색. 가로는 둥근 알약, 세로는 작은 카드
const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  column: { gap: 6 },
  chip: {
    flexGrow: 1,
    minWidth: 64,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 21,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  item: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.background,
  },
  selected: { backgroundColor: colors.primary },
  label: { fontSize: 15, fontWeight: '700', color: colors.text },
  labelSelected: { color: '#fff' },
  description: { marginTop: 2, fontSize: 13, color: colors.subText },
  descriptionSelected: { color: 'rgba(255,255,255,0.85)' },
});
