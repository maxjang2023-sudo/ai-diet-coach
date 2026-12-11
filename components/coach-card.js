import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { colors } from '../constants/theme';
import { fetchCoachStatus, requestCoachFeedback } from '../lib/ai-coach';
import { loadCoachSummary } from '../lib/coach-summary';

// 오늘 기록 탭 "AI 코치 한마디" 카드 (28일차: 요약 바로 아래, 작게 정리).
// 버튼을 누르면: 저장된 오늘 기록으로 요약 계산(lib/coach-summary) → Edge Function → 코멘트 표시
export default function CoachCard({ dateKey, profile, targets }) {
  const [comment, setComment] = useState(null);
  const [remaining, setRemaining] = useState(null); // null = 아직 모름
  const [limit, setLimit] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // 탭에 들어올 때마다 남은 횟수와 오늘 마지막 코멘트를 불러온다 (AI 호출 아님)
  useFocusEffect(
    useCallback(() => {
      let active = true;
      fetchCoachStatus()
        .then((s) => {
          if (!active) return;
          setRemaining(s.remaining);
          setLimit(s.limit);
          setComment((prev) => prev ?? s.lastComment);
        })
        .catch(() => {}); // 못 불러와도 버튼은 쓸 수 있게 둔다
      return () => {
        active = false;
      };
    }, [])
  );

  async function handlePress() {
    setLoading(true);
    setError(null);
    try {
      const summary = await loadCoachSummary({ dateKey, profile, targets });
      const result = await requestCoachFeedback(summary);
      setComment(result.comment);
      setRemaining(result.remaining);
      setLimit(result.limit);
    } catch (e) {
      setError(e.message || '코멘트를 받지 못했어요. 잠시 후 다시 시도해 주세요.');
      if (e.remaining !== null && e.remaining !== undefined) setRemaining(e.remaining);
    } finally {
      setLoading(false);
    }
  }

  const usedUp = remaining === 0;
  const disabled = loading || usedUp;

  return (
    <View style={styles.card}>
      {/* 디자인 2단계 (28일차): 시안처럼 연한 포인트 색 카드 + 작은 버튼 한 줄 */}
      <View style={styles.head}>
        <View style={styles.icon}>
          <MaterialCommunityIcons name="message-text-outline" size={20} color="#fff" />
        </View>
        <View style={styles.flex}>
          <Text style={styles.title}>AI 코치 한마디</Text>
          {comment ? (
            <Text style={styles.comment}>{comment}</Text>
          ) : (
            <Text style={styles.placeholder}>저장한 오늘 기록을 바탕으로 짧은 코멘트를 드려요.</Text>
          )}
        </View>
      </View>

      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          onPress={handlePress}
          disabled={disabled}
          style={({ pressed }) => [styles.button, pressed && styles.pressed, disabled && styles.disabled]}
          accessibilityRole="button"
          accessibilityState={{ disabled, busy: loading }}
        >
          {loading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator color="#fff" size="small" />
              <Text style={styles.buttonText}>만드는 중…</Text>
            </View>
          ) : (
            <Text style={styles.buttonText}>{usedUp ? '오늘 횟수 끝' : comment ? '다시 받기' : '피드백 받기'}</Text>
          )}
        </Pressable>
        <Text style={styles.remaining}>{remaining === null ? '' : `남은 ${remaining}${limit ? `/${limit}` : ''}회`}</Text>
        <Pressable
          onPress={() => router.push('/coach-history')}
          hitSlop={8}
          style={({ pressed }) => [styles.history, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="지난 코멘트 보기"
        >
          <Text style={styles.historyText}>지난 코멘트</Text>
          <MaterialCommunityIcons name="chevron-right" size={18} color={colors.primary} />
        </Pressable>
      </View>
      <Text style={styles.disclaimer}>AI 참고용 코멘트예요. 몸 상태·약은 담당 의료진과 상담하세요.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 12, backgroundColor: colors.primaryLight, borderRadius: 20, padding: 16 },
  head: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  title: { fontSize: 15, fontWeight: '800', color: colors.primaryDark, marginBottom: 3 },
  comment: { fontSize: 15, lineHeight: 22, color: colors.text },
  placeholder: { fontSize: 14, lineHeight: 20, color: colors.subText },
  error: { marginTop: 8, fontSize: 14, lineHeight: 20, color: '#C62828', fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, marginLeft: 48 },
  button: { height: 38, paddingHorizontal: 16, borderRadius: 19, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  buttonText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  remaining: { flex: 1, fontSize: 13, color: colors.subText },
  history: { flexDirection: 'row', alignItems: 'center', minHeight: 38 },
  historyText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  disclaimer: { marginTop: 8, marginLeft: 48, fontSize: 11, lineHeight: 15, color: colors.subText },
});
