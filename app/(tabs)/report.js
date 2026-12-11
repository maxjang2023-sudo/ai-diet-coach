import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import RecordRow from '../../components/record-row';
import WeightChart from '../../components/weight-chart';
import WeightSummary from '../../components/weight-summary';
import { colors } from '../../constants/theme';
import { addDays, todayKey } from '../../lib/date';
import { firstInjectionStart, injectionDatesBetween, showInjectionOn } from '../../lib/injection-schedule';
import { useProfile } from '../../lib/profile';
import { mealTotals } from '../../lib/meal-plan';
import { loadDailyRecords, loadMeals } from '../../lib/storage';
import { movingAverage, summarizeWeight, weightEntries } from '../../lib/weight-stats';

// "리포트" 탭: 주간 리포트 버튼 → 요약 카드 → 체중 그래프 → 기록 목록
// (로그아웃은 오른쪽 위 "내 정보" 화면으로 옮김)
// 탭에 들어올 때마다, 그리고 아래로 당기면 Supabase에서 새로 불러온다.

// 기록이 없는 💉 날짜용 빈 줄 (체중 등은 "—"로 보임). 목록 표시 전용
function emptyRow(date) {
  return { date, weightKg: null, appetite: null, sideEffects: {}, waterL: null, proteinG: null, injection: false, empty: true };
}

const PERIODS = [
  { key: '4w', label: '4주', days: 28 },
  { key: '12w', label: '12주', days: 84 },
  { key: 'all', label: '전체', days: null },
];

