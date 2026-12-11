import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { colors } from '../../constants/theme';
import { addDays, todayKey } from '../../lib/date';
import { useProfile } from '../../lib/profile';
import { loadExerciseLogs } from '../../lib/storage';
import {
  estimateMinutes,
  fitRoutine,
  isCardioCoreDay,
  nextRoutine,
  programFor,
  programLabel,
  routineForPart,
  settingsOf,
  todaySession,
} from '../../lib/workout-recommend';

// 운동 탭 맨 위 "오늘의 추천 루틴" 카드.
//   - 오늘 루틴 기록이 있으면: "오늘 루틴: 전신 A · 완료 3/16세트" + "이어서 하기"(운동 목록으로) + 다음 루틴은 내일부터
//   - 없으면: 다음 루틴 이름 · 운동 개수(준비운동·유산소 빼고) · 예상 시간. 오늘 다른 운동 기록이 있으면 접혀 있다
//   - 33일차: 분할에 맞는 부위 칩 (상체/하체, 밀기/당기기/하체 …) → 오늘 할 부위를 바꿀 수 있다. 추천 부위는 점 표시
//     고른 부위는 오늘만 (내일은 다시 추천대로). 부위를 하고 나면 다음 추천은 그 다음 부위
// props: todayHasLogs (오늘 운동 기록이 있는지), onOpen(루틴 이름) → 루틴 화면, onContinue() → 운동 목록으로 스크롤
//        reloadKey: 바뀌면 다시 불러오기 (운동 탭에서 운동을 지웠을 때)

export const ROUTINE_HISTORY_DAYS = 180; // 다음 루틴·지난번 기록을 찾을 기간

