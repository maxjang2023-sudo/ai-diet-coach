import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';

// 식사 탭 맨 위 "방금 기록한 끼니" 카드. 숫자와 사실만 보여 준다.
// feedback: buildMealFeedback() 결과, onClose: X 버튼
export default function MealFeedbackCard({ feedback, onClose }) {
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.header}>
        <Text style={styles.title}>방금 기록한 끼니</Text>
        <Pressable
          onPress={onClose}
          hitSlop={12}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="방금 기록한 끼니 카드 닫기"
        >
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
      </View>

      <Text style={styles.meal}>{feedback.mealLine}</Text>

      <Text style={styles.label}>오늘 합계</Text>
      {feedback.todayLines.map((line) => (
        <Text key={line} style={styles.line}>
          {line}
        </Text>
      ))}

      {feedback.remainingLine ? <Text style={[styles.line, styles.gap]}>{feedback.remainingLine}</Text> : null}
      {feedback.nextMealsLine ? <Text style={[styles.line, styles.gap]}>{feedback.nextMealsLine}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.primaryLight,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.primary,
    padding: 16,
    marginBottom: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { fontSize: 17, fontWeight: '700', color: colors.primary },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 18, color: colors.subText },
  pressed: { opacity: 0.5 },
  meal: { fontSize: 17, lineHeight: 25, fontWeight: '700', color: colors.text, marginBottom: 10 },
  label: { fontSize: 14, color: colors.subText, marginBottom: 2 },
  line: { fontSize: 16, lineHeight: 24, color: colors.text, fontVariant: ['tabular-nums'] },
  gap: { marginTop: 6 },
});
