import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

// 앱 전체의 가장 바깥 틀. 안쪽 (tabs) 묶음을 보여준다.
export default function RootLayout() {
  return (
    <>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
      <StatusBar style="auto" />
    </>
  );
}
