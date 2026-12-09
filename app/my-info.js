import { useEffect, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';

import FormSection from '../components/form-section';
import NotificationSettings from '../components/notification-settings';
import ProfileField from '../components/profile/profile-field';
import TargetsSummary from '../components/profile/targets-summary';
import { colors } from '../constants/theme';
import { useAuth } from '../lib/auth';
import { targetsForProfile } from '../lib/nutrition-targets';
import { requestReschedule } from '../lib/notifications';
import { useProfile } from '../lib/profile';
import { formToProfile, profileToForm, validateProfile } from '../lib/profile-form';
import { loadLatestWeight } from '../lib/storage';
import { supabase } from '../lib/supabase';

// "내 정보" 화면: 리포트 탭 오른쪽 위 버튼으로 연다.
// 프로필 수정 + 모드 변경 + 알림 설정 + 로그아웃. 입력을 바꾸면 아래 목표가 바로 다시 계산된다.

const SECTIONS = [
  { key: 'nickname', title: '닉네임' },
  { key: 'sex', title: '성별' },
  { key: 'birthYear', title: '출생연도' },
  { key: 'heightCm', title: '키' },
  { key: 'startWeightKg', title: '시작 체중' },
  { key: 'goalWeightKg', title: '목표 체중' },
  { key: 'activityLevel', title: '활동량' },
  { key: 'mode', title: '관리 방식 (모드)', hint: '모드를 바꿔도 예전에 저장한 기록은 지워지지 않아요.' },
  { key: 'koreanPref', title: '한식 비중', hint: '식단 추천에서 한식을 얼마나 자주 보여 줄지 정해요. (간식은 상관없음)' },
  { key: 'workoutPlace', title: '운동 장소', hint: '운동 탭의 추천 루틴에 쓰여요.' },
  { key: 'workoutLevel', title: '운동 레벨' },
  { key: 'workoutDays', title: '주 운동 횟수' },
  { key: 'routineStyle', title: '루틴 스타일', hint: '자동이면 성별이 여성일 때 하체·둔근 위주 여성 루틴을 추천해요.' },
];

// 저장 못 한 설정 이름 (DB 에 칸이 아직 없을 때)
const FIELD_LABELS = {
  koreanPref: '한식 비중',
  workoutPlace: '운동 장소',
  workoutLevel: '운동 레벨',
  workoutDays: '주 운동 횟수',
  routineStyle: '루틴 스타일',
};

export default function MyInfoScreen() {
  const { session } = useAuth();
  const { profile, save } = useProfile();
  const headerHeight = useHeaderHeight();

  const [form, setForm] = useState(() => profileToForm(profile));
  const [status, setStatus] = useState('idle'); // idle / saving / saved
  const [message, setMessage] = useState('');
  const [latest, setLatest] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    loadLatestWeight()
      .then(setLatest)
      .catch(() => setLatest(null));
  }, []);

  // 지금 입력 기준으로 다시 계산한 목표 (저장 전 미리 보기)
  const preview = useMemo(
    () => targetsForProfile(formToProfile(form), latest, new Date().getFullYear()),
    [form, latest]
  );

  function update(changes) {
    setForm((prev) => ({ ...prev, ...changes }));
    setMessage('');
    setStatus((prev) => (prev === 'saving' ? prev : 'idle'));
  }

  async function handleSave() {
    const problem = validateProfile(form);
    if (problem) {
      setMessage(problem.message);
      return;
    }
    setStatus('saving');
    setMessage('');
    try {
      const saved = await save(formToProfile(form));
      setForm(profileToForm(saved));
      setStatus('saved');
      if (saved.unsavedFields?.length) {
        // DB 에 칸이 아직 없음 (supabase/sql 의 SQL 실행 전)
        const names = saved.unsavedFields.map((k) => FIELD_LABELS[k] ?? k).join('·');
        setMessage(`${names}은(는) 아직 저장되지 않았어요. (서버 준비 중) 나머지는 저장됐어요.`);
      }
      requestReschedule(); // 목표 숫자가 바뀌었을 수 있으니 알림 문구 다시 예약
    } catch (e) {
      setStatus('idle');
      setMessage('저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    }
  }

  // 로그아웃하면 app/_layout.js 가 알아서 로그인 화면으로 넘긴다.
  async function handleLogout() {
    setLoggingOut(true);
    const { error } = await supabase.auth.signOut();
    if (error) {
      setLoggingOut(false);
      Alert.alert('로그아웃하지 못했어요', '인터넷 연결을 확인하고 다시 시도해 주세요.');
    }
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
        {SECTIONS.map((s) => (
          <FormSection key={s.key} title={s.title} hint={s.hint}>
            <ProfileField fieldKey={s.key} form={form} onChange={update} />
          </FormSection>
        ))}

        <FormSection title="목표 (지금 입력 기준)">
          <TargetsSummary targets={preview} />
        </FormSection>

        {message ? (
          <Text style={styles.error} accessibilityRole="alert">
            {message}
          </Text>
        ) : null}

        <Pressable
          onPress={handleSave}
          disabled={status === 'saving'}
          style={({ pressed }) => [styles.saveButton, pressed && styles.pressed, status === 'saving' && styles.disabled]}
          accessibilityRole="button"
        >
          <Text style={styles.saveText}>{status === 'saving' ? '저장 중…' : '저장'}</Text>
        </Pressable>
        <Text style={[styles.status, status === 'saved' && styles.statusSaved]}>
          {status === 'saved' ? '저장됨 ✓' : ' '}
        </Text>

        {/* 알림 설정: 바꾸면 바로 적용 (위 저장 버튼과 상관없음) */}
        <View style={styles.notificationBox}>
          <FormSection title="알림 설정">
            <NotificationSettings />
          </FormSection>
        </View>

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
  saveButton: {
    height: 58,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { fontSize: 20, fontWeight: '700', color: '#fff' },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
  status: { marginTop: 10, textAlign: 'center', fontSize: 16, color: colors.subText },
  statusSaved: { color: colors.primary, fontWeight: '700' },
  notificationBox: { marginTop: 20 },
  logoutBox: { marginTop: 28 },
  account: { textAlign: 'center', fontSize: 14, color: colors.subText, marginBottom: 10 },
  logout: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  logoutPressed: { opacity: 0.6 },
  logoutText: { fontSize: 18, fontWeight: '600', color: colors.text },
});
