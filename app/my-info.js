import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { reloadAppAsync } from 'expo';
import { useHeaderHeight } from 'expo-router/react-navigation';

import NotificationSettings from '../components/notification-settings';
import InjectionFields from '../components/profile/injection-fields';
import ProfileField from '../components/profile/profile-field';
import TargetsSummary from '../components/profile/targets-summary';
import SaveStatus from '../components/save-status';
import { ACCENTS, colors, currentAccent, saveAccent } from '../constants/theme';
import { useAuth } from '../lib/auth';
import { formatKoreanDate, isDateKey, todayKey } from '../lib/date';
import { countHave, TOTAL_EQUIPMENT } from '../lib/gym-equipment';
import { isValidInterval, lastPassedInjectionDate, nextInjectionDate, withPastPeriod } from '../lib/injection-schedule';
import { targetsForProfile } from '../lib/nutrition-targets';
import { formatNumber, toNumber } from '../lib/number-input';
import { waterGoalForTargets } from '../lib/water-goal';
import {
  rescheduleInjectionReminders,
  rescheduleNotifications,
  rescheduleWaterReminders,
} from '../lib/notifications';
import { useProfile } from '../lib/profile';
import {
  formToProfile,
  PROFILE_FIELD_ORDER,
  profileToForm,
  validateInjectionFields,
  validateProfile,
  validateProfileField,
} from '../lib/profile-form';
import { loadLatestWeight } from '../lib/storage';
import { supabase } from '../lib/supabase';
import { useAutoSave, useSaveBeforeLeave } from '../lib/use-auto-save';

// "내 정보" 화면: 리포트 탭 오른쪽 위 버튼으로 연다.
// 프로필 수정 + 모드 변경 + 알림 설정 + 로그아웃.
// 자동 저장 (19일차): 저장 버튼 없음. lib/use-auto-save.js
//   선택 버튼(성별·활동량·모드·약·한식 비중·유제품·운동 설정·루틴 스타일)은 누르는 순간 저장
//   글자·숫자 칸(닉네임·출생연도·키·체중·목표 체중·주기)은 입력 멈추고 1초 뒤 저장
//   마지막 맞은 날은 달력에서 누르는 순간 저장 (더 나중 날짜면 먼저 물어봄)
//   주사 주기 (21일차): GLP-1 모드일 때만 보임. 저장되면 주사 알림만 다시 예약
//   지난 주기 (22일차): 마지막 맞은 날을 바꿔도 지난 💉 날짜가 리포트에 남게
//     - 마지막 맞은 날을 더 나중 날짜로 (달력에서 누르거나 "오늘") → 새로 맞았어요 / 날짜를 잘못 적었어요 / 취소
//       새로 맞았어요: 지금 주기를 지난 주기에 넣고 새 날짜로. 잘못 적었어요: 날짜만. 취소: 원래 날짜로
//       더 이전 날짜 · 처음 입력: 묻지 않고 날짜만. 고를 때까지는 원래 날짜로 저장해 둔다
//     - 주기는 칸 입력을 마쳤을 때 한 번만 처리 (입력 도중에는 원래 주기로 저장해 둔다)
//       어제까지 지나간 예정일이 있으면 예전 주기를 지난 주기에 넣고, 가장 최근 예정일을 새 마지막 맞은 날로
//     - 마지막 맞은 날·주기·지난 주기는 한 번에 저장 (lib/storage 의 saveProfile). 지난 주기는 지우지 않는다
//   물 섭취량 안내: 켜기/끄기 누르는 순간 저장. 저장되면 물 알림만 다시 예약 (끄면 취소)
//   범위를 벗어나거나 빈 칸은 저장하지 않고 칸 아래에 안내 (그 칸만 빼고 나머지는 저장)
//   내 헬스장 기구 (22일차): 운동 장소가 헬스장일 때만 장소 아래에 줄 → 누르면 app/gym-equipment.js
//     (그 화면이 따로 저장. 이 화면의 자동 저장과 상관없음)
//   알림 설정은 이 기기에 바로 저장하고 알림을 바로 다시 예약 (components/notification-settings)
// 처음 가입 때 온보딩 화면은 지금처럼 "완료" 버튼 (이 화면과 상관없음)
// 화면 정리 (23일차): 항목을 묶음 5개(내 몸 정보·관리 방식·식단·운동·알림)로 나누고 접기·펼치기.
//   처음엔 모두 접힘. 접힌 묶음은 지금 값을 한 줄로 보여 줌. 맨 위 목표 카드도 누르면 자세히.
//   안내(틀린 값)가 있는 묶음은 접지 않고 펼쳐 둔다.

