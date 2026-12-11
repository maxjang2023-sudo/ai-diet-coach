import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { ROUTINE_HISTORY_DAYS } from '../components/exercise/routine-card';
import MuscleMap, { musclesFor } from '../components/muscle-map';
import { colors } from '../constants/theme';
import { addDays, formatMonthDay, isDateKey, todayKey } from '../lib/date';
import { formatNumber } from '../lib/number-input';
import { useProfile } from '../lib/profile';
import { loadDailyRecord, loadExerciseLogs, routineColumnsReady, saveExerciseLog } from '../lib/storage';
import {
  buildPlan,
  entriesForPlan,
  fitRoutine,
  withExtras,
  guideLines,
  isTimed,
  KIND_LABEL,
  lightRoutine,
  nextRoutine,
  programFor,
  programLabel,
  repsText,
  settingsOf,
  restText,
  showLightOption,
  suggestionText,
  warmupText,
} from '../lib/workout-recommend';

// 오늘의 추천 루틴 화면 (운동 탭 카드 → "루틴 보기")
//   /workout-routine?date=2026-12-07&routine=전신 B
// 준비운동 → 운동별 세트×횟수(시간), 휴식, 지난번 기록, 오늘 제안 (첫 주운동은 워밍업 1세트) → 마무리 유산소. 계산은 모두 lib/workout-recommend.js (AI 안 씀). 화면에는 숫자만.
// "이 루틴으로 기록 시작" → 제안 무게·횟수로 세트를 미리 채워 저장(완료 표시 없음), 메모 "루틴: 전신 B" → 운동 탭으로 돌아감.
// 가볍게 버전: GLP-1 모드 + 오늘 메스꺼움 또는 피로 2 이상일 때만 고를 수 있게 보인다 (자동으로 바꾸지 않음).

