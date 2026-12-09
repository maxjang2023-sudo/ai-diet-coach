import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';

import CardioFields from '../components/exercise/cardio-fields';
import CategoryPicker from '../components/exercise/category-picker';
import ExerciseNameField from '../components/exercise/exercise-name-field';
import PreviousHint from '../components/exercise/previous-hint';
import { BAR_HEIGHT, NextExerciseBar, RestTimerBar } from '../components/exercise/rest-timer-bar';
import SetTable, { newSetKey, setsFromForm } from '../components/exercise/set-table';
import FormSection from '../components/form-section';
import ScoreButtons from '../components/score-buttons';
import { colors } from '../constants/theme';
import { formatKoreanDate, isDateKey, todayKey } from '../lib/date';
import { CATEGORIES, STRENGTH } from '../lib/exercise-stats';
import { cancelRestTimerAlert, requestReschedule, scheduleRestTimerAlert } from '../lib/notifications';
import { toNumber, toText } from '../lib/number-input';
import { useProfile } from '../lib/profile';
import { isTimedExerciseName, restSecondsFor, routineExerciseNames } from '../lib/workout-recommend';
import {
  deleteExerciseLog,
  loadExerciseLog,
  loadExerciseLogs,
  loadExerciseNames,
  loadPreviousExercise,
  saveExerciseLog,
} from '../lib/storage';

// 운동 추가/수정 창 (아래에서 올라오는 모달). 화면 조각은 components/exercise/ 에 있다.
//   새로 추가: /exercise-form?date=2026-12-02
//   수정:      /exercise-form?id=123

const ONE_TO_TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const CARDIO = ['유산소', '하이록스'];

// 구분마다 보이는 입력 묶음
const usesSets = (category) => category === STRENGTH || category === '기타';
const usesCardio = (category) => CARDIO.includes(category) || category === '기타';

const emptySet = () => ({ key: newSetKey(), weight: '', reps: '', sec: '', completed: false, warmup: false });

const EMPTY_FORM = {
  category: STRENGTH,
  name: '',
  sets: [emptySet()],
  duration: '',
  distance: '',
  rpe: null,
  memo: '',
  timed: false, // 시간으로 하는 운동(플랭크 등): 세트에 횟수 대신 초
  completed: true, // 유산소·하이록스·기타의 완료 표시 (직접 추가는 완료. 루틴으로 미리 만든 기록은 꺼져 있음)
};

// 저장된 세트(숫자) → 입력용 세트(글자). keepCompleted=false 면 완료 체크를 끈다 (지난번 불러오기)
function setsToForm(sets, keepCompleted = true) {
  return (sets ?? []).map((s) => ({
    key: newSetKey(),
    weight: toText(s.weightKg),
    reps: toText(s.reps),
    sec: toText(s.durationSec),
    completed: keepCompleted ? s.completed : false,
    warmup: Boolean(s.warmup),
  }));
}

// 세트에 시간이 적혀 있거나, 루틴의 시간 운동 이름이면 초로 입력
const isTimedEntry = (name, sets) =>
  (sets ?? []).some((s) => s.durationSec !== null && s.durationSec !== undefined) || isTimedExerciseName(name);

function entryToForm(e) {
  const category = CATEGORIES.includes(e.category) ? e.category : '기타';
  const sets = setsToForm(e.sets);
  return {
    category,
    name: e.name ?? '',
    sets: sets.length || !usesSets(category) ? sets : [emptySet()],
    duration: toText(e.durationMin),
    distance: toText(e.distanceKm),
    rpe: e.rpe ?? null,
    memo: e.memo ?? '',
    timed: isTimedEntry(e.name, e.sets),
    completed: e.completed !== false,
  };
}

// 무게·횟수·시간이 모두 비어 있는 세트 줄은 저장하지 않는다
function filledSets(sets, timed) {
  return setsFromForm(sets, timed).filter((s) => s.weightKg !== null || s.reps !== null || s.durationSec !== null);
}