export default function ReportScreen() {
  const [records, setRecords] = useState(null); // null = 아직 한 번도 못 불러옴
  const [mealProtein, setMealProtein] = useState(null); // 날짜 → 그날 식사 기록 단백질 합계 (Map)
  const [loadError, setLoadError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [period, setPeriod] = useState('4w');
  const [showAll, setShowAll] = useState(false); // 33일차: 기록 목록은 최근 7일만, 누르면 전체
  // 💉·부작용 표시는 GLP-1 모드일 때만
  const { profile } = useProfile();
  const isGlp1 = profile?.mode === 'GLP-1';

  const load = useCallback(async () => {
    try {
      const all = await loadDailyRecords(); // 전체 (시작 체중 계산에 필요)
      setRecords(all);
      setLoadError(false);
      // 단백질은 식사 기록 합계를 쓴다 (못 불러오면 예전에 직접 입력한 값만 보여줌)
      try {
        const meals = all.length ? await loadMeals({ from: all[0].date }) : [];
        const byDate = new Map();
        for (const m of meals) byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
        setMealProtein(new Map([...byDate].map(([date, list]) => [date, mealTotals(list).proteinG])));
      } catch (e) {
        setMealProtein(null);
      }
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

  // 목록: 하루 기록 + (GLP-1 모드) 기록은 없지만 💉를 보여줄 날짜의 빈 줄.
  // 빈 줄은 목록에만 넣는다 (요약·평균·그래프는 records 만 씀, DB 에도 저장 안 함).
  // profile 이 바뀌면(내 정보에서 주사 주기 저장) 바로 다시 계산된다.
  const listData = useMemo(() => {
    if (!records) return [];
    const rows = [...records];
    // 마지막 맞은 날 + 지난 주기 시작일 중 가장 이른 날 (지난 주기의 💉 날짜도 목록에 남게)
    const base = firstInjectionStart(profile) ?? profile?.injectionBaseDate;
    if (isGlp1) {
      const starts = [records[0]?.date, base].filter(Boolean).sort();
      if (starts.length) {
        const has = new Set(records.map((r) => r.date));
        for (const date of injectionDatesBetween(starts[0], today, records, profile, today)) {
          if (!has.has(date)) rows.push(emptyRow(date));
        }
        rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      }
    }
    return rows.reverse();
  }, [records, profile, isGlp1, today]);
  const RECENT_ROWS = 7;
  const shownData = showAll ? listData : listData.slice(0, RECENT_ROWS);
  const hiddenCount = listData.length - shownData.length;

  // 줄을 누르면 오늘 기록 탭에서 그 날짜를 연다 (t: 같은 날짜를 다시 눌러도 열리게)
  function openRecord(date) {
    router.navigate({ pathname: '/', params: { date, t: String(Date.now()) } });
  }

  const isFirstLoading = records === null && !loadError;
  const hasRecords = (records?.length ?? 0) > 0; // 요약·그래프는 진짜 기록이 있을 때만

  const header = (
    <View>
      {/* 33일차: 위 버튼 3개 = 아이콘 타일 (주간 리포트 · 몸 사진(24일차) · 인바디(25일차)) */}
      <View style={styles.topButtons}>
        {[
          ['주간 리포트', 'chart-box-outline', '/weekly-report'],
          ['몸 사진', 'camera-outline', '/body-photos'],
          ['인바디', 'scale-bathroom', '/inbody'],
        ].map(([label, icon, path]) => (
          <Pressable
            key={path}
            onPress={() => router.push(path)}
            style={({ pressed }) => [styles.tile, pressed && styles.weeklyPressed]}
            accessibilityRole="button"
          >
            <View style={styles.tileIcon}>
              <MaterialCommunityIcons name={icon} size={22} color={colors.primary} />
            </View>
            <Text style={styles.tileText}>{label}</Text>
          </Pressable>
        ))}
      </View>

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

          <Text style={styles.sectionTitle}>
            {showAll ? `기록 (${records.length}일)` : '최근 기록'}
          </Text>
        </>
      ) : null}
    </View>
  );

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={shownData}
      keyExtractor={(r) => r.date}
      renderItem={({ item, index }) => (
        <RecordRow
          record={item}
          first={index === 0}
          last={index === shownData.length - 1}
          // 식사 기록이 있는 날은 식사 합계, 없는 날만 예전에 직접 입력한 값
          proteinG={mealProtein?.has(item.date) ? mealProtein.get(item.date) : item.proteinG ?? null}
          onPress={openRecord}
          showGlp1={isGlp1}
          // 💉: 내 정보의 주사 주기 기준 (lib/injection-schedule). 예전 체크는 화면에서만 걸러 보여 줌
          injection={showInjectionOn(item.date, item.injection, profile, today)}
        />
      )}
      // 내 정보에서 주사 주기·모드를 바꾸고 돌아오면 목록을 바로 다시 그림
      extraData={profile}
      ListHeaderComponent={header}
      ListFooterComponent={
        listData.length > RECENT_ROWS ? (
          <Pressable
            onPress={() => setShowAll((v) => !v)}
            style={({ pressed }) => [styles.moreButton, pressed && styles.weeklyPressed]}
            accessibilityRole="button"
          >
            <Text style={styles.moreText}>{showAll ? '최근 7일만 보기 ▴' : `이전 기록 ${hiddenCount}일 더 보기 ▾`}</Text>
          </Pressable>
        ) : null
      }
      ListEmptyComponent={
        isFirstLoading ? (
          <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />
        ) : records !== null ? (
          <Text style={styles.empty}>
            아직 기록이 없어요.{'\n'}오늘 기록 탭에서 첫 기록을 남겨보세요.
          </Text>
        ) : null
      }
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 32, flexGrow: 1 },

  weeklyPressed: { opacity: 0.85 },
  topButtons: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  flex: { flex: 1 },
  tile: { flex: 1, backgroundColor: colors.card, borderRadius: 18, paddingVertical: 14, alignItems: 'center', gap: 6 },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileText: { fontSize: 14, fontWeight: '700', color: colors.text },

  error: { marginBottom: 12, fontSize: 15, fontWeight: '600', color: '#C62828', textAlign: 'center' },

  card: { backgroundColor: colors.card, borderRadius: 20, padding: 18, marginBottom: 12 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  // 33일차: 기간 고르기 = 회색 바탕 위 흰 칸 (세그먼트)
  periods: { flexDirection: 'row', backgroundColor: colors.background, borderRadius: 10, padding: 3 },
  periodButton: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8 },
  periodSelected: { backgroundColor: colors.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  periodText: { fontSize: 13, fontWeight: '600', color: colors.subText },
  periodTextSelected: { color: colors.text, fontWeight: '800' },

  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.text, marginTop: 8, marginBottom: 8, marginLeft: 4 },

  moreButton: {
    marginTop: 10,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { fontSize: 14, fontWeight: '700', color: colors.subText },
  loading: { marginTop: 60 },
  empty: { marginTop: 60, fontSize: 17, lineHeight: 26, color: colors.subText, textAlign: 'center' },
});