const GROUPS = [
  { key: 'body', title: '내 몸 정보', icon: 'human', fields: ['nickname', 'sex', 'birthYear', 'heightCm', 'startWeightKg', 'goalWeightKg', 'activityLevel'] },
  { key: 'mode', title: '관리 방식', icon: 'needle', fields: ['mode', 'injection'] },
  { key: 'meal', title: '식단', icon: 'food-apple', fields: ['koreanPref', 'dairyPref', 'waterGuide'] },
  { key: 'workout', title: '운동', icon: 'dumbbell', fields: ['workoutPlace', 'workoutLevel', 'workoutDays', 'workoutMinutes', 'workoutSplit', 'routineStyle'] },
];

const SECTIONS = [
  { key: 'nickname', title: '닉네임' },
  { key: 'sex', title: '성별' },
  { key: 'birthYear', title: '출생연도' },
  { key: 'heightCm', title: '키' },
  { key: 'startWeightKg', title: '시작 체중' },
  { key: 'goalWeightKg', title: '목표 체중' },
  { key: 'activityLevel', title: '활동량' },
  { key: 'mode', title: '관리 방식 (모드)', hint: '모드를 바꿔도 예전에 저장한 기록은 지워지지 않아요.' },
  { key: 'injection', title: '주사 주기', hint: '의료진과 정한 주기를 입력하세요', glp1Only: true },
  {
    key: 'waterGuide',
    title: '물 섭취량 안내',
    hint: '심장·신장 질환 등으로 수분 제한을 안내받았다면 끄고 의료진이 정한 양을 따르세요.',
  },
  { key: 'koreanPref', title: '한식 비중', hint: '식단 추천에서 한식을 얼마나 자주 보여 줄지 정해요. (간식은 상관없음)' },
  { key: 'dairyPref', title: '유제품', hint: '우유 빼기면 우유 대신 무가당 두유로 추천해요. 유제품 모두 빼기면 요거트·치즈·유청 단백질도 빼요.' },
  { key: 'workoutPlace', title: '운동 장소', hint: '운동 탭의 추천 루틴에 쓰여요.' },
  { key: 'workoutLevel', title: '운동 레벨' },
  { key: 'workoutDays', title: '주 운동 횟수' },
  { key: 'workoutMinutes', title: '하루 운동 시간', hint: '정하면 그 시간에 맞게 종목 수를 맞춰요. 마무리 유산소(선택)는 빼고 계산해요.' },
  { key: 'workoutSplit', title: '분할', hint: '운동 탭에서 오늘 할 부위를 바꿀 수 있어요. 쉬는 날이 있어도 순서는 마지막으로 한 부위 다음부터예요.' },
  { key: 'routineStyle', title: '루틴 스타일', hint: '자동이면 성별이 여성일 때 하체·둔근 위주 여성 루틴을 추천해요.' },
];

// 입력 멈추고 1초 뒤 저장하는 글자·숫자 칸 (그 밖은 누르는 순간 저장)
const TEXT_KEYS = new Set([
  'nickname',
  'birthYear',
  'heightCm',
  'startWeightKg',
  'goalWeightKg',
  'glp1StartDate',
  'injectionIntervalDays', // 마지막 맞은 날은 달력으로 고름 (22일차) → 누르는 순간 저장

]);
const INJECTION_KEYS = ['injectionBaseDate', 'injectionIntervalDays', 'injectionPeriods'];

