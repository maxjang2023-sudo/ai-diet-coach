import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { colors } from '../constants/theme';
import { addDays, formatDayWithWeekday, formatMonthDay, formatWeekRange, isDateKey, seoulTodayKey, startOfWeek } from '../lib/date';
import { formatNumber, formatSigned } from '../lib/number-input';
import { useProfile } from '../lib/profile';
import { loadDailyRecords, loadExerciseLogs, loadMeals } from '../lib/storage';
import { useNutritionTargets } from '../lib/use-nutrition-targets';
import { buildWeeklyReport, WEEK_DAYS } from '../lib/weekly-report';

// "주간 리포트" 화면: 리포트 탭 버튼 또는 주간 리포트 알림으로 연다.
//   /weekly-report               → 이번 주
//   /weekly-report?week=2026-11-30 → 그 주 (월요일 날짜)
// 한 주 = 월~일, 날짜는 서울 시간 기준. 계산은 lib/weekly-report.js. 숫자와 사실만 보여 준다.

const NO_RECORD = '기록 없음';

function n(value, decimals = 1) {
  return value === null || value === undefined ? null : formatNumber(value, decimals);
}

function daysText(days) {
  return `기록한 날 ${days}/${WEEK_DAYS}일`;
}

export default function WeeklyReportScreen() {
  const { week, t } = useLocalSearchParams();
  const thisWeekStart = startOfWeek(seoulTodayKey());

  const [weekStart, setWeekStart] = useState(() =>
    isDateKey(week) && startOfWeek(week) <= thisWeekStart ? startOfWeek(week) : thisWeekStart
  );
  // 알림을 눌러 다시 열렸을 때 (t 가 바뀜) 그 주로 이동
  useEffect(() => {
    if (isDateKey(week) && startOfWeek(week) <= startOfWeek(seoulTodayKey())) setWeekStart(startOfWeek(week));
  }, [week, t]);

  const { profile } = useProfile();
  const isGlp1 = profile?.mode === 'GLP-1';
  const { targets } = useNutritionTargets();

  const [data, setData] = useState(null); // { weekStart, records, meals, exercises }
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (start) => {
    const range = { from: addDays(start, -7), to: addDays(start, 6) }; // 지난주 월요일 ~ 이번 주 일요일
    const [records, meals, exercises] = await Promise.all([
      loadDailyRecords(range),
      loadMeals(range),
      loadExerciseLogs(range),
    ]);
    return { weekStart: start, records, meals, exercises };
  }, []);

  useEffect(() => {
    let active = true;
    setError(false);
    load(weekStart)
      .then((d) => active && setData(d))
      .catch(() => active && setError(true));
    return () => {
      active = false;
    };
  }, [weekStart, load]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      setData(await load(weekStart));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setRefreshing(false);
    }
  }

  const ready = data !== null && data.weekStart === weekStart;
  const report = useMemo(
    // profile: 주사 날짜(💉)를 내 정보의 주사 주기로 → 내 정보에서 바꾸면 바로 다시 계산
    () => (ready ? buildWeeklyReport({ weekStart, today: seoulTodayKey(), ...data, profile }) : null),
    [ready, weekStart, data, profile]
  );

  const canGoNext = weekStart < thisWeekStart;
  const weekEnd = addDays(weekStart, 6);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="never"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
    >
      {/* 주 이동: < 이전 주 | 2026.11.30 ~ 12.06 | 다음 주 > */}
      <View style={styles.nav}>
        <Pressable
          onPress={() => setWeekStart(addDays(weekStart, -7))}
          style={({ pressed }) => [styles.navButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="이전 주"
          hitSlop={6}
        >
          <Text style={styles.navText}>‹ 이전 주</Text>
        </Pressable>
        <View style={styles.navCenter}>
          <Text style={styles.range}>{formatWeekRange(weekStart, weekEnd)}</Text>
          {weekStart === thisWeekStart ? <Text style={styles.badge}>진행 중</Text> : null}
        </View>
        <Pressable
          onPress={() => canGoNext && setWeekStart(addDays(weekStart, 7))}
          disabled={!canGoNext}
          style={({ pressed }) => [styles.navButton, !canGoNext && styles.disabled, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="다음 주"
          accessibilityState={{ disabled: !canGoNext }}
          hitSlop={6}
        >
          <Text style={styles.navText}>다음 주 ›</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>기록을 불러오지 못했어요. 아래로 당겨 다시 시도해 주세요.</Text> : null}

      {!report ? (
        error ? null : <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />
      ) : (
        <ReportBody report={report} targets={targets} isGlp1={isGlp1} />
      )}
    </ScrollView>
  );
}

function ReportBody({ report, targets, isGlp1 }) {
  const { current: c, previous: p } = report;
  const w = c.weight;

  return (
    <>
      <Section title="체중" days={w.days}>
        {w.days ? (
          <>
            <Row label="이번 주 평균" value={`${n(w.average)}kg`} />
            <Row label="지난주 평균" value={p.weight.average === null ? NO_RECORD : `${n(p.weight.average)}kg`} />
            <Row
              label="변화"
              value={
                p.weight.average === null ? '—' : `${formatSigned(w.average - p.weight.average, 1)}kg`
              }
            />
            <Row
              label="첫 기록 → 마지막 기록"
              value={`${formatMonthDay(w.first.date)} ${n(w.first.weight)} → ${formatMonthDay(w.last.date)} ${n(w.last.weight)}kg`}
            />
          </>
        ) : (
          <Empty />
        )}
      </Section>

      <Section title="칼로리" days={c.kcal.days}>
        <Row label="하루 평균 섭취" value={c.kcal.average === null ? NO_RECORD : `${n(c.kcal.average, 0)}kcal`} />
        <Row label="목표 칼로리" value={targets ? `${n(targets.targetKcal, 0)}kcal` : '—'} />
        <Text style={styles.note}>식사를 기록한 날만으로 평균 · 목표는 지금 기준</Text>
      </Section>

      <Section title="단백질" days={c.protein.days}>
        <Row label="하루 평균" value={c.protein.average === null ? NO_RECORD : `${n(c.protein.average, 0)}g`} />
        <Row label="목표 단백질" value={targets ? `${n(targets.protein.targetG, 0)}g` : '—'} />
        <Text style={styles.note}>식사 기록 합계 (식사 기록이 없는 날은 오늘 기록 탭에 적은 값)</Text>
      </Section>

      <Section title="운동" days={c.exercise.days} daysLabel="운동한 날">
        {c.exercise.count ? (
          <>
            <Row label="근력운동 한 날" value={`${c.exercise.strengthDays}일`} />
            <Row
              label="유산소·하이록스"
              value={
                c.exercise.cardioMin === null && c.exercise.cardioKm === null
                  ? NO_RECORD
                  : [
                      c.exercise.cardioMin === null ? null : `${n(c.exercise.cardioMin, 0)}분`,
                      c.exercise.cardioKm === null ? null : `${n(c.exercise.cardioKm, 1)}km`,
                    ]
                      .filter(Boolean)
                      .join(' · ')
              }
            />
            <Row label="전체 운동" value={`${c.exercise.count}회`} />
          </>
        ) : (
          <Empty />
        )}
      </Section>

      <Section title="생활">
        <Row label="물 평균" value={avgText(c.water, 'L', 1)} />
        <Row label="수면 평균" value={avgText(c.sleep, '시간', 1)} />
      </Section>

      {isGlp1 ? (
        <Section title="GLP-1">
          <Text style={styles.subTitle}>부작용 항목별 평균 (0~3)</Text>
          {c.sideEffects.map((s) => (
            <Row key={s.key} label={s.label} value={avgText(s, '', 1)} />
          ))}
          <Text style={[styles.subTitle, styles.gapTop]}>주사한 날</Text>
          <Text style={styles.value}>
            {c.injectionDates.length ? c.injectionDates.map(formatDayWithWeekday).join(', ') : NO_RECORD}
          </Text>
        </Section>
      ) : null}

      <View style={styles.changes}>
        <Text style={styles.changesTitle}>지난주 대비</Text>
        <Text style={styles.changesText}>
          {report.changes.length ? report.changes.map((x) => x.text).join(' · ') : '비교할 기록이 없어요'}
        </Text>
      </View>
    </>
  );
}

// "1.8L (5/7일)" 또는 "기록 없음"
function avgText(stat, unit, decimals) {
  if (stat.average === null) return NO_RECORD;
  return `${n(stat.average, decimals)}${unit} (${stat.days}/${WEEK_DAYS}일)`;
}

function Section({ title, days, daysLabel = '기록한 날', children }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{title}</Text>
        {days === undefined ? null : (
          <Text style={styles.days}>{daysLabel === '기록한 날' ? daysText(days) : `${daysLabel} ${days}/${WEEK_DAYS}일`}</Text>
        )}
      </View>
      {children}
    </View>
  );
}

