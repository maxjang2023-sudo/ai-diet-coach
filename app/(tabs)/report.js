import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';

// "리포트" 탭 화면
export default function ReportScreen() {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);

  // 로그아웃하면 app/_layout.js 가 알아서 로그인 화면으로 넘긴다.
  async function handleLogout() {
    setBusy(true);
    const { error } = await supabase.auth.signOut();
    if (error) {
      setBusy(false);
      Alert.alert('로그아웃하지 못했어요', '인터넷 연결을 확인하고 다시 시도해 주세요.');
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.center}>
        <Text style={styles.title}>리포트</Text>
        <Text style={styles.subtitle}>준비 중</Text>
      </View>

      {/* 임시: 로그아웃 버튼 */}
      <View style={styles.bottom}>
        {session?.user?.email ? (
          <Text style={styles.account}>{session.user.email} 로 로그인됨</Text>
        ) : null}
        <Pressable
          onPress={handleLogout}
          disabled={busy}
          style={({ pressed }) => [styles.logout, (pressed || busy) && styles.logoutPressed]}
          accessibilityRole="button"
        >
          <Text style={styles.logoutText}>{busy ? '로그아웃 중…' : '로그아웃'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 8 },
  subtitle: { fontSize: 16, color: '#888' },
  bottom: { padding: 20, paddingBottom: 28 },
  account: { textAlign: 'center', fontSize: 14, color: colors.subText, marginBottom: 10 },
  logout: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutPressed: { opacity: 0.6 },
  logoutText: { fontSize: 18, fontWeight: '600', color: colors.text },
});
