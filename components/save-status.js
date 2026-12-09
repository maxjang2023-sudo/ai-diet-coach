import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';

// 화면 위쪽 작은 자동 저장 상태 (lib/use-auto-save.js 의 status)
//   기다리는 중·보내는 중 → "저장 중…", 끝 → "저장됨 ✓", 실패 → "저장 안 됨 · 다시 시도"(누르면 다시 시도)
//   건너뜀(skipped) → note (예: "종목 이름을 입력하면 저장돼요")
//   errorText: 실패 이유를 따로 보여 줄 때 (없으면 인터넷 안내)
export default function SaveStatus({ status, note, onRetry, errorText }) {
  if (status === 'pending' || status === 'saving') {
    return (
      <View style={styles.row} accessibilityLiveRegion="polite">
        <Text style={styles.muted}>저장 중…</Text>
      </View>
    );
  }
  if (status === 'saved') {
    return (
      <View style={styles.row} accessibilityLiveRegion="polite">
        <Text style={styles.ok}>저장됨 ✓</Text>
      </View>
    );
  }
  if (status === 'skipped' && note) {
    return (
      <View style={styles.row}>
        <Text style={styles.muted}>{note}</Text>
      </View>
    );
  }
  if (status === 'error') {
    return (
      <View style={styles.row}>
        <Pressable onPress={onRetry} hitSlop={10} accessibilityRole="button" accessibilityLabel="저장 안 됨, 다시 시도">
          <Text style={styles.error}>저장 안 됨 · 다시 시도</Text>
        </Pressable>
        <Text style={styles.reason}>{errorText || '인터넷 연결을 확인해 주세요.'}</Text>
      </View>
    );
  }
  return <View style={styles.row} />;
}

const styles = StyleSheet.create({
  row: { minHeight: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  muted: { fontSize: 14, color: colors.subText },
  ok: { fontSize: 14, color: colors.primary, fontWeight: '600' },
  error: { fontSize: 14, color: '#C62828', fontWeight: '700', textDecorationLine: 'underline' },
  reason: { marginTop: 2, fontSize: 13, color: '#C62828' },
});