function Row({ label, value }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function Empty() {
  return <Text style={styles.empty}>{NO_RECORD}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 40 },

  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 10,
    marginBottom: 12,
  },
  navButton: {
    paddingHorizontal: 10,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: { fontSize: 15, fontWeight: '600', color: colors.primary },
  navCenter: { flex: 1, alignItems: 'center' },
  range: { fontSize: 16, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  badge: { marginTop: 3, fontSize: 13, fontWeight: '700', color: colors.primary },
  disabled: { opacity: 0.3 },
  pressed: { opacity: 0.6 },

  error: { marginBottom: 12, fontSize: 15, fontWeight: '600', color: '#C62828', textAlign: 'center' },
  loading: { marginTop: 60 },

  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 12 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  days: { fontSize: 13, color: colors.subText },
  subTitle: { fontSize: 14, color: colors.subText, marginTop: 4, marginBottom: 2 },
  gapTop: { marginTop: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 5, gap: 12 },
  label: { fontSize: 16, color: colors.subText },
  value: { flexShrink: 1, textAlign: 'right', fontSize: 16, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
  note: { marginTop: 4, fontSize: 12, color: colors.subText },
  empty: { fontSize: 16, color: colors.subText, paddingVertical: 4 },

  changes: { backgroundColor: colors.primaryLight, borderRadius: 14, padding: 16, marginBottom: 12 },
  changesTitle: { fontSize: 16, fontWeight: '700', color: colors.primary, marginBottom: 6 },
  changesText: { fontSize: 16, lineHeight: 24, color: colors.text },
});
