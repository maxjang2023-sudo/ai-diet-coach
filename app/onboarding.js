import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import ProfileField from '../components/profile/profile-field';
import TargetsSummary from '../components/profile/targets-summary';
import { colors } from '../constants/theme';
import { targetsForProfile } from '../lib/nutrition-targets';
import { useProfile } from '../lib/profile';
import { EMPTY_PROFILE_FORM, formToProfile, validateProfileField } from '../lib/profile-form';
import { loadLatestWeight } from '../lib/storage';
import { supabase } from '../lib/supabase';

// 처음 설정 화면: 로그인했는데 프로필이 없으면 탭 화면 대신 이 화면이 열린다. (app/_layout.js)
// 한 화면에 한 질문씩. 마지막에 계산된 목표를 보여 주고 "시작하기" → 저장되면 탭 화면으로.

const STEPS = [
  { key: 'nickname', title: '어떻게 불러 드릴까요?', hint: '앱에서 부를 이름이에요. 실명이 아니어도 돼요.' },
  { key: 'sex', title: '성별을 알려 주세요', hint: '기초대사량을 계산할 때 써요.' },
  {
    key: 'birthYear',
    title: '태어난 해를 알려 주세요',
    hint: '나이는 기초대사량을 계산할 때 써요. 이 앱은 만 19세 이상 성인용이에요.',
  },
  { key: 'heightCm', title: '키를 알려 주세요', hint: 'cm 단위로 적어 주세요.' },
  {
    key: 'startWeightKg',
    title: '지금 체중을 알려 주세요',
    hint: '시작 체중으로 저장돼요. 매일 기록한 체중이 있으면 목표 계산에는 가장 최근 체중을 써요.',
  },
  { key: 'goalWeightKg', title: '목표 체중을 알려 주세요', hint: '단백질 목표를 계산할 때 써요.' },
  {
    key: 'activityLevel',
    title: '평소 활동량은 어느 정도인가요?',
    hint: '하루에 쓰는 칼로리(유지 칼로리)를 계산할 때 써요.',
  },
  { key: 'mode', title: '어떤 방식으로 관리하나요?', hint: '나중에 내 정보에서 바꿀 수 있어요.' },
];
const RESULT_STEP = STEPS.length; // 마지막: 계산된 목표 보기

export default function OnboardingScreen() {
  const { save } = useProfile();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(EMPTY_PROFILE_FORM);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [latest, setLatest] = useState(undefined); // 매일 기록의 최근 체중 (undefined = 불러오는 중)

  // 예전에 매일 기록을 남긴 사용자라면 최근 체중으로 목표를 계산한다
  useEffect(() => {
    loadLatestWeight()
      .then(setLatest)
      .catch(() => setLatest(null));
  }, []);

  const isResult = step === RESULT_STEP;
  const current = STEPS[step];
  const targets = useMemo(
    () => (isResult && latest !== undefined ? targetsForProfile(formToProfile(form), latest, new Date().getFullYear()) : null),
    [isResult, latest, form]
  );

  function update(changes) {
    setForm((prev) => ({ ...prev, ...changes }));
    setMessage('');
  }

  function goNext() {
    const problem = validateProfileField(current.key, form);
    if (problem) {
      setMessage(problem);
      return;
    }
    setMessage('');
    setStep(step + 1);
  }

  function goBack() {
    setMessage('');
    setStep(Math.max(0, step - 1));
  }

  async function handleStart() {
    setSaving(true);
    setMessage('');
    try {
      await save(formToProfile(form)); // 저장되면 app/_layout.js 가 탭 화면으로 넘긴다
    } catch (e) {
      setSaving(false);
      setMessage('저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    }
  }

  const progress = Math.min(step + 1, STEPS.length);

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {/* 위: 진행 표시 */}
        <View style={styles.top}>
          <View style={styles.topRow}>
            <Text style={styles.progressText}>{isResult ? '완료' : `${progress} / ${STEPS.length}`}</Text>
            <Pressable onPress={() => supabase.auth.signOut()} hitSlop={10} accessibilityRole="button">
              <Text style={styles.logout}>로그아웃</Text>
            </Pressable>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(progress / STEPS.length) * 100}%` }]} />
          </View>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {isResult ? (
            <>
              <Text style={styles.title}>{form.nickname.trim()}님의 목표</Text>
              <Text style={styles.hint}>입력한 정보로 계산했어요. 내 정보에서 언제든 바꿀 수 있어요.</Text>
              <View style={styles.card}>
                {latest === undefined ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <TargetsSummary targets={targets} />
                )}
              </View>
            </>
          ) : (
            <>
              <Text style={styles.title}>{current.title}</Text>
              <Text style={styles.hint}>{current.hint}</Text>
              <ProfileField key={current.key} fieldKey={current.key} form={form} onChange={update} autoFocus />
            </>
          )}

          {message ? (
            <Text style={styles.error} accessibilityRole="alert">
              {message}
            </Text>
          ) : null}
        </ScrollView>

        {/* 아래: 이전 / 다음(시작하기) */}
        <View style={styles.bottom}>
          {step > 0 ? (
            <Pressable
              onPress={goBack}
              disabled={saving}
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.backText}>이전</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={isResult ? handleStart : goNext}
            disabled={saving || (isResult && latest === undefined)}
            style={({ pressed }) => [styles.nextButton, pressed && styles.pressed, saving && styles.disabled]}
            accessibilityRole="button"
          >
            <Text style={styles.nextText}>{isResult ? (saving ? '저장 중…' : '시작하기') : '다음'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  top: { paddingHorizontal: 20, paddingTop: 8 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressText: { fontSize: 15, fontWeight: '700', color: colors.primary },
  logout: { fontSize: 14, color: colors.subText, textDecorationLine: 'underline' },
  track: { marginTop: 8, height: 8, borderRadius: 4, backgroundColor: colors.primaryLight, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.primary },
  content: { padding: 20, paddingTop: 28 },
  title: { fontSize: 26, fontWeight: '800', color: colors.text },
  hint: { marginTop: 8, marginBottom: 24, fontSize: 16, lineHeight: 23, color: colors.subText },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16 },
  error: { marginTop: 16, fontSize: 16, lineHeight: 22, fontWeight: '600', color: '#C62828' },
  bottom: { flexDirection: 'row', gap: 10, padding: 16, paddingBottom: 12 },
  backButton: {
    width: 100,
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { fontSize: 18, fontWeight: '600', color: colors.text },
  nextButton: {
    flex: 1,
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextText: { fontSize: 19, fontWeight: '700', color: '#fff' },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
});
