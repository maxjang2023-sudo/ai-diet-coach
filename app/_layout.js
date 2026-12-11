import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { colors } from '../constants/theme';
import { AuthProvider, useAuth } from '../lib/auth';
import { ProfileProvider, useProfile } from '../lib/profile';
import { supabase } from '../lib/supabase';

// 앱 전체의 가장 바깥 틀. 어떤 화면을 열 수 있는지 정한다 (Stack.Protected):
//   로그인 안 함            → login
//   로그인 + 프로필 없음     → onboarding (처음 설정)
//   로그인 + 프로필 있음     → (tabs), exercise-form, meal-form, photo-meal, recommend-meal, my-info, gym-equipment, coach-history, weekly-report, workout-routine, body-photos, body-photo-camera, inbody, inbody-form, supplements
// 로그인/로그아웃/프로필 저장을 하면 알아서 맞는 화면으로 넘어간다.
export default function RootLayout() {
  return (
    <AuthProvider>
      <ProfileProvider>
        <RootNavigator />
        <StatusBar style="auto" />
      </ProfileProvider>
    </AuthProvider>
  );
}

const centerStyle = {
  flex: 1,
  alignItems: 'center',
  justifyContent: 'center',
  padding: 24,
  backgroundColor: colors.background,
};

function RootNavigator() {
  const { session, isLoading } = useAuth();
  const profileState = useProfile();
  const isLoggedIn = Boolean(session);

  // 저장된 로그인 정보·프로필을 확인하는 짧은 동안은 빙글빙글 표시
  if (isLoading || (isLoggedIn && profileState.status === 'loading')) {
    return (
      <View style={centerStyle}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  // 프로필을 못 불러왔을 때: "없음"으로 착각해서 처음 설정을 띄우면 안 되므로 다시 시도 화면
  if (isLoggedIn && profileState.status === 'error') {
    return (
      <View style={centerStyle}>
        <Text style={{ fontSize: 17, lineHeight: 24, color: colors.text, textAlign: 'center' }}>
          내 정보를 불러오지 못했어요.{'\n'}인터넷 연결을 확인해 주세요.
        </Text>
        <Pressable
          onPress={profileState.reload}
          style={{
            marginTop: 20,
            paddingHorizontal: 28,
            height: 52,
            borderRadius: 14,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
          accessibilityRole="button"
        >
          <Text style={{ fontSize: 18, fontWeight: '700', color: '#fff' }}>다시 시도</Text>
        </Pressable>
        <Pressable onPress={() => supabase.auth.signOut()} style={{ marginTop: 16, padding: 8 }} hitSlop={8}>
          <Text style={{ fontSize: 15, color: colors.subText, textDecorationLine: 'underline' }}>로그아웃</Text>
        </Pressable>
      </View>
    );
  }

  const hasProfile = Boolean(profileState.profile);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={isLoggedIn && hasProfile}>
        <Stack.Screen name="(tabs)" />
        {/* 운동 추가/수정: 아래에서 올라오는 창(모달) */}
        <Stack.Screen
          name="exercise-form"
          options={{ presentation: 'modal', headerShown: true, headerTransparent: false }} // iOS 26+ 투명 제목줄 끄기
        />
        {/* 음식 추가/수정: 아래에서 올라오는 창(모달) */}
        <Stack.Screen
          name="meal-form"
          options={{ presentation: 'modal', headerShown: true, headerTransparent: false }} // iOS 26+ 투명 제목줄 끄기
        />
        {/* 사진으로 음식 추가 → 확인: 아래에서 올라오는 창(모달) */}
        <Stack.Screen
          name="photo-meal"
          options={{
            presentation: 'modal',
            headerShown: true,
            headerTransparent: false, // iOS 26+ 투명 제목줄 끄기 (내용이 제목줄 뒤로 비치지 않게)
          }}
        />
        {/* 끼니 식단 추천 → 확인 → 저장: 아래에서 올라오는 창(모달) */}
        <Stack.Screen
          name="recommend-meal"
          options={{
            presentation: 'modal',
            headerShown: true,
            headerTransparent: false, // iOS 26+ 투명 제목줄 끄기 (photo-meal 과 같은 이유)
          }}
        />
        <Stack.Screen
          name="my-info"
          options={{
            headerShown: true,
            title: '내 정보',
            headerBackTitle: '리포트',
            headerTintColor: colors.primary,
            headerTransparent: false, // iOS 26+ 투명 제목줄 끄기 (맨 위 닉네임 칸이 제목줄 뒤로 가려지지 않게)
          }}
        />
        {/* 내 헬스장 기구: 내 정보 → 운동 장소(헬스장) 아래 줄 (옆으로 넘어가는 화면) */}
        <Stack.Screen
          name="gym-equipment"
          options={{
            headerShown: true,
            title: '내 헬스장 기구',
            headerBackTitle: '내 정보',
            headerTintColor: colors.primary,
            headerTransparent: false, // iOS 26+ 투명 제목줄 끄기 (검색칸이 제목줄 뒤로 가려지지 않게)
          }}
        />
        <Stack.Screen
          name="coach-history"
          options={{
            headerShown: true,
            title: '지난 코멘트',
            headerBackTitle: '오늘 기록',
            headerTintColor: colors.primary,
            // iOS 26+ 에서는 제목줄이 기본으로 투명해서 목록이 뒤로 비쳐 보이고,
            // 당겨서 새로고침 표시도 상태 표시줄 쪽에 나온다 → 이 화면은 불투명하게
            headerTransparent: false,
          }}
        />
        <Stack.Screen
          name="weekly-report"
          options={{
            headerShown: true,
            title: '주간 리포트',
            headerBackTitle: '리포트',
            headerTintColor: colors.primary,
            headerTransparent: false, // iOS 26+ 투명 제목줄 끄기 (coach-history 와 같은 이유)
          }}
        />
        {/* 몸 사진 (24일차): 리포트 탭 → "몸 사진" (옆으로 넘어가는 화면) */}
        <Stack.Screen
          name="body-photos"
          options={{
            headerShown: true,
            title: '몸 사진',
            headerBackTitle: '리포트',
            headerTintColor: colors.primary,
            headerTransparent: false, // iOS 26+ 투명 제목줄 끄기
          }}
        />
        {/* 인바디 (25일차): 리포트 탭 → "인바디" */}
        <Stack.Screen
          name="inbody"
          options={{
            headerShown: true,
            title: '인바디',
            headerBackTitle: '리포트',
            headerTintColor: colors.primary,
            headerTransparent: false, // iOS 26+ 투명 제목줄 끄기
          }}
        />
        {/* 인바디 입력·수정·AI 읽은 숫자 확인: 아래에서 올라오는 창 */}
        <Stack.Screen
          name="inbody-form"
          options={{ presentation: 'modal', headerShown: true, headerTransparent: false, headerTintColor: colors.primary }}
        />
        {/* 내 영양제 관리 (26일차): 오늘 기록 탭 → 영양제 칸 "관리" */}
        <Stack.Screen
          name="supplements"
          options={{
            headerShown: true,
            title: '내 영양제',
            headerBackTitle: '오늘 기록',
            headerTintColor: colors.primary,
            headerTransparent: false, // iOS 26+ 투명 제목줄 끄기
          }}
        />
        {/* 몸 사진 찍기: 화면 전체 카메라 */}
        <Stack.Screen name="body-photo-camera" options={{ presentation: 'fullScreenModal', headerShown: false }} />
        {/* 오늘의 추천 루틴: 운동 탭 카드 → "루틴 보기" (옆으로 넘어가는 화면) */}
        <Stack.Screen
          name="workout-routine"
          options={{
            headerShown: true,
            title: '오늘의 루틴',
            headerBackTitle: '운동',
            headerTintColor: colors.primary,
            headerTransparent: false, // iOS 26+ 투명 제목줄 끄기 (운동 카드가 제목줄 뒤로 가려지지 않게)
          }}
        />
      </Stack.Protected>
      <Stack.Protected guard={isLoggedIn && !hasProfile}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={!isLoggedIn}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}
