import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { colors } from '../constants/theme';
import { AuthProvider, useAuth } from '../lib/auth';

// 앱 전체의 가장 바깥 틀.
// 로그인 했으면 (tabs) 탭 화면, 안 했으면 login 화면만 열 수 있다. (Stack.Protected)
// 로그인/로그아웃하면 알아서 맞는 화면으로 넘어간다.
export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
      <StatusBar style="auto" />
    </AuthProvider>
  );
}

function RootNavigator() {
  const { session, isLoading } = useAuth();

  // 저장된 로그인 정보를 확인하는 아주 짧은 동안은 빙글빙글 표시
  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const isLoggedIn = Boolean(session);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={isLoggedIn}>
        <Stack.Screen name="(tabs)" />
        {/* 운동 추가/수정: 아래에서 올라오는 창(모달) */}
        <Stack.Screen name="exercise-form" options={{ presentation: 'modal', headerShown: true }} />
      </Stack.Protected>
      <Stack.Protected guard={!isLoggedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}
