import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/theme';
import { formatKoreanDate } from '../lib/date';
import { formatTime } from '../lib/notification-settings';
import { loadCoachLogs } from '../lib/storage';

// "지난 코멘트" 화면: AI 코치 한마디 카드의 "지난 코멘트 보기" 버튼으로 연다.
// 최신순으로 30개씩 불러오고, 맨 아래로 내리면 더 불러온다. 보기만 한다 (수정·삭제 없음).
// 제목줄은 app/_layout.js 에서 불투명(headerTransparent: false)으로 해 두어서 목록이 제목줄 아래에서 시작한다.

const PAGE = 30;

// 저장된 시각 → "오후 9:05" (휴대폰 시간 기준)
function timeText(createdAt) {
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return '';
  return formatTime(d.getHours(), d.getMinutes());
}

export default function CoachHistoryScreen() {
  const [items, setItems] = useState([]);
  const [firstLoading, setFirstLoading] = useState(true); // 처음 열 때 (화면 가운데 표시)
  const [refreshing, setRefreshing] = useState(false); // 당겨서 새로고침 (목록 위 표시)
  const [loadingMore, setLoadingMore] = useState(false); // 더 불러오기 (목록 맨 아래 표시)
  const [error, setError] = useState(null); // null | 'first' | 'more'

  // 겹치는 요청 막기 + 최신 값 (화면을 다시 그리지 않아도 바로 확인)
  const busy = useRef(false);
  const hasMore = useRef(true);
  const count = useRef(0);

  // 처음부터 다시 불러오기 (처음 열 때·당겨서 새로고침)
  const loadFirst = useCallback(async (setBusyIndicator) => {
    if (busy.current) return;
    busy.current = true;
    setBusyIndicator(true);
    setError(null);
    try {
      const page = await loadCoachLogs({ offset: 0, limit: PAGE });
      setItems(page);
      count.current = page.length;
      hasMore.current = page.length === PAGE;
    } catch (e) {
      setError('first');
    } finally {
      busy.current = false;
      setBusyIndicator(false); // 성공·실패 상관없이 표시 끄기
    }
  }, []);

  // 이어서 더 불러오기 (맨 아래까지 내렸을 때). 더 없으면 부르지 않는다.
  const loadMore = useCallback(async () => {
    if (busy.current || !hasMore.current) return;
    busy.current = true;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await loadCoachLogs({ offset: count.current, limit: PAGE });
      setItems((prev) => [...prev, ...page]);
      count.current += page.length;
      hasMore.current = page.length === PAGE;
    } catch (e) {
      setError('more');
    } finally {
      busy.current = false;
      setLoadingMore(false); // 성공·실패 상관없이 표시 끄기
    }
  }, []);

  useEffect(() => {
    loadFirst(setFirstLoading);
  }, [loadFirst]);

  const refresh = useCallback(() => loadFirst(setRefreshing), [loadFirst]);

  if (firstLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error === 'first' && !items.length) {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>코멘트를 불러오지 못했어요.{'\n'}인터넷 연결을 확인해 주세요.</Text>
        <Pressable onPress={() => loadFirst(setFirstLoading)} style={styles.retry} accessibilityRole="button">
          <Text style={styles.retryText}>다시 시도</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={[styles.content, !items.length && styles.flexGrow]}
      // 제목줄이 불투명하니 iOS 가 위쪽 여백을 따로 더하지 않게 한다 (위 빈 공간 방지)
      contentInsetAdjustmentBehavior="never"
      data={items}
      keyExtractor={(item) => String(item.id)}
      renderItem={({ item }) => (
        <View style={styles.card}>
          <Text style={styles.date}>
            {formatKoreanDate(item.date)} <Text style={styles.time}>{timeText(item.createdAt)}</Text>
          </Text>
          <Text style={styles.comment}>{item.comment}</Text>
        </View>
      )}
      ListEmptyComponent={
        <View style={styles.empty}>
          <Text style={styles.message}>아직 받은 코멘트가 없어요</Text>
        </View>
      }
      ListFooterComponent={
        loadingMore ? (
          <ActivityIndicator style={styles.footer} color={colors.primary} />
        ) : error === 'more' ? (
          <Pressable onPress={loadMore} style={styles.footer} accessibilityRole="button">
            <Text style={styles.footerError}>더 불러오지 못했어요. 눌러서 다시 시도</Text>
          </Pressable>
        ) : null
      }
      onEndReached={() => {
        if (error !== 'more') loadMore(); // 실패했으면 아래 버튼으로만 다시 시도
      }}
      onEndReachedThreshold={0.3}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 40 },
  flexGrow: { flexGrow: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.background },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  message: { fontSize: 17, lineHeight: 24, color: colors.subText, textAlign: 'center' },
  retry: {
    marginTop: 20,
    paddingHorizontal: 28,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { fontSize: 18, fontWeight: '700', color: '#fff' },
  // 디자인 (33일차): 둥근 카드 · 작은 날짜 · 본문 15
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 18, marginBottom: 10 },
  date: { fontSize: 13, fontWeight: '800', color: colors.primary, marginBottom: 6 },
  time: { fontWeight: '500', color: colors.subText },
  comment: { fontSize: 15, lineHeight: 23, color: colors.text },
  footer: { paddingVertical: 16, alignItems: 'center' },
  footerError: { fontSize: 15, color: '#C62828', fontWeight: '600' },
});
