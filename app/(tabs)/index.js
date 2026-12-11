import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';

import CoachCard from '../../components/coach-card';
import DateNav from '../../components/date-nav';
import FormSection from '../../components/form-section';
import ProgressBar from '../../components/progress-bar';
import ScoreButtons from '../../components/score-buttons';
import SupplementCard from '../../components/supplement-card';
import { FEATURES } from '../../lib/features';
import TodaySummary from '../../components/today-summary';
import { colors } from '../../constants/theme';
import { formatDayWithWeekday, isDateKey, todayKey } from '../../lib/date';
import { isInjectionDay, nextInjectionDate } from '../../lib/injection-schedule';
import { mealTotals } from '../../lib/meal-plan';
import { requestReschedule, rescheduleWaterReminders } from '../../lib/notifications';
import { formatNumber } from '../../lib/number-input';
import { useProfile } from '../../lib/profile';
import { useSelectedDate } from '../../lib/selected-date';
import { loadDailyRecord, loadMeals, saveDailyRecord, saveDailyWater } from '../../lib/storage';
import { useNutritionTargets } from '../../lib/use-nutrition-targets';
import { waterGoalForTargets } from '../../lib/water-goal';

// "오늘 기록" 탭: 매일 기록 입력 화면 (엑셀 기록표와 같은 항목, 같은 순서)

const SIDE_EFFECTS = [
  { key: 'nausea', label: '메스꺼움' },
  { key: 'constipation', label: '변비' },
  { key: 'diarrhea', label: '설사' },
  { key: 'vomiting', label: '구토' },
  { key: 'heartburn', label: '속쓰림' },
  { key: 'fatigue', label: '피로' },
];

const ONE_TO_TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const ZERO_TO_THREE = [0, 1, 2, 3];
// 물 버튼 (누르면 바로 저장). 직접 입력은 입력을 멈추고 잠깐 뒤 저장
const WATER_BUTTONS = [
  { ml: -200, label: '−200ml', a11y: '물 200밀리리터 빼기' },
  { ml: 200, label: '+200ml', a11y: '물 200밀리리터 더하기' },
  { ml: 500, label: '+500ml', a11y: '물 500밀리리터 더하기' },
];
const WATER_TYPE_DELAY = 800;
const WATER_NOTE = '체중과 식사량으로 계산한 참고값이에요. 한 번에 몰아 마시지 말고 나눠 드세요.';

// 1.2 → "1.2", 1.45 → "1.45", 0 → "0.0"
function formatLiters(liters) {
  const cents = Math.round((liters ?? 0) * 100);
  return cents % 10 === 0 ? (cents / 100).toFixed(1) : (cents / 100).toFixed(2);
}

const SAFETY_MESSAGE =
  '심한 복통이 계속되거나, 구토로 물도 못 마시거나, 눈·피부가 노래지거나, 두드러기·호흡곤란이 있으면 기록보다 먼저 병원에 연락하세요.';

// 빈 입력칸 상태. 숫자 입력칸은 입력 중에는 글자로 들고 있다가, 저장할 때 숫자로 바꾼다.
const EMPTY_FORM = {
  weight: '',
  appetite: null,
  sideEffects: Object.fromEntries(SIDE_EFFECTS.map((s) => [s.key, null])),
  water: '',
  protein: '', // 예전에 직접 입력한 단백질 (보여주기만, 저장 안 함)
  sleep: '',
  memo: '',
};

// 입력한 글자에서 숫자와 소수점(최대 maxDecimals자리)만 남긴다. 쉼표는 소수점으로 바꾼다.
function cleanNumber(text, maxDecimals) {
  let t = text.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const dot = t.indexOf('.');
  if (dot !== -1) {
    const intPart = t.slice(0, dot);
    const decPart = t.slice(dot + 1).replace(/\./g, '');
    t = maxDecimals === 0 ? intPart : `${intPart}.${decPart.slice(0, maxDecimals)}`;
  }
  return t;
}

