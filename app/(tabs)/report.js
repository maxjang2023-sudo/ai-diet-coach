import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import RecordRow from '../../components/record-row';
import WeightChart from '../../components/weight-chart';
import WeightSummary from '../../components/weight-summary';
import { colors } from '../../constants/theme';
import { useAuth } from '../../lib/auth';
import { addDays, todayKey } from '../../lib/date';
import { loadDailyRecords } from '../../lib/storage';
import { supabase } from '../../lib/supabase';
import { movingAverage, summarizeWeight, weightEntries } from '../../lib/weight-stats';

// "리포트" 탭: 요약 카드 → 체중 그래프 → 기록 목록 → 로그아웃
// 탭에 들어올 때마다, 그리고 아래로 당기면 Supabase에서 새로 불러온다.

const PERIODS = [
  { key: '4w', label: '4주', days: 28 },
  { key: '12w', label: '12주', days: 84 },
  { key: 'all', label: '전체', days: null },
];

export default function ReportScreen() {
  const [records, setRecords] = useState(null); // null = 아직 한 번도 못 불러옴
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [period, setPeriod] = useState('4w');

  const load = useCallback(async () => {
    try {
      setRecords(await loadDailyRecords()); // 전체 (시작 체중 계산에 필요)
      setLoadError(false);
    } catch (e) {
      setLoadError(true);
    }
  }, []);

  // 탭에 들어올 때마다 새로 불러오기
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const today = todayKey();

  const summary = useMemo(() => (records ? summarizeWeight(records, today) : null), [records, today]);

  // 7일 평균은 전체 기록으로 계산한 뒤 기간만큼 잘라야 기간 첫날 평균도 정확하다
  const chartPoints = useMemo(() => {
    if (!records) return [];
    const all = movingAverage(weightEntries(records));
    const days = PERIODS.find((p) => p.key === period).days;
    if (!days) return all;
    const from = addDays(today, -(days - 1));
    return all.filter((p) => p.date >= from);
  }, [records, period, today]);

  const listData = useMemo(() => (records ? [...records].reverse() : []), [records]);

  // 줄을 누르면 오늘 기록 탭에서 그 날짜를 연다 (t: 같은 날짜를 다시 눌러도 열리게)
  function openRecord(date) {
    router.navigate({ pathname: '/', params: { date, t: String(Date.now()) } });
  }

  const isFirstLoading = records === null && !loadError;
  const hasRecords = listData.length > 0;

  const header = (
    <View>
      {loadError ? (
        <Text style={styles.error}>기록을 불러오지 못했어요. 아래로 당겨 다시 시도해 주세요.</Text>
      ) : null}

      {hasRecords ? (
        <>
          <WeightSummary summary={summary} />

          <View style={styles.card}>
            <View style={styles.chartHeader}>
              <Text style={styles.cardTitle}>체중 그래프</Text>
              <View style={styles.periods}>
                {PERIODS.map((p) => {
                  const selected = p.key === period;
                  return (
                    <Pressable
                      key={p.key}
                      onPress={() => setPeriod(p.key)}
                      style={[styles.periodButton, selected && styles.periodSelected]}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      hitSlop={4}
                    >
                      <Text style={[styles.periodText, selected && styles.periodTextSelected]}>
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <WeightChart points={chartPoints} />
          </View>

          <Text style={styles.sectionTitle}>기록 ({listData.length}일)</Text>
        </>
      ) : null}
    </View>
  );

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={listData}
      keyExtractor={(r) => r.date}
      renderItem={({ item }) => <RecordRow record={item} onPress={openRecord} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        isFirstLoading ? (
          <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />
        ) : records !== null ? (
          <Text style={styles.empty}>
            아직 기록이 없어요.{'\n'}오늘 기록 탭에서 첫 기록을 남겨보세요.
          </Text>
        ) : null
      }
      ListFooterComponent={<LogoutSection />}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />
      }
    />
  );
}

// 임시: 로그아웃 버튼 (4일차와 같음)
function LogoutSection() {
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
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, flexGrow: 1 },

  error: { marginBottom: 12, fontSize: 15, fontWeight: '600', color: '#C62828', textAlign: 'center' },

  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 12 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  periods: { flexDirection: 'row', gap: 6 },
  periodButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  periodSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  periodText: { fontSize: 14, fontWeight: '600', color: colors.text },
  periodTextSelected: { color: '#fff' },

  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: 8, marginBottom: 8 },

  loading: { marginTop: 60 },
  empty: { marginTop: 60, fontSize: 17, lineHeight: 26, color: colors.subText, textAlign: 'center' },

  bottom: { paddingTop: 28, paddingBottom: 12 },
  account: { textAlign: 'center', fontSize: 14, color: colors.subText, marginBottom: 10 },
  logout: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  logoutPressed: { opacity: 0.6 },
  logoutText: { fontSize: 18, fontWeight: '600', color: colors.text },
});
