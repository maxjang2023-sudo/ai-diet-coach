import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/theme';

// 점수를 버튼으로 고르는 조각. (식욕 1~10, 컨디션 1~10, 부작용 0~3 에 같이 쓴다)
// - values: 고를 수 있는 숫자들, 예: [0, 1, 2, 3]
// - selected: 지금 골라진 숫자 (없으면 null)
// - onSelect: 버튼을 눌렀을 때 실행. 이미 골라진 버튼을 다시 누르면 선택이 풀린다(null).
// - columns: 한 줄에 버튼 몇 개 (10개짜리는 5개씩 2줄)
// - small: 작게 (오늘 기록 식욕 1~10 한 줄, 29일차)
export default function ScoreButtons({ values, selected, onSelect, columns, highlightValue, small = false }) {
  const perRow = columns ?? values.length;

  return (
    <View style={styles.wrap}>
      {values.map((value) => {
        const isSelected = selected === value;
        const isWarning = isSelected && highlightValue === value;
        return (
          <View key={value} style={{ width: `${100 / perRow}%`, padding: small ? 2 : 3 }}>
            <Pressable
              onPress={() => onSelect(isSelected ? null : value)}
              style={[
                styles.button,
                small && styles.buttonSmall,
                isSelected && styles.buttonSelected,
                isWarning && styles.buttonWarning,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${value}점`}
            >
              <Text style={[styles.text, small && styles.textSmall, isSelected && styles.textSelected]}>{value}</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 },
  // 29일차: 테두리 대신 연한 회색 바탕 (시안처럼)
  button: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.background,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSmall: { height: 40, borderRadius: 20 },
  buttonSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  buttonWarning: { backgroundColor: colors.warningBorder, borderColor: colors.warningBorder },
  text: { fontSize: 18, fontWeight: '600', color: colors.text },
  textSmall: { fontSize: 15 },
  textSelected: { color: '#fff' },
});