// 입력 확인. 문제가 있으면 한국어 안내 문장, 없으면 ''
function validate(form) {
  if (!form.name.trim()) return '종목 이름을 입력해 주세요.';
  if (form.category === STRENGTH && !filledSets(form.sets, form.timed).some((s) => !s.warmup && (s.reps || s.durationSec))) {
    return form.timed ? '시간(초)을 적은 세트가 하나 이상 있어야 해요.' : '근력은 횟수를 적은 세트가 하나 이상 있어야 해요.';
  }
  if (CARDIO.includes(form.category) && toNumber(form.duration) === null && toNumber(form.distance) === null) {
    return '시간이나 거리 중 하나는 입력해 주세요.';
  }
  return '';
}

export default function ExerciseFormScreen() {
  const params = useLocalSearchParams();
  const editId = typeof params.id === 'string' && params.id ? params.id : null;
  const headerHeight = useHeaderHeight();

  const [entryDate, setEntryDate] = useState(isDateKey(params.date) ? params.date : todayKey());
  const [original, setOriginal] = useState(null); // 수정할 때 불러온 원래 기록
  const [form, setForm] = useState(EMPTY_FORM);
  const [names, setNames] = useState({}); // 예전에 입력한 종목들 (구분별)
  const [previous, setPrevious] = useState(null); // 같은 종목의 지난번 기록
  // 상태: loading / idle / saving / deleting / load-error
  const [status, setStatus] = useState(editId ? 'loading' : 'idle');
  const [message, setMessage] = useState('');
  const { profile } = useProfile();
  // 휴식 타이머: { endAt(끝나는 시각 ms), totalSec } (null 이면 없음)
  const [rest, setRest] = useState(null);
  const [allSetsDone, setAllSetsDone] = useState(false); // 마지막 세트 ✓ 후 → "다음 운동" 버튼
  const [dayLogs, setDayLogs] = useState([]); // 같은 날 운동들 (다음 운동 찾기)
  const [barHeight, setBarHeight] = useState(BAR_HEIGHT); // 아래 막대의 실제 높이 (그만큼 스크롤 아래 여백)

  // 예전 종목 이름 (실패해도 입력은 되니 조용히 넘어감)
  useEffect(() => {
    loadExerciseNames()
      .then(setNames)
      .catch(() => {});
  }, []);

  // 수정이면 원래 기록 불러오기
  useEffect(() => {
    if (!editId) return;
    let active = true;
    loadExerciseLog(editId)
      .then((entry) => {
        if (!active) return;
        if (!entry) {
          setStatus('load-error');
          setMessage('이 운동 기록을 찾을 수 없어요. 이미 삭제되었을 수 있어요.');
          return;
        }
        setOriginal(entry);
        setEntryDate(entry.date);
        // 같은 날 운동 목록 (마지막 세트 ✓ 후 "다음 운동" 버튼용. 실패해도 입력은 됨)
        loadExerciseLogs({ from: entry.date, to: entry.date })
          .then((list) => active && setDayLogs(list))
          .catch(() => {});
        setForm(entryToForm(entry));
        setStatus('idle');
      })
      .catch(() => {
        if (!active) return;
        setStatus('load-error');
        setMessage('운동 기록을 불러오지 못했어요. 창을 닫고 다시 열어 주세요.');
      });
    return () => {
      active = false;
    };
  }, [editId]);

  // 종목 이름이 바뀌면 (입력을 멈추고 0.4초 뒤) 같은 종목의 지난번 기록을 찾는다
  const trimmedName = form.name.trim();
  const showSets = usesSets(form.category);
  const originalId = original?.id ?? null;
  useEffect(() => {
    setPrevious(null);
    if (!trimmedName || !showSets) return;
    let active = true;
    const timer = setTimeout(() => {
      loadPreviousExercise(trimmedName, { excludeId: originalId })
        .then((entry) => {
          if (active) setPrevious(entry?.sets?.length ? entry : null);
        })
        .catch(() => {});
    }, 400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [trimmedName, showSets, originalId]);

  function update(changes) {
    setForm((prev) => ({ ...prev, ...changes }));
    setMessage('');
  }

  // 구분을 바꾸면 종목 이름은 비운다.
  // 단, 저장된 운동을 수정 중이고 처음 구분으로 돌아오면 원래 이름을 다시 보여 준다.
  // (세트·시간·거리 입력값은 그대로 두고, 저장할 때 그 구분에 맞는 것만 보낸다 → handleSave)
  function changeCategory(category) {
    setForm((prev) => {
      if (prev.category === category) return prev; // 같은 버튼을 다시 누르면 아무것도 안 바꿈
      return {
        ...prev,
        category,
        name: original && category === original.category ? original.name : '',
        // 세트를 쓰는 구분으로 바꿨는데 세트가 하나도 없으면 빈 줄 하나
        sets: usesSets(category) && prev.sets.length === 0 ? [emptySet()] : prev.sets,
      };
    });
    setMessage('');
  }

  function loadPreviousSets() {
    update({ sets: setsToForm(previous.sets, false), timed: isTimedEntry(previous.name, previous.sets) });
  }

  const isBusy = status !== 'idle';

  // ───── 휴식 타이머 ─────
  // 시간: 루틴 기록이면 그 루틴의 휴식 초, 아니면 주운동 90초 · 그 밖 60초 (lib/workout-recommend restSecondsFor)
  const workoutSettings = {
    place: profile?.workoutPlace,
    level: profile?.workoutLevel,
    days: profile?.workoutDays,
    mode: profile?.mode,
  };
  // 종목 이름 버튼: 루틴 기록이면 그 루틴의 운동들 먼저, 그다음 예전에 입력한 종목
  const routineNames = routineExerciseNames(form.memo, workoutSettings, form.category);
  const nameChoices = [...new Set([...routineNames, ...(names[form.category] ?? [])])];

  function startRest() {
    const sec = restSecondsFor({ name: form.name, memo: form.memo }, workoutSettings);
    setRest({ endAt: Date.now() + sec * 1000, totalSec: sec });
    scheduleRestTimerAlert(sec); // 앱이 백그라운드에 가도 알 수 있게 끝나는 시각에 알림
  }

  function stopRest() {
    setRest(null);
    cancelRestTimerAlert();
  }

  function addRest15() {
    if (!rest) return;
    const endAt = rest.endAt + 15000;
    setRest({ endAt, totalSec: rest.totalSec + 15 });
    scheduleRestTimerAlert((endAt - Date.now()) / 1000);
  }

  const measureBar = useCallback((e) => setBarHeight(Math.ceil(e.nativeEvent.layout.height)), []);

  // 타이머가 0이 됨 (진동은 막대가 함, 알림은 예약된 시각에 이미 나감)
  const finishRest = useCallback(() => setRest(null), []);

  // 세트 표가 바뀔 때: 근력 세트를 새로 ✓ 하면 휴식 타이머, 본 세트를 모두 ✓ 했으면 타이머 대신 "다음 운동"
  function changeSets(sets) {
    const prev = form.sets;
    update({ sets });
    if (form.category !== STRENGTH) return;
    const working = sets.filter((x) => !x.warmup);
    const done = working.length > 0 && working.every((x) => x.completed);
    setAllSetsDone(done);
    const newlyDone = sets.some((x) => x.completed && !prev.find((p) => p.key === x.key)?.completed);
    if (!newlyDone) return;
    if (done) stopRest();
    else startRest(); // 다음 세트 ✓ 하면 예전 타이머·알림은 새것으로 바뀜
  }

  // 같은 날 이 운동 다음 순서의 운동 (없으면 null)
  const nextEntry = (() => {
    if (!original) return null;
    const list = dayLogs.filter((e) => e.date === original.date);
    const i = list.findIndex((e) => e.id === original.id);
    return i >= 0 && i + 1 < list.length ? list[i + 1] : null;
  })();
  const showNext = allSetsDone && !rest && Boolean(nextEntry) && form.category === STRENGTH;

  // goNext: 저장한 뒤 그 운동의 수정 화면으로 (없으면 창 닫기)
  async function handleSave(goNext = null) {
    const problem = validate(form);
    if (problem) {
      setMessage(problem);
      return;
    }
    setStatus('saving');
    setMessage('');
    const cardio = usesCardio(form.category);
    try {
      await saveExerciseLog({
        id: original?.id,
        date: entryDate,
        category: form.category,
        name: form.name,
        // 지금 구분에서 안 보이는 입력은 비워서 저장
        sets: showSets ? filledSets(form.sets, form.timed) : [],
        durationMin: cardio ? toNumber(form.duration) : null,
        distanceKm: cardio ? toNumber(form.distance) : null,
        rpe: form.rpe,
        memo: form.memo.trim(),
        // 근력은 세트 완료(✓)로 세므로 기록 자체는 완료. 그 밖은 화면의 완료 체크
        completed: form.category === STRENGTH ? true : form.completed,
      });
      requestReschedule(); // 저녁 알림 문구(운동 기록) 다시 예약
      if (goNext) router.replace({ pathname: '/exercise-form', params: { id: String(goNext.id) } });
      else router.back();
    } catch (e) {
      setStatus('idle');
      setMessage(
        e?.code === 'NEEDS_SET_COLUMNS'
          ? '시간·워밍업 세트는 아직 저장할 수 없어요. (서버 준비 중)'
          : '저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'
      );
    }
  }

  function handleDelete() {
    Alert.alert('이 운동을 삭제할까요?', `${original.name} 기록과 세트가 모두 지워져요.`, [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          setStatus('deleting');
          try {
            await deleteExerciseLog(original.id);
            requestReschedule();
            router.back();
          } catch (e) {
            setStatus('idle');
            setMessage('삭제하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
          }
        },
      },
    ]);
  }

  const header = (
    <Stack.Screen
      options={{
        title: editId ? '운동 수정' : '운동 추가',
        headerLeft: () => (
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button">
            <Text style={styles.headerButton}>취소</Text>
          </Pressable>
        ),
      }}
    />
  );

  if (status === 'loading' || status === 'load-error') {
    return (
      <View style={styles.center}>
        {header}
        {status === 'loading' ? (
          <ActivityIndicator size="large" color={colors.primary} />
        ) : (
          <Text style={styles.errorText}>{message}</Text>
        )}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={headerHeight}>
      {header}
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <Text style={styles.date}>{formatKoreanDate(entryDate)}</Text>

        <FormSection title="구분">
          <CategoryPicker value={form.category} onChange={changeCategory} />
        </FormSection>

        <FormSection
          title="종목"
          hint={
            routineNames.length
              ? '루틴 운동이 먼저, 그다음 예전에 입력한 종목이에요'
              : nameChoices.length
                ? '예전에 입력한 종목을 눌러서 고를 수 있어요'
                : null
          }
        >
          <ExerciseNameField
            value={form.name}
            onChange={(name) => update(isTimedExerciseName(name) ? { name, timed: true } : { name })}
            suggestions={nameChoices}
            placeholder={form.category === STRENGTH ? '예: 스쿼트' : '예: 러닝'}
          />
        </FormSection>

        {showSets ? (
          <FormSection
            title="세트"
            hint={
              form.category === STRENGTH
                ? '맨몸 운동이면 무게는 비워도 돼요 · 줄을 왼쪽으로 밀어도 삭제돼요'
                : '선택 입력이에요 · 줄을 왼쪽으로 밀어도 삭제돼요'
            }
          >
            {previous ? <PreviousHint previous={previous} onLoad={loadPreviousSets} /> : null}
            {/* 횟수 / 시간(초) 고르기: 플랭크처럼 시간으로 하는 운동은 초 */}
            <View style={styles.unitRow}>
              {[
                [false, '횟수로 기록'],
                [true, '시간(초)으로 기록'],
              ].map(([value, label]) => (
                <Pressable
                  key={label}
                  onPress={() => update({ timed: value })}
                  style={[styles.unitItem, form.timed === value && styles.unitOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: form.timed === value }}
                >
                  <Text style={[styles.unitText, form.timed === value && styles.unitTextOn]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <SetTable sets={form.sets} timed={form.timed} onChange={changeSets} />
          </FormSection>
        ) : null}

        {usesCardio(form.category) ? (
          <FormSection
            title="시간 · 거리"
            hint={form.category === '기타' ? '선택 입력이에요' : '둘 중 하나는 입력해 주세요'}
          >
            <CardioFields duration={form.duration} distance={form.distance} onChange={update} />
          </FormSection>
        ) : null}

        {form.category !== STRENGTH ? (
          <FormSection title="완료" hint="체크한 운동만 그날 요약·주간 리포트에 들어가요">
            <Pressable
              onPress={() => update({ completed: !form.completed })}
              style={styles.doneRow}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: form.completed }}
            >
              <View style={[styles.doneBox, form.completed && styles.doneBoxOn]}>
                <Text style={[styles.doneMark, form.completed && styles.doneMarkOn]}>✓</Text>
              </View>
              <Text style={styles.doneText}>{form.completed ? '완료' : '미완료'}</Text>
            </Pressable>
          </FormSection>
        ) : null}

        <FormSection title="힘든 정도 (1~10)" hint="1 아주 쉬움 ~ 10 최대로 힘듦 · 다시 누르면 선택 해제">
          <ScoreButtons values={ONE_TO_TEN} columns={5} selected={form.rpe} onSelect={(v) => update({ rpe: v })} />
        </FormSection>

        <FormSection title="메모">
          <TextInput
            style={styles.memo}
            value={form.memo}
            onChangeText={(t) => update({ memo: t })}
            multiline
            placeholder="자유롭게 적어 주세요"
            placeholderTextColor={colors.subText}
          />
        </FormSection>

        {message ? (
          <Text style={styles.errorText} accessibilityRole="alert">
            {message}
          </Text>
        ) : null}

        <Pressable
          onPress={() => handleSave()}
          disabled={isBusy}
          style={({ pressed }) => [styles.saveButton, pressed && styles.pressed, isBusy && styles.disabled]}
          accessibilityRole="button"
        >
          <Text style={styles.saveText}>{status === 'saving' ? '저장 중…' : '저장'}</Text>
        </Pressable>

        {original ? (
          <Pressable
            onPress={handleDelete}
            disabled={isBusy}
            style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed, isBusy && styles.disabled]}
            accessibilityRole="button"
          >
            <Text style={styles.deleteText}>{status === 'deleting' ? '삭제 중…' : '삭제'}</Text>
          </Pressable>
        ) : null}

        {/* 아래 막대(휴식 타이머·다음 운동)가 보이는 동안: 막대 높이만큼 빈 공간 → 저장·삭제 버튼까지 스크롤할 수 있게 */}
        {rest || showNext ? <View style={{ height: barHeight }} /> : null}
      </ScrollView>

      {/* 화면 아래: 휴식 타이머 / 마지막 세트 후 "다음 운동" */}
      {rest ? (
        <RestTimerBar
          endAt={rest.endAt}
          totalSec={rest.totalSec}
          onAdd15={addRest15}
          onSkip={stopRest}
          onFinish={finishRest}
          onLayout={measureBar}
        />
      ) : showNext ? (
        <NextExerciseBar nextName={nextEntry.name} saving={status === 'saving'} onNext={() => handleSave(nextEntry)} onLayout={measureBar} />
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  doneBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBoxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  doneMark: { fontSize: 20, fontWeight: '700', color: colors.border },
  doneMarkOn: { color: '#fff' },
  doneText: { fontSize: 17, color: colors.text },
  unitRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  unitItem: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitOn: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  unitText: { fontSize: 15, color: colors.text },
  unitTextOn: { color: colors.primary, fontWeight: '700' },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 48, backgroundColor: colors.background, flexGrow: 1 },
  headerButton: { fontSize: 17, color: colors.primary },
  date: { fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: 12 },
  memo: {
    minHeight: 100,
    textAlignVertical: 'top',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
    color: colors.text,
    backgroundColor: '#fff',
  },
  errorText: {
    marginBottom: 12,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: '#C62828',
    textAlign: 'center',
  },
  saveButton: {
    height: 58,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { fontSize: 20, fontWeight: '700', color: '#fff' },
  deleteButton: {
    marginTop: 12,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E57373',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { fontSize: 18, fontWeight: '700', color: '#C62828' },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
});