export default function RoutineCard({ todayHasLogs, onOpen, onContinue, reloadKey }) {
  const { profile } = useProfile();
  const [logs, setLogs] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(!todayHasLogs);
  // 33일차: 오늘 할 부위를 직접 고른 경우 (부위 이름 + 고른 날짜. 날짜가 바뀌면 다시 추천대로)
  const [picked, setPicked] = useState(null);

  useEffect(() => {
    setOpen(!todayHasLogs);
  }, [todayHasLogs]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const today = todayKey();
      setFailed(false);
      loadExerciseLogs({ from: addDays(today, -ROUTINE_HISTORY_DAYS), to: today })
        .then((list) => active && setLogs(list))
        .catch(() => active && setFailed(true));
      return () => {
        active = false;
      };
    }, [reloadKey])
  );

  if (failed) return null; // 운동 목록 쪽에서 이미 불러오기 오류를 보여 준다
  if (!logs || !profile) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>오늘의 추천 루틴</Text>
        <Text style={styles.sub}>불러오는 중…</Text>
      </View>
    );
  }

  const today = todayKey();
  // 오늘 루틴 묶음 (운동 사전 + 루틴 틀, 매번 바뀌는 칸은 어제까지 완료한 횟수로) — 루틴 화면과 같은 계산
  const settings = settingsOf(profile);
  const program = programFor(settings, { logs, date: today });
  const next = nextRoutine(program, logs, { today }); // 오늘 기록은 빼고 → 오늘 한 루틴의 다음은 내일부터
  const recommendedPart = program.parts[next.partIndex];
  const pickedPart = picked?.date === today ? program.parts.find((p) => p.label === picked.label) : null;
  const part = pickedPart ?? recommendedPart;
  // 33일차: 하루 운동 시간에 맞춘 종목 수 (루틴 화면과 같은 계산)
  const routine = fitRoutine((pickedPart && routineForPart(program, pickedPart, logs, { today })) || next.routine, settings.minutes);
  const strength = estimateMinutes(routine, { withCardio: false });
  const total = estimateMinutes(routine, { withCardio: true });
  const session = todaySession(logs, today);

  if (session) {
    // 내일 추천: 오늘 기록까지 넣어서 계산 (오늘 완료 세트가 0이면 같은 루틴)
    const tomorrow = nextRoutine(program, logs, { today: addDays(today, 1) }).routine;
    return (
      <View style={styles.card}>
        <View style={styles.mainRow}>
          <View style={styles.flex}>
            <Text style={styles.title}>오늘 루틴</Text>
            <Text style={styles.name}>{session.name}</Text>
            <Text style={styles.sub}>
              완료 {session.doneSets}/{session.totalSets}세트
              {session.doneCardio ? ' · 유산소 완료' : ''}
            </Text>
          </View>
          <Pressable
            onPress={onContinue}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>이어서</Text>
          </Pressable>
        </View>
        <View style={styles.track}>
          <View
            style={[
              styles.fill,
              { width: `${session.totalSets ? Math.min(100, Math.round((session.doneSets / session.totalSets) * 100)) : 0}%` },
            ]}
          />
        </View>
        <Text style={styles.next}>다음 루틴 {tomorrow.name} · 내일부터</Text>
      </View>
    );
  }

  if (!open) {
    return (
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.card, styles.folded, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`오늘의 추천 루틴 ${routine.name}, 펼치기`}
      >
        <Text style={styles.foldedText}>
          오늘의 추천 루틴 · {routine.name}
        </Text>
        <Text style={styles.chevron}>펼치기 ▾</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <Text style={styles.title}>오늘의 추천 루틴</Text>
        {todayHasLogs ? (
          <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityRole="button">
            <Text style={styles.chevron}>접기 ▴</Text>
          </Pressable>
        ) : null}
      </View>
      {/* 33일차: 오늘 할 부위 고르기 (추천 부위에 "추천" 표시). 분할에 맞는 부위 + 유산소·코어 */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={styles.chips}
      >
        {program.parts.map((p) => {
          const on = p.label === part?.label;
          const rec = p.label === recommendedPart?.label;
          return (
            <Pressable
              key={p.label}
              onPress={() => setPicked(rec ? null : { label: p.label, date: today })}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${p.label}${rec ? ', 추천' : ''}`}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{p.label}</Text>
              {rec ? <View style={[styles.recDot, on && styles.recDotOn]} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.mainRow}>
        <View style={styles.flex}>
          <Text style={styles.name}>{routine.name}</Text>
          <Text style={styles.sub}>
            {isCardioCoreDay(routine)
              ? `유산소 ${routine.cardio.minutes}분 · 코어 ${routine.exercises.length}개 · 약 ${total}분`
              : `${routine.exercises.length}종목 · 약 ${strength}분${routine.cardio ? ` · 유산소 포함 ${total}분` : ''}`}
          </Text>
        </View>
        <Pressable
          onPress={() => onOpen(routine.name)}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`${routine.name} 루틴 보기`}
        >
          <Text style={styles.buttonText}>루틴 보기</Text>
        </Pressable>
      </View>
      <Text style={styles.next}>
        {pickedPart ? `추천은 ${recommendedPart.label} · ` : '● 추천 · '}
        {programLabel(program, settings.minutes)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // 디자인 6단계 (32일차): 시안의 "오늘 운동" 카드처럼 왼쪽 정보 + 오른쪽 둥근 버튼
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 18, marginBottom: 12 },
  folded: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  foldedText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  title: { fontSize: 13, fontWeight: '600', color: colors.subText },
  chevron: { fontSize: 14, color: colors.primary, fontWeight: '700' },
  name: { marginTop: 2, fontSize: 20, fontWeight: '800', color: colors.text },
  sub: { marginTop: 2, fontSize: 13, color: colors.subText, fontVariant: ['tabular-nums'] },
  next: { marginTop: 10, fontSize: 12, color: colors.subText },
  chipScroll: { marginTop: 10, marginBottom: 12, marginHorizontal: -18 },
  chips: { gap: 6, paddingHorizontal: 18 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: colors.background,
  },
  chipOn: { backgroundColor: colors.primary },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.subText },
  chipTextOn: { color: '#fff' },
  recDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  recDotOn: { backgroundColor: '#fff' },
  track: { marginTop: 12, height: 8, borderRadius: 4, backgroundColor: colors.primaryLight, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  button: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 15, fontWeight: '700', color: '#fff' },
  pressed: { opacity: 0.85 },
});
