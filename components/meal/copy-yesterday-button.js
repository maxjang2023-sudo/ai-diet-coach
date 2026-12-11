import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '../../constants/theme';
import { formatNumber } from '../../lib/number-input';

// "어제 이 끼니 그대로 추가" 버튼.
// mealType: 끼니 이름, foods: 어제 그 끼니 음식들 (undefined = 불러오는 중), busy: 복사 중, onPress()
export default function CopyYesterdayButton({ mealType, foods, busy, onPress }) {
  const loading = foods === undefined;
  const count = foods?.length ?? 0;
  const kcal = (foods ?? []).reduce((s, f) => s + (f.kcal ?? 0), 0);
  const disabled = loading || busy || count === 0;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, disabled && styles.disabled]}
      accessibilityRole="button"
    >
      {loading || busy ? (
        <ActivityIndicator color={colors.primary} />
      ) : count ? (
        <Text style={styles.text}>
          어제 {mealType} 그대로 추가 ({count}개 · {formatNumber(kcal, 0)} kcal)
        </Text>
      ) : (
        <Text style={styles.textOff}>어제 {mealType} 기록 없음</Text>
      )}
    </Pressable>
  );
}

// 디자인 (33일차): 테두리 없는 연한 회색 칸 · 둥근 알약 버튼
const styles = StyleSheet.create({
  button: {
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  pressed: { opacity: 0.7 },
  disabled: { backgroundColor: colors.background },
  text: { fontSize: 14, fontWeight: '700', color: colors.primary },
  textOff: { fontSize: 14, color: colors.subText },
});
