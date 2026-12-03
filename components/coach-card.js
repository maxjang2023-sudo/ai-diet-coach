import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { colors } from '../constants/theme';
import { fetchCoachStatus, requestCoachFeedback } from '../lib/ai-coach';
import { loadCoachSummary } from '../lib/coach-summary';

// 오늘 기록 탭 아래쪽 "AI 코치 한마디" 카드.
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
      <Text style={styles.title}>AI 코치 한마디</Text>

      {comment ? (
        <Text style={styles.comment}>{comment}</Text>
      ) : (
        <Text style={styles.placeholder}>저장한 오늘 기록을 바탕으로 짧은 코멘트를 드려요.</Text>
      )}

      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}

      <Pressable
        onPress={handlePress}
        disabled={disabled}
        style={({ pressed }) => [styles.button, pressed && styles.pressed, disabled && styles.disabled]}
        accessibilityRole="button"
        accessibilityState={{ disabled, busy: loading }}
      >
        {loading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color="#fff" />
            <Text style={styles.buttonText}>코멘트 만드는 중…</Text>
          </View>
        ) : (
          <Text style={styles.buttonText}>{usedUp ? '오늘 횟수를 모두 사용했어요' : '오늘 피드백 받기'}</Text>
        )}
      </Pressable>

      <Text style={styles.remaining}>
        {remaining === null ? ' ' : `오늘 남은 횟수: ${remaining}${limit ? ` / ${limit}` : ''}회`}
      </Text>

      <Pressable
        onPress={() => router.push('/coach-history')}
        style={({ pressed }) => [styles.historyButton, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <Text style={styles.historyText}>지난 코멘트 보기</Text>
      </Pressable>
      <Text style={styles.disclaimer}>
        AI가 만든 참고용 코멘트예요. 몸 상태나 약에 관한 판단은 담당 의료진과 상담하세요.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 20, backgroundColor: colors.card, borderRadius: 14, padding: 16 },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 10 },
  comment: { fontSize: 17, lineHeight: 26, color: colors.text },
  placeholder: { fontSize: 15, lineHeight: 22, color: colors.subText },
  error: { marginTop: 10, fontSize: 15, lineHeight: 22, color: '#C62828', fontWeight: '600' },
  button: {
    marginTop: 14,
    height: 54,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  buttonText: { fontSize: 18, fontWeight: '700', color: '#fff' },
  remaining: { marginTop: 8, textAlign: 'center', fontSize: 14, color: colors.subText },
  historyButton: {
    marginTop: 10,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyText: { fontSize: 17, fontWeight: '600', color: colors.primary },
  disclaimer: { marginTop: 6, fontSize: 12, lineHeight: 17, color: colors.subText },
});
