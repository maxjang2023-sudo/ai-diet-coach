import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import { formatKoreanDate, toDateKey } from '../lib/date';

// 한 달 달력 (22일차). 일요일부터 시작, ◀ ▶ 로 이전 달·다음 달.
// 날짜는 휴대폰 현지 날짜 글자 'YYYY-MM-DD' 로만 다룬다 (UTC 로 바꾸지 않아 하루 밀리지 않음).
//   selected: 선택된 날짜 (초록 배경) | null
//   onSelect(날짜): 날짜를 눌렀을 때
//   maxDate: 이 날짜보다 뒤는 누를 수 없음 (흐리게) | 없으면 제한 없음
//   marksOf(날짜) → { injection, upcoming } : 💉 표시 · 초록 테두리 (없으면 표시 안 함)
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

// 'YYYY-MM-DD' → 그달 1일의 [연, 월(1~12)]
function monthOf(key) {
  const [y, m] = key.split('-').map(Number);
  return [y, m];
}

export default function MonthCalendar({ selected, onSelect, maxDate, marksOf }) {
  const today = toDateKey(new Date());
  const [[year, month], setMonth] = useState(() => monthOf(selected || maxDate || today));

  // 선택된 날짜가 밖에서 바뀌면 (예: 취소로 되돌림) 그달을 보여 줌
  useEffect(() => {
    if (selected) setMonth(monthOf(selected));
  }, [selected]);

  function move(delta) {
    const d = new Date(year, month - 1 + delta, 1); // 현지 시간
    setMonth([d.getFullYear(), d.getMonth() + 1]);
  }

  const firstWeekday = new Date(year, month - 1, 1).getDay(); // 0 = 일
  const dayCount = new Date(year, month, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= dayCount; d++) cells.push(toDateKey(new Date(year, month - 1, d)));
  while (cells.length % 7) cells.push(null);

  return (
    <View>
      <View style={styles.header}>
        <Pressable onPress={() => move(-1)} style={styles.arrow} accessibilityLabel="이전 달" hitSlop={8}>
          <Text style={styles.arrowText}>◀</Text>
        </Pressable>
        <Text style={styles.title}>
          {year}년 {month}월
        </Text>
        <Pressable onPress={() => move(1)} style={styles.arrow} accessibilityLabel="다음 달" hitSlop={8}>
          <Text style={styles.arrowText}>▶</Text>
        </Pressable>
      </View>

      <View style={styles.grid}>
        {WEEKDAYS.map((w, i) => (
          <View key={w} style={styles.cell}>
            <Text style={[styles.weekday, i === 0 && styles.sunday]}>{w}</Text>
          </View>
        ))}
        {cells.map((key, i) => {
          if (!key) return <View key={`e${i}`} style={styles.cell} />;
          const disabled = Boolean(maxDate) && key > maxDate;
          const isSelected = key === selected;
          const marks = marksOf ? marksOf(key) : {};
          const label = [
            formatKoreanDate(key),
            isSelected ? '선택됨' : '',
            marks.injection ? '맞은 날' : '',
            marks.upcoming ? '예정일' : '',
          ]
            .filter(Boolean)
            .join(', ');
          return (
            <View key={key} style={styles.cell}>
              <Pressable
                onPress={() => onSelect(key)}
                disabled={disabled}
                style={({ pressed }) => [
                  styles.day,
                  marks.upcoming && styles.upcoming,
                  isSelected && styles.selected,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ disabled, selected: isSelected }}
              >
                <Text
                  style={[
                    styles.dayText,
                    key === today && styles.todayText,
                    disabled && styles.disabledText,
                    isSelected && styles.selectedText,
                  ]}
                >
                  {Number(key.slice(8))}
                </Text>
                {marks.injection ? <Text style={styles.mark}>💉</Text> : null}
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  arrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: { fontSize: 16, color: colors.primary },
  title: { fontSize: 18, fontWeight: '700', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 50, padding: 2 },
  weekday: { textAlign: 'center', fontSize: 14, fontWeight: '600', color: colors.subText, lineHeight: 46 },
  sunday: { color: '#C62828' },
  day: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  upcoming: { borderColor: colors.primary },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  pressed: { opacity: 0.6 },
  dayText: { fontSize: 16, color: colors.text },
  todayText: { fontWeight: '800', textDecorationLine: 'underline' },
  disabledText: { color: colors.border },
  selectedText: { color: '#fff', fontWeight: '700' },
  mark: { fontSize: 11, lineHeight: 13 },
});
