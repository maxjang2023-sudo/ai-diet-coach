import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import MonthCalendar from './month-calendar';
import { colors } from '../constants/theme';
import { addDays, formatKoreanDate, startOfWeek, todayKey } from '../lib/date';

// 날짜 고르기 (오늘 기록 · 식사 · 운동 탭 맨 위). 디자인 5단계 (31일차): 시안처럼 카드 없이
//   윗줄: "12월 11일 금요일" + (지난 날짜면) "오늘로" / 오른쪽 ‹ 달력 › (‹ › = 지난주·다음주)
//   아랫줄: 그 주 월~일 7칸 (고른 날 = 포인트 색, 오늘 = 아래 점, 오늘 이후 = 흐리게·못 누름)
//   달력 아이콘을 누르면 한 달 달력 (오늘 이후는 못 고름)
// dateKey: 'YYYY-MM-DD', onChange(새 날짜)

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const FULL_WEEKDAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

function parts(key) {
  const [y, m, d] = key.split('-').map(Number);
  const w = new Date(y, m - 1, d).getDay();
  return { m, d, w };
}

export default function DateNav({ dateKey, onChange }) {
  const today = todayKey();
  const isToday = dateKey === today;
  const [calendarOpen, setCalendarOpen] = useState(false);
  const { m, d, w } = parts(dateKey);
  const monday = startOfWeek(dateKey);
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const nextWeekDay = addDays(dateKey, 7) > today ? today : addDays(dateKey, 7);

  function pick(key) {
    setCalendarOpen(false);
    onChange(key);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.top}>
        <Pressable
          onPress={() => setCalendarOpen(true)}
          style={({ pressed }) => [styles.titleBox, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`${formatKoreanDate(dateKey)}${isToday ? ', 오늘' : ''}. 눌러서 달력 열기`}
        >
          <Text style={styles.title}>
            {m}월 {d}일 <Text style={styles.weekday}>{FULL_WEEKDAYS[w]}</Text>
          </Text>
        </Pressable>
        {!isToday ? (
          <Pressable
            onPress={() => onChange(today)}
            style={({ pressed }) => [styles.todayButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="오늘로 돌아가기"
            hitSlop={8}
          >
            <Text style={styles.todayButtonText}>오늘로</Text>
          </Pressable>
        ) : null}
        <View style={styles.flex} />
        <IconButton icon="chevron-left" label="지난주" onPress={() => onChange(addDays(dateKey, -7))} />
        <IconButton icon="calendar-month-outline" label="달력 열기" onPress={() => setCalendarOpen(true)} />
        <IconButton
          icon="chevron-right"
          label="다음주"
          onPress={() => onChange(nextWeekDay)}
          disabled={dateKey >= today || monday === startOfWeek(today)}
        />
      </View>

      <View style={styles.week}>
        {week.map((key) => {
          const p = parts(key);
          const selected = key === dateKey;
          const future = key > today;
          return (
            <Pressable
              key={key}
              onPress={() => onChange(key)}
              disabled={future}
              style={[styles.day, selected && styles.daySelected, future && styles.dayFuture]}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: future }}
              accessibilityLabel={`${p.m}월 ${p.d}일 ${FULL_WEEKDAYS[p.w]}${key === today ? ', 오늘' : ''}`}
            >
              <Text style={[styles.dayName, selected && styles.dayTextSelected]}>{WEEKDAYS[p.w]}</Text>
              <Text style={[styles.dayNum, selected && styles.dayTextSelected]}>{p.d}</Text>
              <View style={[styles.dot, key === today && (selected ? styles.dotOnSelected : styles.dotToday)]} />
            </Pressable>
          );
        })}
      </View>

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

function IconButton({ icon, label, onPress, disabled }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.iconButton, (pressed || disabled) && styles.iconDim]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={4}
    >
      <MaterialCommunityIcons name={icon} size={22} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, paddingHorizontal: 2 },
  flex: { flex: 1 },
  titleBox: { flexShrink: 1 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
  weekday: { fontSize: 16, fontWeight: '600', color: colors.subText },
  todayButton: { paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: colors.primary, justifyContent: 'center' },
  todayButtonText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  iconButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  iconDim: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
  week: { flexDirection: 'row', gap: 6 },
  day: {
    flex: 1,
    height: 64,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  daySelected: { backgroundColor: colors.primary },
  dayFuture: { opacity: 0.4 },
  dayName: { fontSize: 12, color: colors.subText },
  dayNum: { fontSize: 17, fontWeight: '800', color: colors.text },
  dayTextSelected: { color: '#fff' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
  dotToday: { backgroundColor: colors.primary },
  dotOnSelected: { backgroundColor: '#fff' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: colors.card, borderRadius: 20, padding: 16 },
  closeButton: {
    marginTop: 12,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 17, fontWeight: '700', color: colors.primary },
});
