import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable } from 'react-native';
import { router, Tabs } from 'expo-router';
import { colors } from '../../constants/theme';
import { useNotificationScheduler, useNotificationTapNavigation } from '../../lib/notifications';
import { SelectedDateProvider } from '../../lib/selected-date';

// 화면 아래 탭 4개를 정의한다. name은 같은 폴더의 파일 이름과 같아야 한다.
// 순서: 오늘 기록 / 식사 / 운동 / 리포트
export default function TabLayout() {
  // 로그인 + 프로필이 있을 때만 이 화면이 열리므로, 알림 예약·알림 누르기 처리는 여기서 한다.
  useNotificationScheduler();
  useNotificationTapNavigation();

  // 오늘 기록 · 식사 · 운동 탭이 선택한 날짜 하나를 같이 쓴다 (lib/selected-date.js)
  return (
    <SelectedDateProvider>
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.primary }}>
      <Tabs.Screen
        name="index"
        options={{
          title: '오늘 기록',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="clipboard-check-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="meal"
        options={{
          title: '식사',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="bowl-mix-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="exercise"
        options={{
          title: '운동',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="barbell-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="report"
        options={{
          title: '리포트',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="stats-chart-outline" size={size} color={color} />
          ),
          // 오른쪽 위 "내 정보" 버튼
          headerRight: () => (
            <Pressable
              onPress={() => router.push('/my-info')}
              hitSlop={10}
              style={{ marginRight: 16 }}
              accessibilityRole="button"
              accessibilityLabel="내 정보"
            >
              <Ionicons name="person-circle-outline" size={28} color={colors.primary} />
            </Pressable>
          ),
        }}
      />
    </Tabs>
    </SelectedDateProvider>
  );
}