export default function WorkoutRoutineScreen() {
  const params = useLocalSearchParams();
  const date = isDateKey(params.date) ? params.date : todayKey();
  const { profile } = useProfile();

  const [data, setData] = useState(null); // { logs, todayRecord }
  const [loadError, setLoadError] = useState(false);
  const [light, setLight] = useState(false);
  const [withCardio, setWithCardio] = useState(true);
  const [added, setAdded] = useState(0); // 33일차: "+ 종목 추가"로 더한 종목 수
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoadError(false);
      Promise.all([
        loadExerciseLogs({ from: addDays(date, -ROUTINE_HISTORY_DAYS), to: date }),
        loadDailyRecord(date).catch(() => null), // 그날 기록(메스꺼움·피로)은 없어도 루틴은 보여 준다
      ])
        .then(([logs, todayRecord]) => active && setData({ logs, todayRecord }))
        .catch(() => active && setLoadError(true));
      return () => {
        active = false;
      };
    }, [date])
  );

  // 그날 루틴 묶음: 운동 사전 + 루틴 틀로 만든다 (매번 바뀌는 칸은 이 날짜 전까지 완료한 횟수로)
  const program = useMemo(
    () => (profile && data ? programFor(settingsOf(profile), { logs: data.logs, date }) : null),
    [profile, data, date]
  );
  const lightOk = Boolean(data && showLightOption(profile?.mode, data.todayRecord));

  const minutes = settingsOf(profile).minutes;
  const { plan, moreExtras } = useMemo(() => {
    if (!data || !program) return { plan: null, moreExtras: [] };
    // 카드에서 고른 루틴 이름이 지금 묶음에 있으면 그것, 아니면 다음 순서
    const found = program.routines.find((r) => r.name === params.routine) ?? nextRoutine(program, data.logs, { today: todayKey() }).routine;
    // 33일차: 운동 시간에 맞춰 종목 수 조절 → "+ 종목 추가"로 더한 만큼 넣기
    const base = withExtras(fitRoutine(found, minutes), added);
    return {
      plan: buildPlan(light && lightOk ? lightRoutine(base) : base, data.logs),
      moreExtras: base.extras ?? [],
    };
  }, [data, program, params.routine, light, lightOk, minutes, added]);

  const todayLogs = data ? data.logs.filter((e) => e.date === date) : [];

  // 꼭 하는 유산소 (유산소·코어 데이): 고르기 체크 없이 보여 줌
  const mustCardio = Boolean(plan?.routine.cardio && plan.routine.cardio.optional === false);
  const cardioRow = mustCardio ? (
    <View style={styles.cardioRow}>
      <Text style={styles.kindTag}>유산소</Text>
      <Text style={styles.cardioText}>
        {plan.routine.cardio.name} {plan.routine.cardio.minutes}분
      </Text>
    </View>
  ) : null;

  async function saveAll() {
    const entries = entriesForPlan(plan, date, { withCardio });
    setSaving(true);
    setMessage('');
    let saved = 0;
    try {
      // 워밍업·시간 세트·완료 표시를 저장할 DB 칸이 있는지 먼저 확인 (없으면 하나도 저장하지 않음)
      if (!(await routineColumnsReady())) {
        setSaving(false);
        setMessage('루틴 기록을 저장할 준비가 아직 안 됐어요. (서버 준비 중)');
        return;
      }
      // 순서대로 저장 (운동 탭 목록 순서 = 루틴 순서)
      for (const entry of entries) {
        await saveExerciseLog(entry);
        saved += 1;
      }
      router.back();
    } catch (e) {
      setSaving(false);
      setMessage(
        saved
          ? `${entries.length}개 중 ${saved}개만 저장됐어요. 운동 탭에서 확인하고 나머지는 직접 추가해 주세요.`
          : '저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'
      );
    }
  }

  function handleStart() {
    if (!plan || saving) return;
    if (todayLogs.length) {
      Alert.alert('오늘 운동 기록이 이미 있어요', `${todayLogs.length}개 기록이 있어요. 이 루틴을 더 추가할까요?`, [
        { text: '취소', style: 'cancel' },
        { text: '추가', onPress: saveAll },
      ]);
      return;
    }
    saveAll();
  }

  const title = plan ? `오늘의 루틴 · ${plan.routine.name}` : '오늘의 루틴';

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        style={styles.screen}
        contentContainerStyle={styles.content}
      >
        {loadError ? (
          <Text style={styles.error}>운동 기록을 불러오지 못했어요. 창을 닫았다가 다시 열어 보세요.</Text>
        ) : !plan ? (
          <ActivityIndicator style={styles.loading} />
        ) : (
          <>
            <View style={styles.summary}>
              <Text style={styles.summaryName}>
                {plan.routine.name}
                {plan.light ? ' · 가볍게' : ''}
              </Text>
              <Text style={styles.summarySub}>
                {programLabel(program, minutes)}
              </Text>
              <Text style={styles.summaryNumbers}>
                {mustCardio
                  ? `유산소 ${plan.routine.cardio.minutes}분 · 코어 ${plan.items.length}개 · 약 ${plan.totalMinutes}분`
                  : `운동 ${plan.items.length}개 · 약 ${plan.strengthMinutes}분${plan.routine.cardio && withCardio ? ` · 유산소 포함 ${plan.totalMinutes}분` : ''}`}
              </Text>
            </View>

            {/* 안내 줄: 몇 회 남기고 멈출지 + (지난 기록 없는 운동이 있을 때만) 처음 무게 고르는 법 */}
            <View style={styles.guide}>
              {guideLines(plan, { place: program.place }).map((line) => (
                <Text key={line} style={styles.guideText}>
                  {line}
                </Text>
              ))}
            </View>

            {lightOk ? (
              <View style={styles.segment}>
                {[
                  [false, '기본'],
                  [true, '가볍게 (세트 −1)'],
                ].map(([value, label]) => (
                  <Pressable
                    key={label}
                    onPress={() => setLight(value)}
                    style={[styles.segmentItem, light === value && styles.segmentOn]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: light === value }}
                  >
                    <Text style={[styles.segmentText, light === value && styles.segmentTextOn]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {plan.routine.warmup ? (
              <View style={styles.warmupRow}>
                <Text style={styles.kindTag}>준비</Text>
                <Text style={styles.warmupText}>
                  {plan.routine.warmup.name} {plan.routine.warmup.minutes}분
                </Text>
              </View>
            ) : null}

            {/* 유산소·코어 데이: 유산소가 코어보다 먼저, 꼭 함(체크 없음) */}
            {mustCardio && plan.routine.cardioFirst ? cardioRow : null}

            {plan.items.map(({ exercise, suggestion, warmupSet }, i) => (
              <ExerciseCard
                key={`${exercise.name}-${i}`}
                no={i + 1}
                exercise={exercise}
                suggestion={suggestion}
                warmupSet={warmupSet}
                sex={profile?.sex}
              />
            ))}

            {/* 33일차: 더 할 수 있는 종목 하나씩 추가 */}
            {moreExtras.length || added ? (
              <View style={styles.addRow}>
                {moreExtras.length ? (
                  <Pressable
                    onPress={() => setAdded((n) => n + 1)}
                    style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`종목 추가, ${moreExtras[0].name}`}
                  >
                    <Text style={styles.addText}>+ 종목 추가 · {moreExtras[0].name}</Text>
                  </Pressable>
                ) : null}
                {added ? (
                  <Pressable onPress={() => setAdded((n) => n - 1)} hitSlop={8} accessibilityRole="button">
                    <Text style={styles.undoText}>하나 빼기</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {mustCardio && !plan.routine.cardioFirst ? cardioRow : null}
            {plan.routine.cardio && !mustCardio ? (
              <Pressable
                onPress={() => setWithCardio((v) => !v)}
                style={styles.cardioRow}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: withCardio }}
              >
                <View style={[styles.check, withCardio && styles.checkOn]}>
                  <Text style={[styles.checkText, withCardio && styles.checkTextOn]}>✓</Text>
                </View>
                <Text style={styles.kindTag}>유산소</Text>
                <Text style={styles.cardioText}>
                  {plan.routine.cardio.name} {plan.routine.cardio.minutes}분
                </Text>
              </Pressable>
            ) : null}

            {message ? (
              <Text style={styles.error} accessibilityRole="alert">
                {message}
              </Text>
            ) : null}

            <Pressable
              onPress={handleStart}
              disabled={saving}
              style={({ pressed }) => [styles.startButton, pressed && styles.pressed, saving && styles.disabled]}
              accessibilityRole="button"
            >
              <Text style={styles.startText}>{saving ? '저장 중…' : '이 루틴으로 기록 시작'}</Text>
            </Pressable>
            <Text style={styles.footnote}>제안 무게·횟수(시간)로 세트가 미리 채워져요. 운동 수정 화면에서 고치고 세트마다 ✓ 하세요.</Text>
          </>
        )}
      </ScrollView>
    </>
  );
}

// 세트 하나: "40kg×12" / 무게 없으면 "12회" / 시간 운동 "30초"
function setText(s) {
  const value = s.durationSec !== null && s.durationSec !== undefined ? `${s.durationSec}초` : `${s.reps ?? '-'}회`;
  if (s.weightKg === null || s.weightKg === undefined) return value;
  return `${formatNumber(s.weightKg, 1)}kg×${value.replace('회', '')}`;
}

function ExerciseCard({ no, exercise, suggestion, warmupSet, sex }) {
  // 종목 이름 줄을 누르면 근육 지도를 펼치고, 다시 누르면 접는다 (처음엔 접힘)
  const [showMuscles, setShowMuscles] = useState(false);
  const hasMuscles = Boolean(musclesFor(exercise.name)); // 유산소·사전에 없는 종목은 누를 수 없음
  const last = suggestion.last; // 본 세트만 (워밍업 빼고)
  const doneSets = last ? last.sets.filter((s) => s.completed) : [];
  const step =
    suggestion.filled && exercise.progress === 'weight'
      ? ` (+${formatNumber(exercise.stepKg, 1)}kg)`
      : suggestion.filled && exercise.progress === 'reps'
        ? ` (+${exercise.stepReps}회)`
        : suggestion.filled && isTimed(exercise)
          ? ` (+${exercise.stepSec}초)`
          : '';
  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => setShowMuscles((v) => !v)}
        disabled={!hasMuscles}
        style={({ pressed }) => [styles.cardHead, pressed && styles.pressed]}
        accessibilityRole={hasMuscles ? 'button' : undefined}
        accessibilityState={hasMuscles ? { expanded: showMuscles } : undefined}
        accessibilityHint={hasMuscles ? '쓰는 근육 그림을 펼치거나 접어요' : undefined}
      >
        <Text style={styles.cardNo}>{no}</Text>
        <Text style={styles.cardName}>
          {exercise.name}
          {hasMuscles ? <Text style={styles.cardChevron}>{showMuscles ? '  ▴' : '  ▾'}</Text> : null}
        </Text>
        <Text style={[styles.kindTag, exercise.kind === '코어' && styles.kindCore]}>{KIND_LABEL[exercise.kind] ?? exercise.kind}</Text>
      </Pressable>
      {showMuscles ? <MuscleMap name={exercise.name} sex={sex} /> : null}
      <Text style={styles.cardPlan}>
        {exercise.sets}세트 × {repsText(exercise)} · 휴식 {restText(exercise)}
      </Text>
      {warmupSet ? <Text style={styles.cardWarmup}>{warmupText(warmupSet, exercise)}</Text> : null}
      <Text style={styles.cardLast}>
        지난번{last ? ` (${formatMonthDay(last.date)})` : ''}:{' '}
        {last ? doneSets.map(setText).join(', ') || '-' : '기록 없음'}
      </Text>
      <Text style={styles.cardToday}>
        오늘 제안: {suggestionText(exercise, suggestion)}
        {step}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 48 },
  loading: { marginTop: 40 },
  error: { marginVertical: 12, fontSize: 16, lineHeight: 22, fontWeight: '600', color: '#C62828', textAlign: 'center' },
  summary: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 12 },
  summaryName: { fontSize: 24, fontWeight: '800', color: colors.text },
  summarySub: { marginTop: 2, fontSize: 14, color: colors.subText },
  summaryNumbers: { marginTop: 8, fontSize: 17, color: colors.text, fontVariant: ['tabular-nums'] },
  guide: { paddingHorizontal: 4, marginBottom: 12, gap: 4 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  addButton: {
    flex: 1,
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 21,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  undoText: { fontSize: 14, fontWeight: '600', color: colors.subText, textDecorationLine: 'underline' },
  guideText: { fontSize: 14, lineHeight: 20, color: colors.subText },
  segment: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  segmentItem: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOn: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  segmentText: { fontSize: 16, color: colors.text },
  segmentTextOn: { color: colors.primary, fontWeight: '700' },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, marginBottom: 10 },
  cardHead: { flexDirection: 'row', alignItems: 'center' },
  cardNo: { width: 26, fontSize: 16, fontWeight: '700', color: colors.subText },
  cardName: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.text },
  cardChevron: { fontSize: 15, color: colors.primary },
  kindTag: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.subText,
    backgroundColor: colors.background,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
    marginRight: 8,
  },
  kindCore: { color: colors.primary, backgroundColor: colors.primaryLight },
  warmupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  warmupText: { flex: 1, fontSize: 17, fontWeight: '600', color: colors.text },
  cardWarmup: { marginTop: 4, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
  cardPlan: { marginTop: 6, fontSize: 16, color: colors.text, fontVariant: ['tabular-nums'] },
  cardLast: { marginTop: 4, fontSize: 15, color: colors.subText, fontVariant: ['tabular-nums'] },
  cardToday: { marginTop: 4, fontSize: 16, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
  cardioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  check: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkText: { fontSize: 16, color: 'transparent', fontWeight: '700' },
  checkTextOn: { color: '#fff' },
  cardioText: { flex: 1, fontSize: 16, color: colors.text },
  startButton: {
    height: 58,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startText: { fontSize: 20, fontWeight: '700', color: '#fff' },
  footnote: { marginTop: 10, fontSize: 14, color: colors.subText, textAlign: 'center' },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
});
