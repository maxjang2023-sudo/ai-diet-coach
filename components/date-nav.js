import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import { addDays, formatKoreanDate, todayKey } from '../lib/date';

// ◀ 날짜 ▶ 이동 막대. 오늘보다 뒤로는 못 간다.
// dateKey: 'YYYY-MM-DD', onChange(새 날짜)
export default function DateNav({ dateKey, onChange }) {
  const today = todayKey();
  const isToday = dateKey >= today;

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => onChange(addDays(dateKey, -1))}
        style={styles.arrow}
        accessibilityLabel="전날"
        hitSlop={8}
      >
        <Text style={styles.arrowText}>◀</Text>
      </Pressable>
      <View style={styles.center}>
        <Text style={styles.date}>{formatKoreanDate(dateKey)}</Text>
        {isToday ? (
          <Text style={styles.todayBadge}>오늘</Text>
        ) : (
          <Pressable onPress={() => onChange(today)} hitSlop={8}>
            <Text style={styles.goToday}>오늘로 이동</Text>
          </Pressable>
        )}
      </View>
      <Pressable
        onPress={() => onChange(addDays(dateKey, 1))}
        style={[styles.arrow, isToday && styles.arrowDisabled]}
        disabled={isToday}
        accessibilityLabel="다음날"
        hitSlop={8}
      >
        <Text style={styles.arrowText}>▶</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  arrow: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowDisabled: { opacity: 0.3 },
  arrowText: { fontSize: 18, color: colors.primary },
  center: { flex: 1, alignItems: 'center' },
  date: { fontSize: 19, fontWeight: '700', color: colors.text },
  todayBadge: { marginTop: 4, fontSize: 14, fontWeight: '600', color: colors.primary },
  goToday: { marginTop: 4, fontSize: 14, color: colors.primary, textDecorationLine: 'underline' },
});