// 저장 못 한 설정 이름 (DB 에 칸이 아직 없을 때)
const FIELD_LABELS = {
  koreanPref: '한식 비중',
  dairyPref: '유제품',
  workoutPlace: '운동 장소',
  workoutLevel: '운동 레벨',
  workoutDays: '주 운동 횟수',
  workoutSplit: '분할',
  workoutCustomSplit: '나만의 분할',
  workoutMinutes: '하루 운동 시간',
  routineStyle: '루틴 스타일',
  injectionBaseDate: '마지막 맞은 날',
  injectionIntervalDays: '주사 주기',
  injectionPeriods: '지난 주사 기록',
  waterGuide: '물 섭취량 안내',
};

const SECTION_BY_KEY = Object.fromEntries(SECTIONS.map((s) => [s.key, s]));

// 날짜 키 → "12/14"
const shortDate = (key) => (key ? `${Number(key.slice(5, 7))}/${Number(key.slice(8, 10))}` : '');
const join = (parts) => parts.filter(Boolean).join(' · ');

// 접힌 묶음에 보이는 지금 값 한 줄
function summaryOf(groupKey, form, waterMl) {
  if (groupKey === 'body') {
    const weights =
      form.startWeightKg || form.goalWeightKg ? `${form.startWeightKg || '-'}kg → ${form.goalWeightKg || '-'}kg` : '';
    return join([
      form.nickname,
      form.heightCm ? `${form.heightCm}cm` : '',
      weights,
      form.activityLevel ? `활동 ${form.activityLevel}` : '',
    ]);
  }
  if (groupKey === 'mode') {
    if (form.mode !== 'GLP-1') return form.mode ?? '';
    const days = toNumber(form.injectionIntervalDays);
    const next = nextInjectionDate(form.injectionBaseDate, days, todayKey());
    return join([form.glp1Drug ?? 'GLP-1', isValidInterval(days) ? `${days}일마다` : '', next ? `다음 💉 ${shortDate(next)}` : '']);
  }
  if (groupKey === 'meal') {
    const water = form.waterGuide === false ? '물 안내 끔' : waterMl ? `물 ${formatNumber(waterMl / 1000, 1)}L` : '';
    return join([`한식 ${form.koreanPref ?? '보통'}`, form.dairyPref ?? '우유 빼기', water]);
  }
  if (groupKey === 'workout') {
    const style = form.routineStyle && form.routineStyle !== '자동' ? `${form.routineStyle} 루틴` : '';
    const split = form.workoutSplit && form.workoutSplit !== '자동' ? form.workoutSplit : '';
    const mins = form.workoutMinutes ? `${form.workoutMinutes}분` : '';
    return join([form.workoutPlace ?? '헬스장', form.workoutLevel ?? '초급', split, `주 ${form.workoutDays ?? 3}회`, mins, style]);
  }
  return '';
}

