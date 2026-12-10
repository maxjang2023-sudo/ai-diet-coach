import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import MonthCalendar from './month-calendar';
import { colors } from '../constants/theme';
import { addDays, formatKoreanDate, todayKey } from '../lib/date';

// ◀ 날짜 ▶ 이동 막대. 오늘보다 뒤로는 못 간다.
// 지난 날짜면 막대 색이 달라지고, 날짜 옆에 "오늘로" 버튼이 나온다.
// 날짜를 누르면 달력이 열리고, 날짜를 고르면 닫히면서 그 날짜로 (22일차, 오늘 이후는 못 고름)
// dateKey: 'YYYY-MM-DD', onChange(새 날짜)
export default function DateNav({ dateKey, onChange }) {
  const today = todayKey();
  const isToday = dateKey >= today;
  const [calendarOpen, setCalendarOpen] = useState(false);

  function pick(key) {
    setCalendarOpen(false);
    onChange(key);
  }

  return (
    <View style={[styles.row, !isToday && styles.rowPast]}>
      <Pressable
        onPress={() => onChange(addDays(dateKey, -1))}
        style={styles.arrow}
        accessibilityLabel="전날"
        hitSlop={8}
      >
        <Text style={styles.arrowText}>◀</Text>
      </Pressable>
      {isToday ? (
        <Pressable
          onPress={() => setCalendarOpen(true)}
          style={({ pressed }) => [styles.center, pressed && styles.pressedText]}
          accessibilityRole="button"
          accessibilityLabel={`${formatKoreanDate(dateKey)}, 오늘. 눌러서 달력 열기`}
        >
          <Text style={styles.date}>{formatKoreanDate(dateKey)}</Text>
          <Text style={styles.todayBadge}>오늘</Text>
        </Pressable>
      ) : (
        <View style={styles.centerPast}>
          <Pressable
            onPress={() => setCalendarOpen(true)}
            style={({ pressed }) => [styles.dateButton, pressed && styles.pressedText]}
            accessibilityRole="button"
            accessibilityLabel={`${formatKoreanDate(dateKey)}. 눌러서 달력 열기`}
          >
            <Text
              style={[styles.date, styles.datePast]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {formatKoreanDate(dateKey)}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onChange(today)}
            style={({ pressed }) => [styles.todayButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="오늘로 돌아가기"
            hitSlop={8}
          >
            <Text style={styles.todayButtonText}>오늘로</Text>
          </Pressable>
        </View>
      )}
      <Pressable
        onPress={() => onChange(addDays(dateKey, 1))}
        style={[styles.arrow, isToday && styles.arrowDisabled]}
        disabled={isToday}
        accessibilityLabel="다음날"
        hitSlop={8}
      >
        <Text style={styles.arrowText}>▶</Text>
      </Pressable>

      {/* 날짜 고르기 달력 (💉 표시 없음) */}
      <Modal visible={calendarOpen} transparent animationType="fade" onRequestClose={() => setCalendarOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setCalendarOpen(false)} accessibilityLabel="달력 닫기">
          <Pressable style={styles.sheet} onPress={() => {}} accessible={false}>
            <MonthCalendar selected={dateKey} onSelect={pick} maxDate={today} />
            <Pressable
              onPress={() => setCalendarOpen(false)}
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.closeText}>닫기</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.card,
    padding: 12,
    marginBottom: 12,
  },
  // 지난 날짜: 주황빛 배경 + 테두리
  rowPast: { backgroundColor: colors.warningBg, borderColor: colors.warningBorder },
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
  centerPast: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 6,
  },
  date: { fontSize: 19, fontWeight: '700', color: colors.text },
  datePast: { flexShrink: 1, color: colors.warningText },
  todayBadge: { marginTop: 4, fontSize: 14, fontWeight: '600', color: colors.primary },
  todayButton: {
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  pressedText: { opacity: 0.6 },
  dateButton: { flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: colors.card, borderRadius: 16, padding: 16 },
  closeButton: {
    marginTop: 12,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 17, fontWeight: '700', color: colors.primary },
  todayButtonText: { fontSize: 15, fontWeight: '700', color: '#fff' },
});
