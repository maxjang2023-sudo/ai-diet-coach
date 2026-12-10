import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { colors } from '../../constants/theme';
import { addDays, todayKey } from '../../lib/date';
import { useProfile } from '../../lib/profile';
import { loadExerciseLogs } from '../../lib/storage';
import {
  estimateMinutes,
  isCardioCoreDay,
  nextRoutine,
  programFor,
  settingsOf,
  todaySession,
} from '../../lib/workout-recommend';

// 운동 탭 맨 위 "오늘의 추천 루틴" 카드.
//   - 오늘 루틴 기록이 있으면: "오늘 루틴: 전신 A · 완료 3/16세트" + "이어서 하기"(운동 목록으로) + 다음 루틴은 내일부터
//   - 없으면: 다음 루틴 이름 · 운동 개수(준비운동·유산소 빼고) · 예상 시간. 오늘 다른 운동 기록이 있으면 접혀 있다
// props: todayHasLogs (오늘 운동 기록이 있는지), onOpen(루틴 이름) → 루틴 화면, onContinue() → 운동 목록으로 스크롤
//        reloadKey: 바뀌면 다시 불러오기 (운동 탭에서 운동을 지웠을 때)

export const ROUTINE_HISTORY_DAYS = 180; // 다음 루틴·지난번 기록을 찾을 기간

export default function RoutineCard({ todayHasLogs, onOpen, onContinue, reloadKey }) {
  const { profile } = useProfile();
  const [logs, setLogs] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(!todayHasLogs);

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
  const program = programFor(settingsOf(profile), { logs, date: today });
  const { routine } = nextRoutine(program, logs, { today }); // 오늘 기록은 빼고 → 오늘 한 루틴의 다음은 내일부터
  const strength = estimateMinutes(routine, { withCardio: false });
  const total = estimateMinutes(routine, { withCardio: true });
  const session = todaySession(logs, today);

  if (session) {
    // 내일 추천: 오늘 기록까지 넣어서 계산 (오늘 완료 세트가 0이면 같은 루틴)
    const tomorrow = nextRoutine(program, logs, { today: addDays(today, 1) }).routine;
    return (
      <View style={styles.card}>
        <Text style={styles.title}>오늘 루틴</Text>
        <Text style={styles.name}>{session.name}</Text>
        <Text style={styles.numbers}>
          완료 {session.doneSets}/{session.totalSets}세트
          {session.doneCardio ? ' · 유산소 완료' : ''}
        </Text>
        <Pressable
          onPress={onContinue}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>이어서 하기</Text>
        </Pressable>
        <Text style={styles.sub}>다음 루틴 {tomorrow.name} · 내일부터</Text>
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
      <Text style={styles.name}>{routine.name}</Text>
      <Text style={styles.sub}>
        {program.place} · {program.level} · 주 {program.days}회{program.glp1 ? ' · GLP-1 (근력 최대 4일)' : ''}
      </Text>
      <Text style={styles.numbers}>
        {isCardioCoreDay(routine)
          ? `유산소 ${routine.cardio.minutes}분 · 코어 ${routine.exercises.length}개 · 약 ${total}분`
          : `운동 ${routine.exercises.length}개 · 약 ${strength}분${routine.cardio ? ` (유산소 ${routine.cardio.minutes}분 포함 ${total}분)` : ''}`}
      </Text>
      <Pressable
        onPress={() => onOpen(routine.name)}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>루틴 보기</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 16 },
  folded: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  foldedText: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.text },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 15, fontWeight: '600', color: colors.subText },
  chevron: { fontSize: 15, color: colors.primary, fontWeight: '600' },
  name: { marginTop: 4, fontSize: 24, fontWeight: '800', color: colors.text },
  sub: { marginTop: 2, fontSize: 14, color: colors.subText },
  numbers: { marginTop: 8, fontSize: 17, color: colors.text, fontVariant: ['tabular-nums'] },
  button: {
    marginTop: 12,
    marginBottom: 2,
    height: 50,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 18, fontWeight: '700', color: '#fff' },
  pressed: { opacity: 0.85 },
});
