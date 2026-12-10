import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import DateNav from '../../components/date-nav';
import ExerciseDaySummary from '../../components/exercise/exercise-day-summary';
import ExerciseRow from '../../components/exercise/exercise-row';
import RoutineCard from '../../components/exercise/routine-card';
import { colors } from '../../constants/theme';
import { addDays, formatMonthDay, startOfWeek, todayKey } from '../../lib/date';
import { summarizeExerciseDay, summarizeExerciseWeek } from '../../lib/exercise-stats';
import { useSelectedDate } from '../../lib/selected-date';
import { loadExerciseLogs, setExerciseCompleted } from '../../lib/storage';

// "운동" 탭: 날짜 이동 → (오늘이면) 오늘의 추천 루틴 카드 → 그날 요약 → 그날 운동 목록 → + 운동 추가
// 탭에 들어올 때마다(추가/수정 창을 닫고 돌아올 때 포함) 새로 불러온다.

export default function ExerciseScreen() {
  const { dateKey, setDateKey } = useSelectedDate(); // 오늘 기록 · 식사 탭과 같은 날짜
  const [weekData, setWeekData] = useState(null); // { from, entries }: 고른 날짜가 속한 주(월~일)의 운동들
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0); // 완료 체크를 바꾸면 다시 불러오기
  const [toggleError, setToggleError] = useState('');
  const scrollRef = useRef(null);
  const listY = useRef(0); // 운동 목록 제목의 위치 ("이어서 하기"로 스크롤)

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
    }, [dateKey, reloadKey])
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

  // 유산소·하이록스·기타의 완료 체크 (근력은 수정 화면에서 세트마다 ✓)
  async function toggleCompleted(entry) {
    setToggleError('');
    try {
      await setExerciseCompleted(entry.id, !entry.completed);
      setReloadKey((k) => k + 1);
    } catch (e) {
      setToggleError(
        e?.code === 'NEEDS_SET_COLUMNS'
          ? '완료 표시는 아직 저장할 수 없어요. (서버 준비 중)'
          : '완료 표시를 바꾸지 못했어요. 인터넷 연결을 확인해 주세요.'
      );
    }
  }

  function scrollToList() {
    scrollRef.current?.scrollTo({ y: Math.max(0, listY.current - 8), animated: true });
  }

  function openRoutine(routineName) {
    router.push({ pathname: '/workout-routine', params: { date: dateKey, routine: routineName } });
  }

  function openNew() {
    router.push({ pathname: '/exercise-form', params: { date: dateKey } });
  }

  function openEdit(entry) {
    router.push({ pathname: '/exercise-form', params: { id: String(entry.id) } });
  }

  return (
    <ScrollView ref={scrollRef} style={styles.screen} contentContainerStyle={styles.content}>
      <DateNav dateKey={dateKey} onChange={setDateKey} />

      {/* 오늘의 추천 루틴: 오늘 날짜일 때만. 오늘 운동 기록이 있으면 접혀 있다 */}
      {dateKey === todayKey() && ready ? (
        <RoutineCard todayHasLogs={dayEntries.length > 0} onOpen={openRoutine} onContinue={scrollToList} />
      ) : null}

      {loadError ? (
        <Text style={styles.error}>운동 기록을 불러오지 못했어요. 다른 탭에 갔다가 다시 와 보세요.</Text>
      ) : (
        <ExerciseDaySummary day={day} week={week} weekLabel={weekLabel} />
      )}

      <Text style={styles.sectionTitle} onLayout={(e) => (listY.current = e.nativeEvent.layout.y)}>운동 목록{ready ? ` (${dayEntries.length})` : ''}</Text>
      <View style={styles.list}>
        {ready && dayEntries.length === 0 ? (
          <Text style={styles.empty}>이 날은 운동 기록이 없어요.</Text>
        ) : null}
        {dayEntries.map((entry) => (
          <ExerciseRow key={String(entry.id)} entry={entry} onPress={openEdit} onToggleCompleted={toggleCompleted} />
        ))}
      </View>

      {toggleError ? <Text style={styles.error}>{toggleError}</Text> : null}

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