// 접기·펼치기 묶음 카드
function Group({ title, icon, summary, open, onToggle, warn, children }) {
  return (
    <View style={styles.group}>
      <Pressable
        onPress={onToggle}
        style={({ pressed }) => [styles.groupHeader, pressed && styles.groupHeaderPressed]}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}${summary ? `, ${summary}` : ''}`}
      >
        <View style={styles.groupIcon}>
          <MaterialCommunityIcons name={icon} size={20} color={colors.primary} />
        </View>
        <View style={styles.groupTitleBox}>
          <Text style={styles.groupTitle}>{title}</Text>
          {!open && (summary || warn) ? (
            <Text style={[styles.groupSummary, warn && styles.groupWarn]} numberOfLines={2}>
              {warn ? '확인이 필요한 칸이 있어요' : summary}
            </Text>
          ) : null}
        </View>
        <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={22} color="#B8BEC7" />
      </Pressable>
      {open ? <View style={styles.groupBody}>{children}</View> : null}
    </View>
  );
}

// 묶음 안의 항목 하나 (제목·설명·입력칸, 위에 가는 줄)
function Field({ title, hint, first, children }) {
  return (
    <View style={[styles.field, first && styles.fieldFirst]}>
      <Text style={styles.fieldTitle}>{title}</Text>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      <View style={styles.fieldBody}>{children}</View>
    </View>
  );
}

// 칸마다 문제 확인 → { 칸 key: 안내 문구 } (약 이름·시작일 문제는 'mode' 칸 아래에)
function fieldErrorsOf(form) {
  const errors = {};
  for (const key of PROFILE_FIELD_ORDER) {
    const message = validateProfileField(key, form);
    if (message) errors[key] = message;
  }
  // 주사 주기는 GLP-1 모드일 때만 확인 (다른 모드에서는 안 보이고 저장도 안 함)
  if (form.mode === 'GLP-1') {
    const message = validateInjectionFields(form);
    if (message) errors.injection = message;
  }
  return errors;
}

// 문제가 있는 칸은 마지막으로 저장된 값으로 바꾼 입력 (나머지 바뀐 값만 저장하려고)
function withSavedValues(form, savedForm, errors) {
  const merged = { ...form };
  for (const key of Object.keys(errors)) {
    if (key === 'mode') {
      merged.mode = savedForm.mode;
      merged.glp1Drug = savedForm.glp1Drug;
      merged.glp1StartDate = savedForm.glp1StartDate;
    } else if (key === 'injection') {
      for (const k of INJECTION_KEYS) merged[k] = savedForm[k];
    } else {
      merged[key] = savedForm[key];
    }
  }
  // GLP-1 모드가 아니면 주사 주기는 저장된 값 그대로 (화면에 안 보이는 칸이 바뀌지 않게)
  if (merged.mode !== 'GLP-1') {
    for (const k of INJECTION_KEYS) merged[k] = savedForm[k];
  }
  return merged;
}

export default function MyInfoScreen() {
  const { session } = useAuth();
  const { profile, save } = useProfile();
  const headerHeight = useHeaderHeight();

  const [form, setForm] = useState(() => profileToForm(profile));
  const formRef = useRef(form);
  const savedRef = useRef(profile); // 마지막으로 저장된 프로필
  const [fieldErrors, setFieldErrors] = useState({}); // 저장하지 않은 칸 → 안내 (입력 멈춘 뒤 보임)
  const [message, setMessage] = useState(''); // DB 칸이 아직 없어 저장 못 한 설정 안내
  const [latest, setLatest] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);
  // 위쪽 저장 상태: 프로필(자동 저장)과 알림 설정 중 마지막으로 바꾼 쪽
  const [lastSource, setLastSource] = useState('profile');
  const [notifStatus, setNotifStatus] = useState(null);
  const [openGroups, setOpenGroups] = useState({}); // 펼친 묶음 (처음엔 모두 접힘)

  useEffect(() => {
    loadLatestWeight()
      .then(setLatest)
      .catch(() => setLatest(null));
  }, []);

  // 목표 칼로리·단백질: 저장된 정보로 계산 → 저장되면 바로 다시 계산되어 보임
  const targets = useMemo(
    () => targetsForProfile(profile, latest, new Date().getFullYear()),
    [profile, latest]
  );
  const waterMl = waterGoalForTargets(targets);

  // ───── 자동 저장 ─────
  async function persist(f) {
    const errors = fieldErrorsOf(f);
    setFieldErrors(errors);
    const savedForm = profileToForm(savedRef.current);
    const merged = withSavedValues(f, savedForm, errors);
    if (validateProfile(merged)) return { skipped: '안내가 있는 칸을 고치면 저장돼요' };
    const next = formToProfile(merged);
    // 바뀐 게 없으면 (예: 틀린 칸만 고치는 중) 보내지 않음
    if (JSON.stringify(next) === JSON.stringify(formToProfile(savedForm))) {
      return Object.keys(errors).length ? { skipped: '안내가 있는 칸은 저장되지 않았어요' } : null;
    }
    const saved = await save(next);
    savedRef.current = saved;
    if (saved.unsavedFields?.length) {
      // DB 에 칸이 아직 없음 (supabase/sql 의 SQL 실행 전) → 그 칸만 빼고 저장됨
      const names = saved.unsavedFields.map((k) => FIELD_LABELS[k] ?? k).join('·');
      setMessage(`${names}은(는) 아직 저장되지 않았어요. (서버 준비 중) 나머지는 저장됐어요.`);
    } else {
      setMessage('');
    }
    rescheduleNotifications().catch(() => {}); // 목표 숫자가 바뀌었을 수 있으니 알림 문구 바로 다시 예약
    // 모드·주사 주기가 바뀌었을 수 있으니 주사 알림만 방금 저장한 값으로 다시 예약
    // (화면을 나가는 중에 저장이 끝나도 여기까지 실행됨: lib/use-auto-save 가 나가기 전·닫힐 때 남은 변경을 보냄)
    rescheduleInjectionReminders(saved).catch(() => {});
    // 물 섭취량 안내를 켜고 껐을 수 있으니 물 알림만 방금 저장한 값으로 다시 예약 (끄면 물 알림 취소)
    rescheduleWaterReminders(saved).catch(() => {});
    return Object.keys(errors).length ? { skipped: '안내가 있는 칸은 저장되지 않았어요' } : null;
  }
  const autoSave = useAutoSave(persist, { delay: 1000 });
  useSaveBeforeLeave(autoSave); // 나갈 때 남은 변경 저장

  // 주사 주기의 확정된 값: 마지막 맞은 날은 날짜를 끝까지 입력했을 때, 주기는 칸 입력을 마쳤을 때 바뀐다
  const injRef = useRef({ base: form.injectionBaseDate, interval: form.injectionIntervalDays });
  const intervalTypingRef = useRef(false); // 주기 칸 입력 중 (아직 처리 안 함)

  function update(changes) {
    if ('injectionIntervalDays' in changes) intervalTypingRef.current = true;
    if ('injectionBaseDate' in changes) {
      const date = changes.injectionBaseDate.trim();
      const prev = injRef.current.base;
      if (isDateKey(date) && date <= todayKey()) {
        // 더 나중 날짜 → 물어봄. 더 이전 날짜 · 처음 입력 → 날짜만
        if (isDateKey(prev) && date > prev) {
          askLaterBaseDate(changes, date, prev);
          return;
        }
        injRef.current = { ...injRef.current, base: date };
      }
    }
    apply(changes);
  }

  // 마지막 맞은 날을 더 나중 날짜로: 입력한 날짜는 보이게 하고, 고를 때까지 저장은 원래 날짜로
  function askLaterBaseDate(changes, date, prev) {
    apply(changes, { holdBase: true });
    const choose = (next) => {
      injRef.current = { ...injRef.current, base: next.injectionBaseDate };
      apply(next, { immediate: true });
    };
    Alert.alert(
      '마지막 맞은 날을 바꿀까요?',
      `${formatKoreanDate(prev)} → ${formatKoreanDate(date)}`,
      [
        {
          text: '새로 맞았어요',
          // 지금까지의 시작일·주기를 지난 주기에 넣고 새 날짜로 (같이 저장)
          onPress: () =>
            choose({
              injectionBaseDate: date,
              injectionPeriods: withPastPeriod(
                formRef.current.injectionPeriods,
                prev,
                toNumber(injRef.current.interval)
              ),
            }),
        },
        { text: '날짜를 잘못 적었어요', onPress: () => choose({ injectionBaseDate: date }) },
        { text: '취소', style: 'cancel', onPress: () => choose({ injectionBaseDate: prev }) },
      ],
      { cancelable: false }
    );
  }

  // 주기 칸 입력을 마쳤을 때 한 번만: 어제까지 지나간 예정일이 있으면 예전 주기를 지난 주기에 넣고
  // 가장 최근에 지나간 예정일을 새 마지막 맞은 날로. 없으면 주기만
  function finishInterval() {
    if (!intervalTypingRef.current) return;
    intervalTypingRef.current = false;
    const f = formRef.current;
    const typed = toNumber(f.injectionIntervalDays);
    const prevInterval = toNumber(injRef.current.interval);
    // 틀린 숫자는 그대로 저장 시도 → 칸 아래 안내 (저장 안 됨). 같은 숫자면 바뀐 것 없음
    if (!isValidInterval(typed) || typed === prevInterval) {
      apply({}, { immediate: true });
      return;
    }
    const base = injRef.current.base;
    const passed = lastPassedInjectionDate(base, prevInterval, todayKey());
    const changes = { injectionIntervalDays: f.injectionIntervalDays };
    if (passed) {
      changes.injectionPeriods = withPastPeriod(f.injectionPeriods, base, prevInterval);
      changes.injectionBaseDate = passed;
    }
    injRef.current = { base: passed ?? base, interval: f.injectionIntervalDays };
    apply(changes, { immediate: true });
  }
  // 주기 칸을 입력하던 중에 화면이 닫혀도 한 번 처리
  const finishIntervalRef = useRef(finishInterval);
  finishIntervalRef.current = finishInterval;
  useEffect(() => () => finishIntervalRef.current(), []);

  // 입력 반영 + 자동 저장 예약
  //   주기 입력 중이면 확정된 주기로, holdBase 면 확정된 마지막 맞은 날로 저장 (입력 도중 값으로 저장하지 않게)
  function apply(changes, { immediate, holdBase = false } = {}) {
    const next = { ...formRef.current, ...changes };
    formRef.current = next;
    setForm(next);
    setLastSource('profile');
    // 고친 칸의 안내는 입력하는 동안 지움 (입력 멈추고 저장할 때 다시 확인)
    setFieldErrors((prev) => {
      const keys = Object.keys(changes).map((k) =>
        k === 'glp1Drug' || k === 'glp1StartDate' ? 'mode' : INJECTION_KEYS.includes(k) ? 'injection' : k
      );
      if (!keys.some((k) => prev[k])) return prev;
      const copy = { ...prev };
      for (const k of keys) delete copy[k];
      return copy;
    });
    let toSave = next;
    if (intervalTypingRef.current) toSave = { ...toSave, injectionIntervalDays: injRef.current.interval };
    if (holdBase) toSave = { ...toSave, injectionBaseDate: injRef.current.base };
    autoSave.schedule(toSave, {
      immediate: immediate ?? !Object.keys(changes).some((k) => TEXT_KEYS.has(k)),
    });
  }

  function handleNotifStatus(s) {
    setNotifStatus(s);
    if (s) setLastSource('notif');
  }

  // 위쪽 표시: 저장 안 된 프로필 변경이 있으면 그것, 아니면 마지막으로 바꾼 쪽
  const shownStatus =
    autoSave.dirty || lastSource === 'profile' ? autoSave.status : notifStatus ?? autoSave.status;

  // 로그아웃하면 app/_layout.js 가 알아서 로그인 화면으로 넘긴다. (남은 변경은 먼저 저장)
  async function handleLogout() {
    setLoggingOut(true);
    finishInterval(); // 주기 칸 입력 중이었으면 먼저 처리
    await autoSave.flush();
    const { error } = await supabase.auth.signOut();
    if (error) {
      setLoggingOut(false);
      Alert.alert('로그아웃하지 못했어요', '인터넷 연결을 확인하고 다시 시도해 주세요.');
    }
  }

  // 묶음 접기·펼치기. 관리 방식을 접을 때 주기 칸을 입력하던 중이면 먼저 처리
  function toggleGroup(key) {
    if (key === 'mode' && openGroups.mode) finishInterval();
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  // 앱 색 (27일차): 고르면 저장하고 앱을 다시 불러와 모든 화면에 적용 (남은 변경은 먼저 저장)
  function chooseAccent(a) {
    if (a.key === currentAccent) return;
    Alert.alert(`${a.label}(으)로 바꿀까요?`, '앱을 한 번 다시 불러와서 모든 화면 색을 바꿔요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '바꾸기',
        onPress: async () => {
          finishInterval();
          await autoSave.flush().catch(() => {});
          saveAccent(a.key);
          reloadAppAsync('앱 색 변경').catch(() => {});
        },
      },
    ]);
  }

  function renderField(key) {
    if (key === 'injection') {
      return (
        <InjectionFields
          baseDate={form.injectionBaseDate}
          intervalDays={form.injectionIntervalDays}
          periods={form.injectionPeriods}
          onChange={update}
          onIntervalDone={finishInterval}
        />
      );
    }
    if (key === 'waterGuide') {
      return (
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>
            {form.waterGuide !== false ? `켜짐${waterMl ? ` · 하루 ${formatNumber(waterMl / 1000, 1)}L` : ''}` : '꺼짐'}
          </Text>
          <Switch
            value={form.waterGuide !== false}
            onValueChange={(v) => update({ waterGuide: v })}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor="#fff"
            accessibilityLabel="물 섭취량 안내"
          />
        </View>
      );
    }
    return <ProfileField fieldKey={key} form={form} onChange={update} />;
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <SaveStatus status={shownStatus} note={autoSave.note} onRetry={autoSave.retry} />

        {message ? (
          <Text style={styles.error} accessibilityRole="alert">
            {message}
          </Text>
        ) : null}

        {/* 목표: 한 줄 → 누르면 자세히 */}
        <Group
          title="목표"
          icon="target"
          summary={
            targets
              ? join([
                  `${formatNumber(targets.targetKcal, 0)} kcal`,
                  `단백질 ${formatNumber(targets.protein.targetG, 0)} g`,
                  form.waterGuide !== false && waterMl ? `물 ${formatNumber(waterMl / 1000, 1)}L` : '',
                ])
              : '프로필을 모두 입력하면 계산돼요'
          }
          open={!!openGroups.targets}
          onToggle={() => toggleGroup('targets')}
        >
          <TargetsSummary targets={targets} />
        </Group>

        {GROUPS.map((g) => {
          const fields = g.fields
            .map((k) => SECTION_BY_KEY[k])
            .filter((s) => s && (!s.glp1Only || form.mode === 'GLP-1'));
          const warn = fields.some((s) => fieldErrors[s.key]);
          return (
            <Group
              key={g.key}
              title={g.title}
              icon={g.icon}
              summary={summaryOf(g.key, form, waterMl)}
              open={!!openGroups[g.key] || warn}
              onToggle={() => toggleGroup(g.key)}
              warn={warn}
            >
              {fields.map((s, i) => (
                <Field key={s.key} title={s.title} hint={s.hint} first={i === 0}>
                  {renderField(s.key)}
                  {s.key === 'workoutPlace' && form.workoutPlace === '헬스장' ? (
                    <Pressable
                      onPress={() => router.push('/gym-equipment')}
                      style={({ pressed }) => [styles.linkRow, pressed && styles.linkRowPressed]}
                      accessibilityRole="button"
                      accessibilityLabel={`내 헬스장 기구, 전체 ${TOTAL_EQUIPMENT}개 중 ${countHave(profile?.gymMissingEquipment)}개 있음`}
                    >
                      <Text style={styles.linkText}>
                        내 헬스장 기구 · 전체 {TOTAL_EQUIPMENT}개 중 {countHave(profile?.gymMissingEquipment)}개 있음
                      </Text>
                      <MaterialCommunityIcons name="chevron-right" size={22} color={colors.subText} />
                    </Pressable>
                  ) : null}
                  {fieldErrors[s.key] ? (
                    <Text style={styles.fieldError} accessibilityRole="alert">
                      {fieldErrors[s.key]}
                    </Text>
                  ) : null}
                </Field>
              ))}
            </Group>
          );
        })}

        {/* 앱 색 (27일차) */}
        <Group
          title="앱 색"
          icon="palette-outline"
          summary={ACCENTS.find((a) => a.key === currentAccent)?.label}
          open={!!openGroups.accent}
          onToggle={() => toggleGroup('accent')}
        >
          <View style={styles.swatchRow}>
            {ACCENTS.map((a) => {
              const on = a.key === currentAccent;
              return (
                <Pressable
                  key={a.key}
                  onPress={() => chooseAccent(a)}
                  style={styles.swatchItem}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`앱 색 ${a.label}`}
                >
                  <View style={[styles.swatch, { backgroundColor: a.primary }, on && styles.swatchOn]}>
                    {on ? <MaterialCommunityIcons name="check" size={26} color="#fff" /> : null}
                  </View>
                  <Text style={[styles.swatchLabel, on && { color: a.primary, fontWeight: '700' }]}>{a.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.fieldHint}>이 휴대폰에만 저장돼요.</Text>
        </Group>

        {/* 알림 설정: 바꾸면 이 기기에 바로 저장하고 바로 다시 예약 */}
        <Group
          title="알림"
          icon="bell-outline"
          summary="알림 켜기·끄기와 시간"
          open={!!openGroups.notif}
          onToggle={() => toggleGroup('notif')}
        >
          <NotificationSettings onSaveStatus={handleNotifStatus} />
        </Group>

        <View style={styles.logoutBox}>
          {session?.user?.email ? <Text style={styles.account}>{session.user.email} 로 로그인됨</Text> : null}
          <Pressable
            onPress={handleLogout}
            disabled={loggingOut}
            style={({ pressed }) => [styles.logout, (pressed || loggingOut) && styles.logoutPressed]}
            accessibilityRole="button"
          >
            <Text style={styles.logoutText}>{loggingOut ? '로그아웃 중…' : '로그아웃'}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, paddingBottom: 48, backgroundColor: colors.background, flexGrow: 1 },
  error: { marginBottom: 12, fontSize: 16, lineHeight: 22, fontWeight: '600', color: '#C62828', textAlign: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  switchLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
  linkRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
  },
  linkRowPressed: { opacity: 0.7 },
  linkText: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.primary },
  fieldError: { marginTop: 6, fontSize: 14, lineHeight: 20, color: '#C62828' },
  // 디자인 (33일차): 둥글기 20 · 동그란 아이콘 · 작은 글자
  group: { backgroundColor: colors.card, borderRadius: 20, marginBottom: 10, overflow: 'hidden' },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 16, paddingVertical: 12 },
  groupHeaderPressed: { backgroundColor: colors.background },
  groupIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupTitleBox: { flex: 1 },
  groupTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  groupSummary: { marginTop: 2, fontSize: 13, lineHeight: 18, color: colors.subText },
  groupWarn: { color: '#C62828', fontWeight: '600' },
  groupBody: { paddingHorizontal: 16, paddingBottom: 16 },
  field: { paddingTop: 14, marginTop: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  fieldFirst: { marginTop: 0 },
  swatchRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8 },
  swatchItem: { alignItems: 'center', gap: 6, minWidth: 60 },
  swatch: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  swatchOn: { borderWidth: 3, borderColor: '#fff', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  swatchLabel: { fontSize: 13, color: '#5F6570' },
  fieldTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  fieldHint: { marginTop: 3, fontSize: 12, lineHeight: 17, color: colors.subText },
  fieldBody: { marginTop: 10 },
  logoutBox: { marginTop: 12, alignItems: 'center' },
  account: { textAlign: 'center', fontSize: 12, color: colors.subText, marginBottom: 6 },
  logout: { minHeight: 44, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  logoutPressed: { opacity: 0.6 },
  logoutText: { fontSize: 14, fontWeight: '600', color: colors.subText, textDecorationLine: 'underline' },
});