// 글자 → 숫자 (비어 있으면 null)
function toNumber(text) {
  const t = text.trim();
  if (t === '' || t === '.') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// 숫자 → 글자 (null 이면 빈칸)
function toText(n) {
  return n === null || n === undefined ? '' : String(n);
}

// 저장된 기록 → 화면 입력칸 상태
function recordToForm(record) {
  return {
    weight: record.weightKg == null ? '' : record.weightKg.toFixed(1),
    appetite: record.appetite ?? null,
    sideEffects: { ...EMPTY_FORM.sideEffects, ...(record.sideEffects ?? {}) },
    water: toText(record.waterL),
    protein: toText(record.proteinG),
    sleep: toText(record.sleepHours),
    memo: record.memo ?? '',
  };
}

// 화면 입력칸 상태 → 저장할 기록
function formToRecord(form) {
  const weight = toNumber(form.weight);
  return {
    weightKg: weight === null ? null : Math.round(weight * 10) / 10,
    appetite: form.appetite,
    sideEffects: form.sideEffects,
    // 물(waterL)은 보내지 않는다 → 물 칸에서 따로 바로 저장한다 (saveDailyWater). 저장 버튼이 물 값을 덮어쓰지 않게
    // 단백질(proteinG)은 보내지 않는다 → DB 의 예전 protein_g 값이 그대로 남는다 (lib/storage.js)
    sleepHours: toNumber(form.sleep),
    // 컨디션(condition)은 이제 입력받지 않아 보내지 않는다 → DB 의 예전 condition_score 값이 그대로 남는다 (lib/storage.js)
    // 주사한 날(injection)은 이제 입력받지 않아 보내지 않는다 → DB 의 예전 injection_day 값이 그대로 남는다 (lib/storage.js)
    memo: form.memo.trim(),
  };
}

export default function TodayScreen() {
  const headerHeight = useHeaderHeight();
  const today = todayKey();

  const { dateKey, setDateKey } = useSelectedDate(); // 식사 · 운동 탭과 같은 날짜
  const [form, setForm] = useState(EMPTY_FORM);
  // 상태: loading(불러오는 중) / idle(평소) / loaded(저장된 기록 불러옴) / saving / saved / save-error / load-error
  const [status, setStatus] = useState('loading');
  // 날짜가 바뀌어서 저장 안 한 입력을 원래 날짜에 저장했을 때 등의 안내 문구
  const [notice, setNotice] = useState(null); // { text, error }

  // 날짜를 바꿔도 저장 안 한 입력이 사라지거나 다른 날짜에 저장되지 않게 하기 위한 값들
  const formRef = useRef(form); // 지금 입력칸 내용 (날짜가 바뀐 직후에도 예전 내용을 꺼내기 위함)
  formRef.current = form;
  const formDateRef = useRef(null); // 지금 입력칸이 어느 날짜의 기록인지
  const dirtyRef = useRef(false); // 저장 안 한 입력이 있는지
  const editCountRef = useRef(0); // 입력할 때마다 +1
  const draftsRef = useRef({}); // 저장하지 못한 입력 { 날짜: 입력칸 }. 그 날짜로 돌아오면 다시 보여 준다
  const loadedRef = useRef(false); // 지금 날짜의 저장된 기록을 제대로 불러왔는지

  // 부작용은 GLP-1 모드일 때만 보인다. (숨겨도 불러온 값은 그대로 들고 있다가 다시 저장 → 지워지지 않음)
  // 주사: 체크 대신, 오늘이 예정일(내 정보의 마지막 맞은 날 + 주기)일 때만 안내 한 줄. 다른 날은 아무것도 안 보임
  const { profile } = useProfile();
  const isGlp1 = profile?.mode === 'GLP-1';
  // 불편한 증상 칸: 처음엔 한 줄로 접혀 있고, 누르면 펼친다 (접어도 값은 그대로)
  const [symptomsOpen, setSymptomsOpen] = useState(false);
  const { targets, loading: targetsLoading, refresh: refreshTargets } = useNutritionTargets();

  // 그날 식사 기록 합계 (식사 탭에서 바뀔 수 있으니 이 탭에 들어올 때마다 다시 불러옴)
  const [mealSum, setMealSum] = useState(null); // { date, totals }
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadMeals({ from: dateKey, to: dateKey })
        .then((meals) => active && setMealSum({ date: dateKey, totals: mealTotals(meals) }))
        .catch(() => active && setMealSum(null)); // 못 불러오면 직접 입력한 값 사용
      return () => {
        active = false;
      };
    }, [dateKey])
  );
  const dayMeals = mealSum && mealSum.date === dateKey ? mealSum.totals : null;
  const hasMeals = Boolean(dayMeals && dayMeals.count > 0);
  // 단백질: 식사 기록이 있으면 식사 합계, 없는 날만 예전에 직접 입력한 값
  const oldProtein = toNumber(form.protein);
  const proteinG = hasMeals ? dayMeals.proteinG : oldProtein;
  const proteinSource = hasMeals ? '식사 기록 합계' : oldProtein !== null ? '예전에 직접 입력한 값' : null;
  const proteinGoal = targets?.protein?.targetG ?? null;

  // ───── 물 (따로 바로 저장) ─────
  // 물 섭취량 안내가 켜져 있으면 최소량(ml)·진행 막대를 보여 준다. 끄면 물 기록만.
  const waterGuideOn = profile?.waterGuide !== false;
  const waterGoalMl = waterGuideOn ? waterGoalForTargets(targets) : null;
  const waterRef = useRef(null); // 지금 날짜의 물(L). 버튼을 빠르게 여러 번 눌러도 여기에 바로 더한다
  const unsavedWaterRef = useRef(new Map()); // 아직 저장이 끝나지 않은 물 { 날짜: L } (날짜를 오가도 이 값을 보여 줌)
  const waterQueueRef = useRef(new Set()); // 저장 보낼 날짜들 (날짜마다 가장 마지막 값만 보냄)
  const waterRunningRef = useRef(false);
  const waterTimerRef = useRef(null); // 직접 입력: { date, id }
  const [waterReady, setWaterReady] = useState(false); // 그날 물 값을 불러왔는지 (모르는 값을 덮어쓰지 않게)
  const [waterStatus, setWaterStatus] = useState(null); // { date, state: 'saving' | 'saved' | 'error' }

  // 저장할 날짜들을 하나씩 차례대로 보낸다 (순서가 꼬이지 않게)
  async function runWaterQueue() {
    if (waterRunningRef.current) return;
    waterRunningRef.current = true;
    try {
      while (waterQueueRef.current.size) {
        const date = waterQueueRef.current.values().next().value;
        waterQueueRef.current.delete(date);
        if (!unsavedWaterRef.current.has(date)) continue;
        const liters = unsavedWaterRef.current.get(date);
        setWaterStatus({ date, state: 'saving' });
        try {
          await saveDailyWater(date, liters);
          // 보내는 동안 또 누르지 않았으면 저장 끝
          if (unsavedWaterRef.current.get(date) === liters && !waterQueueRef.current.has(date)) {
            unsavedWaterRef.current.delete(date);
            setWaterStatus({ date, state: 'saved' });
          }
          // 오늘 물이 바뀌었을 때만 물 알림을 다시 예약 (지난 날짜를 고칠 때는 그대로)
          if (date === todayKey()) rescheduleWaterReminders().catch(() => {});
        } catch {
          // 값은 unsavedWaterRef 에 남겨 둔다 → 다시 누르거나 "다시 저장"을 누르면 마지막 값으로 다시 보냄
          if (!waterQueueRef.current.has(date)) {
            setWaterStatus({ date, state: 'error' });
            if (formDateRef.current !== date) {
              setNotice({
                text: `${formatDayWithWeekday(date)} 물 기록을 저장하지 못했어요. 그 날짜로 가서 다시 저장해 주세요.`,
                error: true,
              });
            }
          }
        }
      }
    } finally {
      waterRunningRef.current = false;
    }
  }

  function queueWater(date, liters) {
    unsavedWaterRef.current.set(date, liters);
    waterQueueRef.current.add(date);
    runWaterQueue();
  }

  // 직접 입력하다가 아직 안 보낸 값이 있으면 지금 보낸다 (날짜를 바꿀 때·화면이 닫힐 때)
  function flushTypedWater() {
    const t = waterTimerRef.current;
    if (!t) return;
    clearTimeout(t.id);
    waterTimerRef.current = null;
    queueWater(t.date, t.liters);
  }

  // 지금 날짜의 물을 바꾸고 화면에도 바로 보여 준다
  function setWaterValue(liters, text = liters === null ? '' : String(liters)) {
    waterRef.current = liters;
    setForm((prev) => ({ ...prev, water: text }));
  }

  function addWater(ml) {
    if (!waterReady) return;
    const date = dateKey;
    if (waterTimerRef.current) {
      // 입력하던 값에 이어서 더하므로, 입력 예약은 버튼 저장으로 합친다
      clearTimeout(waterTimerRef.current.id);
      waterTimerRef.current = null;
    }
    const next = Math.max(0, Math.round((waterRef.current ?? 0) * 1000 + ml) / 1000); // 0 아래로는 안 내려감
    setWaterValue(next);
    queueWater(date, next);
  }

  function typeWater(t) {
    const text = cleanNumber(t, 2);
    const liters = toNumber(text);
    setWaterValue(liters, text);
    const date = dateKey;
    if (waterTimerRef.current) clearTimeout(waterTimerRef.current.id);
    const id = setTimeout(() => {
      waterTimerRef.current = null;
      queueWater(date, liters);
    }, WATER_TYPE_DELAY);
    waterTimerRef.current = { date, liters, id };
  }

  function retryWater() {
    for (const date of unsavedWaterRef.current.keys()) waterQueueRef.current.add(date);
    runWaterQueue();
  }

  // 화면이 닫힐 때 입력하던 물 저장
  useEffect(() => () => flushTypedWater(), []);

  // 리포트 탭에서 기록 줄을 누르면 { date, t } 를 받아 그 날짜를 연다.
  // (t는 누를 때마다 바뀌는 값 → 같은 날짜를 다시 눌러도 다시 열림)
  const { date: requestedDate, t: requestNonce } = useLocalSearchParams();
  useEffect(() => {
    if (isDateKey(requestedDate) && requestedDate <= todayKey()) {
      setDateKey(requestedDate);
    }
  }, [requestedDate, requestNonce]);

  // 날짜가 바뀌기 전 날짜에 입력하던 내용을 그 날짜에 저장한다. (다른 날짜에 저장되지 않게)
  function saveUnsaved(date, unsavedForm) {
    draftsRef.current[date] = unsavedForm; // 저장에 실패해도 그 날짜로 돌아오면 다시 보이게
    const label = formatDayWithWeekday(date);
    saveDailyRecord(date, formToRecord(unsavedForm))
      .then(() => {
        if (draftsRef.current[date] === unsavedForm) delete draftsRef.current[date];
        setNotice({ text: `${label}에 입력하던 내용을 그 날짜에 저장했어요`, error: false });
        refreshTargets();
        requestReschedule();
      })
      .catch(() => {
        setNotice({
          text: `${label}에 입력하던 내용을 저장하지 못했어요. 그 날짜로 가면 입력이 남아 있으니 다시 저장해 주세요.`,
          error: true,
        });
      });
  }

  // 날짜가 바뀔 때마다 그날 기록을 불러온다.
  useEffect(() => {
    flushTypedWater(); // 입력하던 물은 원래 날짜에 저장
    // 저장 안 한 입력이 있으면 원래 날짜에 저장한다
    const prevDate = formDateRef.current;
    if (prevDate && prevDate !== dateKey && dirtyRef.current) {
      if (loadedRef.current) {
        saveUnsaved(prevDate, formRef.current);
      } else {
        // 기록을 못 불러온 날짜는 자동 저장하면 원래 기록을 덮어쓸 수 있어서, 입력만 남겨 둔다
        draftsRef.current[prevDate] = formRef.current;
        setNotice({
          text: `${formatDayWithWeekday(prevDate)}에 입력하던 내용은 그 날짜로 가면 남아 있어요. 다시 저장해 주세요.`,
          error: true,
        });
      }
    } else {
      setNotice(null);
    }
    formDateRef.current = dateKey;
    dirtyRef.current = false;
    loadedRef.current = false;

    // 저장하지 못했던 입력이 있는 날짜면 그 입력을 다시 보여 준다
    const draft = draftsRef.current[dateKey];
    // 물: 그날 값을 불러오기 전에는 버튼·입력을 잠근다
    setWaterReady(false);
    waterRef.current = null;
    // 아직 저장이 끝나지 않은 물이 있으면 그 값, 아니면 저장된 값
    const waterOf = (date, record) =>
      unsavedWaterRef.current.has(date) ? unsavedWaterRef.current.get(date) : record?.waterL ?? null;

    let active = true; // 빠르게 날짜를 넘길 때, 늦게 도착한 예전 날짜 결과는 무시하기 위함
    if (draft) {
      delete draftsRef.current[dateKey];
      setForm(draft);
      dirtyRef.current = true;
      // loadedRef 는 false 그대로: 또 다른 날짜로 가면 자동 저장하지 않고 다시 남겨 둔다
      setStatus('idle');
      setNotice({ text: '저장하지 못했던 입력이 남아 있어요. 저장을 눌러 주세요.', error: true });
      // 물은 따로 바로 저장되므로 물만 불러온다 (다른 칸은 남겨 둔 입력 그대로)
      loadDailyRecord(dateKey)
        .then((record) => {
          if (!active) return;
          setWaterValue(waterOf(dateKey, record));
          setWaterReady(true);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }

    setForm(EMPTY_FORM);
    setStatus('loading');
    loadDailyRecord(dateKey)
      .then((record) => {
        if (!active) return;
        loadedRef.current = true;
        dirtyRef.current = false; // 불러온 기록으로 입력칸을 새로 채움
        const water = waterOf(dateKey, record);
        waterRef.current = water;
        setForm({ ...(record ? recordToForm(record) : EMPTY_FORM), water: toText(water) });
        setWaterReady(true);
        setStatus(record ? 'loaded' : 'idle');
      })
      .catch(() => {
        if (active) setStatus('load-error');
      });
    return () => {
      active = false;
    };
  }, [dateKey]);

  // 입력칸 하나를 바꾼다. 무언가 바뀌면 "저장됨" 표시는 지운다.
  function update(changes) {
    dirtyRef.current = true;
    editCountRef.current += 1;
    setForm((prev) => ({ ...prev, ...changes }));
    setStatus((prev) => (prev === 'loading' || prev === 'saving' ? prev : 'idle'));
  }

  function updateSideEffect(key, value) {
    dirtyRef.current = true;
    editCountRef.current += 1;
    setForm((prev) => ({ ...prev, sideEffects: { ...prev.sideEffects, [key]: value } }));
    setStatus((prev) => (prev === 'loading' || prev === 'saving' ? prev : 'idle'));
  }

  async function handleSave() {
    // 저장 중에 날짜가 바뀌어도 누른 때의 날짜·내용으로 저장한다
    const saveDate = dateKey;
    const saveForm = form;
    const editCount = editCountRef.current;
    dirtyRef.current = false;
    setStatus('saving');
    try {
      await saveDailyRecord(saveDate, formToRecord(saveForm));
      if (formDateRef.current === saveDate) {
        // 저장하는 동안 또 입력했으면 "저장됨" 대신 평소 상태
        setStatus(editCountRef.current === editCount ? 'saved' : 'idle');
      }
      refreshTargets(); // 체중이 바뀌었을 수 있으니 목표 다시 계산
      requestReschedule(); // 알림 문구도 최신 기록으로 다시 예약
    } catch (e) {
      if (formDateRef.current === saveDate) {
        dirtyRef.current = true;
        setStatus('save-error');
      } else if (editCountRef.current === editCount) {
        // 이미 다른 날짜로 넘어갔으면: 입력을 남겨 두었다가 그 날짜로 돌아오면 다시 보여 준다
        draftsRef.current[saveDate] = saveForm;
        setNotice({
          text: `${formatDayWithWeekday(saveDate)} 기록을 저장하지 못했어요. 그 날짜로 가면 입력이 남아 있으니 다시 저장해 주세요.`,
          error: true,
        });
      }
    }
  }

  const isToday = dateKey === today;
  const showInjectionDay =
    isGlp1 && isToday && isInjectionDay(profile?.injectionBaseDate, profile?.injectionIntervalDays, today);
  const isBusy = status === 'loading' || status === 'saving';
  const showSafety = isGlp1 && SIDE_EFFECTS.some((s) => form.sideEffects[s.key] === 3);
  // 접힌 줄에 보여 줄 이미 입력한 증상 (0 보다 큰 것만): "피로 2 · 메스꺼움 1"
  const symptomSummary = SIDE_EFFECTS.filter((s) => form.sideEffects[s.key] > 0)
    .map((s) => `${s.label} ${form.sideEffects[s.key]}`)
    .join(' · ');

  const statusText = {
    loading: '불러오는 중…',
    loaded: '저장된 기록을 불러왔어요',
    saved: '저장됨 ✓',
    'save-error': '저장하지 못했어요. 다시 눌러 주세요.',
    'load-error': '기록을 불러오지 못했어요.',
  }[status];

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* 1. 날짜 (식사 · 운동 탭과 같이 움직임) */}
        <DateNav dateKey={dateKey} onChange={setDateKey} />
        {notice ? (
          <Text style={[styles.notice, notice.error && styles.statusError]}>{notice.text}</Text>
        ) : null}

        {/* 디자인 2단계 (28일차): 남은 칼로리 원 + 탄단지 막대 + 작은 카드 (체중·물·다음 주사 또는 단백질) */}
        <TodaySummary
          targets={targets}
          loading={targetsLoading}
          eaten={hasMeals ? dayMeals : null}
          weightKg={toNumber(form.weight)}
          waterL={toNumber(form.water)}
          waterGoalMl={waterGoalMl}
          injection={
            isGlp1 && profile?.injectionBaseDate
              ? nextInjectionDate(profile.injectionBaseDate, profile.injectionIntervalDays, today)
              : null
          }
        />

        {/* AI 코치 한마디 (오늘만) — 시안처럼 요약 바로 아래로 옮김 */}
        {isToday ? <CoachCard dateKey={dateKey} profile={profile} targets={targets} /> : null}

        {/* 주사 예정일 안내 (GLP-1 모드 + 오늘이 예정일일 때만) */}
        {showInjectionDay ? (
          <View style={styles.injectionBox}>
            <Text style={styles.injectionText}>💉 오늘은 주사 맞는 날이에요</Text>
          </View>
        ) : null}

        {/* 디자인 3단계 (29일차): 입력 칸을 작게 묶음. 단백질은 위 요약 막대에 있어서 칸을 뺌 */}
        <Text style={styles.sectionTitle}>오늘 입력</Text>

        {/* 몸 상태: 체중 · 수면 · 식욕 (아래 저장 버튼으로 저장) */}
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>체중</Text>
            <TextInput
              style={styles.smallInput}
              value={form.weight}
              onChangeText={(t) => update({ weight: cleanNumber(t, 1) })}
              onBlur={() => {
                const n = toNumber(form.weight);
                if (n !== null) update({ weight: n.toFixed(1) });
              }}
              keyboardType="decimal-pad"
              placeholder="72.4"
              placeholderTextColor="#B8BEC7" /* 예시 글자는 연하게 (적은 값으로 보이지 않게) */
              accessibilityLabel="체중 킬로그램"
            />
            <Text style={styles.unit}>kg</Text>
          </View>
          <View style={[styles.row, styles.rowBorder]}>
            <Text style={styles.rowLabel}>수면</Text>
            <TextInput
              style={styles.smallInput}
              value={form.sleep}
              onChangeText={(t) => update({ sleep: cleanNumber(t, 1) })}
              keyboardType="decimal-pad"
              placeholder="7.5"
              placeholderTextColor="#B8BEC7"
              accessibilityLabel="수면 시간"
            />
            <Text style={styles.unit}>시간</Text>
          </View>
          <View style={[styles.rowBorder, styles.appetiteBox]}>
            <View style={styles.appetiteHead}>
              <Text style={styles.rowLabel}>식욕</Text>
              <Text style={styles.rowHint}>1 배고프지 않음 ~ 10 매우 배고픔</Text>
            </View>
            <ScoreButtons
              values={ONE_TO_TEN}
              columns={10}
              small
              selected={form.appetite}
              onSelect={(v) => update({ appetite: v })}
            />
          </View>
        </View>

        {/* 불편한 증상 (GLP-1 모드만). 평소에는 한 줄로 접혀 있고 누르면 펼쳐짐 */}
        {isGlp1 ? (
          <View style={styles.card}>
            <Pressable
              onPress={() => setSymptomsOpen((v) => !v)}
              style={styles.symptomToggle}
              accessibilityRole="button"
              accessibilityState={{ expanded: symptomsOpen }}
            >
              <View style={styles.flex}>
                <Text style={styles.cardTitle}>불편한 증상</Text>
                <Text style={symptomSummary ? styles.symptomSummary : styles.rowHint}>
                  {symptomSummary || '있으면 눌러서 적어 주세요'}
                </Text>
              </View>
              <Text style={styles.symptomArrow}>{symptomsOpen ? '접기 ▲' : '열기 ▼'}</Text>
            </Pressable>
            {symptomsOpen ? (
              <>
                <Text style={styles.symptomHint}>0 없음 · 1 약간 · 2 불편함 · 3 일상에 지장</Text>
                {SIDE_EFFECTS.map((s) => (
                  <View key={s.key} style={styles.sideRow}>
                    <Text style={styles.sideLabel}>{s.label}</Text>
                    <View style={styles.flex}>
                      <ScoreButtons
                        values={ZERO_TO_THREE}
                        selected={form.sideEffects[s.key]}
                        onSelect={(v) => updateSideEffect(s.key, v)}
                        highlightValue={3}
                      />
                    </View>
                  </View>
                ))}
              </>
            ) : null}
            {showSafety ? (
              <View style={styles.safetyBox} accessibilityRole="alert">
                <Text style={styles.safetyText}>{SAFETY_MESSAGE}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* 물: 버튼을 누르거나 입력하면 바로 자동 저장 (그날 물 칸만. 저장 버튼과 상관없음) */}
        <View style={styles.card}>
          <View style={styles.waterHead}>
            <Text style={styles.cardTitle}>물</Text>
            <Text style={styles.waterGoalText}>
              {formatLiters(toNumber(form.water))}
              <Text style={styles.waterGoalSub}>
                {waterGoalMl !== null ? ` / 최소 ${(waterGoalMl / 1000).toFixed(1)}L` : ' L'}
              </Text>
            </Text>
          </View>
          {waterGoalMl !== null ? (
            <View style={styles.waterBar}>
              <ProgressBar value={toNumber(form.water) ?? 0} max={waterGoalMl / 1000} />
            </View>
          ) : null}
          <View style={styles.waterButtons}>
            {WATER_BUTTONS.map((b) => (
              <Pressable
                key={b.ml}
                onPress={() => addWater(b.ml)}
                disabled={!waterReady}
                style={({ pressed }) => [
                  styles.waterButton,
                  pressed && styles.saveButtonPressed,
                  !waterReady && styles.saveButtonDisabled,
                ]}
                accessibilityRole="button"
                accessibilityLabel={b.a11y}
              >
                <Text style={styles.waterButtonText}>{b.label}</Text>
              </Pressable>
            ))}
            <TextInput
              style={[styles.waterInput, !waterReady && styles.inputDisabled]}
              value={form.water}
              onChangeText={typeWater}
              onBlur={flushTypedWater}
              editable={waterReady}
              keyboardType="decimal-pad"
              placeholder="L"
              placeholderTextColor="#B8BEC7"
              accessibilityLabel="물 리터 직접 입력"
            />
          </View>
          {waterStatus?.date === dateKey && waterStatus.state === 'error' ? (
            <Pressable onPress={retryWater} accessibilityRole="button">
              <Text style={[styles.waterStatus, styles.statusError]}>
                물 기록을 저장하지 못했어요. 눌러서 다시 저장
              </Text>
            </Pressable>
          ) : (
            <Text style={styles.waterStatus}>
              {waterStatus?.date === dateKey
                ? waterStatus.state === 'saving'
                  ? '저장 중…'
                  : '저장됨 ✓'
                : waterGoalMl !== null
                  ? '나눠서 마셔요 · 누르면 바로 저장'
                  : '누르면 바로 저장돼요'}
            </Text>
          )}
        </View>

        {/* 영양제 (26일차): 누르면 바로 체크·저장 (아래 저장 버튼과 상관없음) */}
        {FEATURES.supplements ? <SupplementCard dateKey={dateKey} /> : null}

        {/* 메모 */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>메모</Text>
          <TextInput
            style={styles.memo}
            value={form.memo}
            onChangeText={(t) => update({ memo: t })}
            multiline
            placeholder="자유롭게 적어 주세요"
            placeholderTextColor={colors.subText}
          />
        </View>

        {/* 저장 (체중·수면·식욕·증상·메모) */}
        <Pressable
          onPress={handleSave}
          disabled={isBusy}
          style={({ pressed }) => [
            styles.saveButton,
            pressed && styles.saveButtonPressed,
            isBusy && styles.saveButtonDisabled,
          ]}
          accessibilityRole="button"
        >
          <Text style={styles.saveText}>{status === 'saving' ? '저장 중…' : '저장'}</Text>
        </Pressable>
        <Text
          style={[
            styles.statusText,
            status === 'saved' && styles.statusSaved,
            (status === 'save-error' || status === 'load-error') && styles.statusError,
          ]}
        >
          {statusText ?? ' '}
        </Text>
        {/* AI 코치 한마디 (오늘 날짜에서만) */}

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, paddingBottom: 40, backgroundColor: colors.background, flexGrow: 1 },

  notice: { marginTop: -4, marginBottom: 12, fontSize: 15, color: colors.primary, textAlign: 'center' },

  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { marginTop: 8, marginBottom: 8, marginLeft: 4, fontSize: 17, fontWeight: '800', color: colors.text },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginBottom: 12 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowLabel: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  rowHint: { fontSize: 13, color: colors.subText },
  smallInput: {
    width: 110,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.background,
    paddingHorizontal: 12,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'right',
    color: colors.text,
  },
  appetiteBox: { paddingTop: 12, gap: 10 },
  appetiteHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  waterHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  waterGoalSub: { fontSize: 14, fontWeight: '500', color: colors.subText },
  waterBar: { marginTop: 10 },
  waterInput: {
    width: 64,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.background,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
  },
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 20,
    color: colors.text,
    backgroundColor: '#fff',
  },
  centerText: { textAlign: 'center' },
  unit: { fontSize: 15, color: colors.subText, minWidth: 30 },
  mealHint: { marginTop: 8, fontSize: 14, color: colors.subText },
  proteinValue: { fontSize: 20, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },

  inputDisabled: { opacity: 0.5 },
  waterGoal: { marginBottom: 12, gap: 8 },
  waterGoalText: { fontSize: 20, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  waterButtons: { marginTop: 12, flexDirection: 'row', gap: 8, alignItems: 'center' },
  waterButton: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waterButtonText: { fontSize: 15, fontWeight: '700', color: colors.primary },
  waterStatus: { marginTop: 8, fontSize: 13, color: colors.subText },
  waterNote: { marginTop: 8, fontSize: 13, lineHeight: 19, color: colors.subText },

  sideRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  sideLabel: { width: 76, fontSize: 17, fontWeight: '600', color: colors.text },

  symptomCard: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 12 },
  symptomToggle: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 },
  symptomTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  symptomSummary: { marginTop: 2, fontSize: 14, color: colors.primary, fontWeight: '600' },
  symptomArrow: { fontSize: 15, color: colors.subText },
  symptomHint: { marginTop: 12, marginBottom: 8, fontSize: 14, color: colors.subText },

  safetyBox: {
    marginTop: 10,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.warningBorder,
    backgroundColor: colors.warningBg,
  },
  safetyText: { fontSize: 16, lineHeight: 24, color: colors.warningText },

  injectionBox: { marginBottom: 12, padding: 14, borderRadius: 12, backgroundColor: colors.primaryLight },
  injectionText: { fontSize: 17, fontWeight: '700', color: colors.primary, textAlign: 'center' },

  memo: {
    marginTop: 8,
    minHeight: 72,
    borderRadius: 12,
    backgroundColor: colors.background,
    padding: 12,
    textAlignVertical: 'top',
    fontSize: 16,
    color: colors.text,
  },

  saveButton: {
    marginTop: 4,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonPressed: { opacity: 0.85 },
  saveButtonDisabled: { opacity: 0.5 },
  saveText: { fontSize: 18, fontWeight: '700', color: '#fff' },
  statusText: { marginTop: 8, textAlign: 'center', fontSize: 14, color: colors.subText },
  statusSaved: { color: colors.primary, fontWeight: '700' },
  statusError: { color: '#C62828', fontWeight: '600' },
});
