import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import DateNav from '../../components/date-nav';
import ExerciseDaySummary from '../../components/exercise/exercise-day-summary';
import ExerciseRow from '../../components/exercise/exercise-row';
import { colors } from '../../constants/theme';
import { addDays, formatMonthDay, startOfWeek, todayKey } from '../../lib/date';
import { summarizeExerciseDay, summarizeExerciseWeek } from '../../lib/exercise-stats';
import { loadExerciseLogs } from '../../lib/storage';

// "운동" 탭: 날짜 이동 → 그날 요약 → 그날 운동 목록 → + 운동 추가
// 탭에 들어올 때마다(추가/수정 창을 닫고 돌아올 때 포함) 새로 불러온다.

export default function ExerciseScreen() {
  const [dateKey, setDateKey] = useState(todayKey());
  const [weekData, setWeekData] = useState(null); // { from, entries }: 고른 날짜가 속한 주(월~일)의 운동들
  const [loadError, setLoadError] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true; // 빠르게 날짜를 넘길 때 늦게 온 예전 결과 무시
      const from = startOfWeek(dateKey);
      setLoadError(false);
      loadExerciseLogs({ from, to: addDays(from, 6) })
        .then((entries) => {
          if (active) setWeekData({ from, entries });
        })
        .catch(() => {
          if (active) setLoadError(true);
        });
      return () => {
        active = false;
      };
    }, [dateKey])
  );

  const weekStart = startOfWeek(dateKey);
  // 다른 주로 넘어가서 아직 불러오는 중이면 예전 주 데이터는 쓰지 않는다
  const ready = weekData !== null && weekData.from === weekStart;
  const dayEntries = ready ? weekData.entries.filter((e) => e.date === dateKey) : [];
  const day = ready ? summarizeExerciseDay(dayEntries) : null;
  const week = ready ? summarizeExerciseWeek(weekData.entries, dateKey) : null;
  const weekLabel =
    weekStart === startOfWeek(todayKey())
      ? '이번 주(월~일) 근력운동'
      : `그 주(${formatMonthDay(weekStart)}~${formatMonthDay(addDays(weekStart, 6))}) 근력운동`;

  function openNew() {
    router.push({ pathname: '/exercise-form', params: { date: dateKey } });
  }

  function openEdit(entry) {
    router.push({ pathname: '/exercise-form', params: { id: String(entry.id) } });
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <DateNav dateKey={dateKey} onChange={setDateKey} />

      {loadError ? (
        <Text style={styles.error}>운동 기록을 불러오지 못했어요. 다른 탭에 갔다가 다시 와 보세요.</Text>
      ) : (
        <ExerciseDaySummary day={day} week={week} weekLabel={weekLabel} />
      )}

      <Text style={styles.sectionTitle}>운동 목록{ready ? ` (${dayEntries.length})` : ''}</Text>
      <View style={styles.list}>
        {ready && dayEntries.length === 0 ? (
          <Text style={styles.empty}>이 날은 운동 기록이 없어요.</Text>
        ) : null}
        {dayEntries.map((entry) => (
          <ExerciseRow key={String(entry.id)} entry={entry} onPress={openEdit} />
        ))}
      </View>

      <Pressable
        onPress={openNew}
        style={({ pressed }) => [styles.addButton, pressed && styles.addPressed]}
        accessibilityRole="button"
      >
        <Text style={styles.addText}>+ 운동 추가</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 40 },
  error: { marginBottom: 12, fontSize: 15, fontWeight: '600', color: '#C62828', textAlign: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 4, marginBottom: 8 },
  list: { borderRadius: 14, overflow: 'hidden', marginBottom: 16 },
  empty: { backgroundColor: colors.card, padding: 20, textAlign: 'center', fontSize: 16, color: colors.subText },
  addButton: {
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPressed: { opacity: 0.85 },
  addText: { fontSize: 19, fontWeight: '700', color: '#fff' },
});
