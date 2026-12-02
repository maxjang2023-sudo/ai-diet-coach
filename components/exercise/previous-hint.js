import { Pressable, StyleSheet, Text } from 'react-native';

import { colors } from '../../constants/theme';
import { formatDayWithWeekday } from '../../lib/date';
import { describeLastTime } from '../../lib/exercise-format';

// "지난번: 60kg × 10회 × 4세트" — 누르면 그 세트를 그대로 불러온다
// previous: 같은 종목의 가장 최근 기록 (lib/storage 운동 기록 모양), onLoad()
export default function PreviousHint({ previous, onLoad }) {
  const text = describeLastTime(previous?.sets);
  if (!text) return null;
  return (
    <Pressable
      onPress={onLoad}
      style={({ pressed }) => [styles.box, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint="지난번 세트를 그대로 불러와요"
    >
      <Text style={styles.text}>
        지난번 ({formatDayWithWeekday(previous.date)}): {text}
      </Text>
      <Text style={styles.action}>불러오기</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.background,
  },
  pressed: { opacity: 0.6 },
  text: { flex: 1, fontSize: 13, color: colors.subText, marginRight: 8 },
  action: { fontSize: 13, fontWeight: '700', color: colors.primary, textDecorationLine: 'underline' },
});
