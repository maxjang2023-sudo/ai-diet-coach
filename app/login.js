import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { APP_NAME } from '../constants/app-info';
import { colors } from '../constants/theme';
import { supabase } from '../lib/supabase';

// 로그인 / 회원가입 화면 (아래 글자를 눌러 두 모드를 오간다)
// 로그인에 성공하면 app/_layout.js 가 알아서 탭 화면으로 넘겨 준다.

const MIN_PASSWORD = 6;

// Supabase 오류 → 한국어 안내
function toKoreanError(error) {
  const code = error?.code;
  const message = String(error?.message ?? '').toLowerCase();

  if (error?.name === 'AuthRetryableFetchError' || message.includes('network request failed')) {
    return '인터넷 연결을 확인해 주세요.';
  }
  switch (code) {
    case 'invalid_credentials':
      return '이메일 또는 비밀번호가 맞지 않아요.';
    case 'email_not_confirmed':
      return '아직 이메일 인증이 안 됐어요. 메일함에서 인증 링크를 먼저 눌러 주세요.';
    case 'user_already_exists':
    case 'email_exists':
      return '이미 가입된 이메일이에요. 로그인해 주세요.';
    case 'weak_password':
      return `비밀번호가 너무 쉬워요. ${MIN_PASSWORD}자 이상으로 더 어렵게 정해 주세요.`;
    case 'email_address_invalid':
    case 'validation_failed':
      return '이메일 주소 형식을 확인해 주세요.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return '시도가 너무 많았어요. 잠시 후 다시 해 주세요.';
    case 'signup_disabled':
      return '지금은 회원가입을 할 수 없어요.';
    default:
      return '문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
  }
}

export default function LoginScreen() {
  const [mode, setMode] = useState('login'); // 'login' 또는 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isSignup = mode === 'signup';

  function switchMode() {
    setMode(isSignup ? 'login' : 'signup');
    setError('');
    setNotice('');
  }

  async function handleSubmit() {
    const trimmedEmail = email.trim();
    setError('');
    setNotice('');

    // 보내기 전에 간단히 확인
    if (!trimmedEmail || !password) {
      setError('이메일과 비밀번호를 모두 입력해 주세요.');
      return;
    }
    if (!trimmedEmail.includes('@')) {
      setError('이메일 주소 형식을 확인해 주세요.');
      return;
    }
    if (isSignup && password.length < MIN_PASSWORD) {
      setError(`비밀번호는 ${MIN_PASSWORD}자 이상이어야 해요.`);
      return;
    }

    setBusy(true);
    try {
      if (isSignup) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });
        if (signUpError) {
          setError(toKoreanError(signUpError));
        } else if (data.user && data.user.identities?.length === 0) {
          // 이메일 인증을 켜 둔 경우, 이미 가입된 이메일이면 오류 대신 이렇게 돌아온다
          setError('이미 가입된 이메일이에요. 로그인해 주세요.');
        } else if (!data.session) {
          // 이메일 인증이 필요한 설정: 메일의 링크를 눌러야 로그인 가능
          setNotice('가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 여기서 로그인해 주세요.');
          setMode('login');
        }
        // data.session 이 있으면 바로 로그인된 것 → 탭 화면으로 자동 이동
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) setError(toKoreanError(signInError));
        // 성공하면 탭 화면으로 자동 이동
      }
    } catch (e) {
      setError(toKoreanError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.flex}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <Text style={styles.title}>{APP_NAME}</Text>
          <Text style={styles.subtitle}>{isSignup ? '처음 오셨군요! 회원가입' : '로그인'}</Text>

          <View style={styles.card}>
            <Text style={styles.label}>이메일</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="example@email.com"
              placeholderTextColor="#B8BEC7"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              editable={!busy}
            />

            <Text style={[styles.label, styles.labelGap]}>비밀번호</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder={isSignup ? `${MIN_PASSWORD}자 이상` : '비밀번호'}
              placeholderTextColor="#B8BEC7"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              textContentType={isSignup ? 'newPassword' : 'password'}
              editable={!busy}
              onSubmitEditing={handleSubmit}
              returnKeyType="done"
            />

            {error ? (
              <Text style={styles.error} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}

            <Pressable
              onPress={handleSubmit}
              disabled={busy}
              style={({ pressed }) => [
                styles.button,
                pressed && styles.buttonPressed,
                busy && styles.buttonDisabled,
              ]}
              accessibilityRole="button"
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>{isSignup ? '회원가입' : '로그인'}</Text>
              )}
            </Pressable>
          </View>

          <Pressable onPress={switchMode} disabled={busy} hitSlop={8} style={styles.switch}>
            <Text style={styles.switchText}>
              {isSignup ? '이미 계정이 있어요 → 로그인' : '계정이 없어요 → 회원가입'}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  title: { fontSize: 28, fontWeight: '800', color: colors.primary, textAlign: 'center' },
  subtitle: { marginTop: 6, marginBottom: 24, fontSize: 15, color: colors.subText, textAlign: 'center' },
  // 디자인 (33일차): 둥근 카드 · 테두리 없는 회색 칸 · 둥근 버튼
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 20 },
  label: { fontSize: 13, fontWeight: '700', color: colors.subText, marginBottom: 6 },
  labelGap: { marginTop: 14 },
  input: {
    height: 48,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.background,
  },
  error: { marginTop: 14, fontSize: 16, lineHeight: 22, color: '#C62828', fontWeight: '600' },
  notice: { marginTop: 14, fontSize: 16, lineHeight: 22, color: colors.primary, fontWeight: '600' },
  button: {
    marginTop: 20,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { opacity: 0.85 },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { fontSize: 17, fontWeight: '700', color: '#fff' },
  switch: { marginTop: 16, alignSelf: 'center', padding: 8 },
  switchText: { fontSize: 14, fontWeight: '600', color: colors.primary },
});
