import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';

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
      {/* 주 이동 (33일차): 날짜 바처럼 카드 없이 ‹ 기간 › */}
      <View style={styles.nav}>
        <Pressable
          onPress={() => setWeekStart(addDays(weekStart, -7))}
          style={({ pressed }) => [styles.navButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="이전 주"
          hitSlop={6}
        >
          <MaterialCommunityIcons name="chevron-left" size={24} color={colors.text} />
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
          <MaterialCommunityIcons name="chevron-right" size={24} color={colors.text} />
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
  const weekDiff = w.days && p.weight.average !== null ? w.average - p.weight.average : null;
  const cardio = [
    c.exercise.cardioMin === null ? null : `${n(c.exercise.cardioMin, 0)}분`,
    c.exercise.cardioKm === null ? null : `${n(c.exercise.cardioKm, 1)}km`,
  ].filter(Boolean);

  return (
    <>
      {/* 지난주 대비 한 줄 요약 (맨 위로) */}
      <View style={styles.changes}>
        <Text style={styles.changesTitle}>지난주 대비</Text>
        {report.changes.length ? (
          <View style={styles.changeChips}>
            {report.changes.map((x) => (
              <View key={x.key} style={styles.changeChip}>
                <Text style={styles.changeChipText}>{x.text}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.changesText}>비교할 기록이 없어요</Text>
        )}
      </View>

      <Section title="체중" icon="scale-bathroom" days={w.days}>
        {w.days ? (
          <>
            <View style={styles.heroRow}>
              <View>
                <Text style={styles.heroLabel}>이번 주 평균</Text>
                <Text style={styles.hero}>
                  {n(w.average)}
                  <Text style={styles.heroUnit}> kg</Text>
                </Text>
              </View>
              <View style={styles.chip}>
                <Text style={styles.chipText}>{weekDiff === null ? '지난주 기록 없음' : `${formatSigned(weekDiff, 1)}kg`}</Text>
              </View>
            </View>
            <Row label="지난주 평균" value={p.weight.average === null ? NO_RECORD : `${n(p.weight.average)}kg`} />
            <Row
              label="첫 기록 → 마지막"
              value={`${formatMonthDay(w.first.date)} ${n(w.first.weight)} → ${formatMonthDay(w.last.date)} ${n(w.last.weight)}kg`}
            />
          </>
        ) : (
          <Empty />
        )}
      </Section>

      {/* 칼로리 · 단백질: 두 칸 (평균 / 목표 + 막대) */}
      <View style={styles.pair}>
        <GoalTile
          title="칼로리"
          days={c.kcal.days}
          value={c.kcal.average}
          target={targets?.targetKcal}
          unit="kcal"
        />
        <GoalTile
          title="단백질"
          days={c.protein.days}
          value={c.protein.average}
          target={targets?.protein?.targetG}
          unit="g"
        />
      </View>
      <Text style={styles.pairNote}>식사를 기록한 날만으로 평균 · 목표는 지금 기준</Text>

      <Section title="운동" icon="dumbbell" days={c.exercise.days} daysLabel="운동한 날">
        <View style={styles.tiles}>
          <Tile label="근력" value={`${c.exercise.strengthDays ?? 0}`} unit="일" />
          <Tile label="유산소" value={cardio.length ? cardio.join(' · ') : '0'} unit={cardio.length ? '' : '분'} />
          <Tile label="전체" value={`${c.exercise.count ?? 0}`} unit="회" />
        </View>
      </Section>

      <Section title="생활" icon="weather-night">
        <View style={styles.tiles}>
          <Tile label="물 평균" value={c.water.average === null ? '—' : n(c.water.average, 1)} unit="L" sub={`${c.water.days}/${WEEK_DAYS}일`} />
          <Tile label="수면 평균" value={c.sleep.average === null ? '—' : n(c.sleep.average, 1)} unit="시간" sub={`${c.sleep.days}/${WEEK_DAYS}일`} />
        </View>
      </Section>

      {isGlp1 ? (
        <Section title="GLP-1" icon="needle">
          <Text style={styles.subTitle}>부작용 평균 (0~3)</Text>
          {c.sideEffects.map((s) => (
            <View key={s.key} style={styles.seRow}>
              <Text style={styles.seLabel}>{s.label}</Text>
              <View style={styles.seTrack}>
                {s.average !== null ? <View style={[styles.seFill, { width: `${Math.min(100, (s.average / 3) * 100)}%` }]} /> : null}
              </View>
              <Text style={styles.seValue}>{s.average === null ? '—' : n(s.average, 1)}</Text>
            </View>
          ))}
          <Text style={[styles.subTitle, styles.gapTop]}>주사한 날</Text>
          <Text style={styles.injText}>
            {c.injectionDates.length ? c.injectionDates.map(formatDayWithWeekday).join(', ') : NO_RECORD}
          </Text>
        </Section>
      ) : null}
    </>
  );
}

// 평균 / 목표 칸 (막대는 목표 대비 비율, 판정 문구 없음)
function GoalTile({ title, days, value, target, unit }) {
  const ratio = value !== null && value !== undefined && target ? Math.min(1, value / target) : 0;
  return (
    <View style={styles.goal}>
      <View style={styles.goalHead}>
        <Text style={styles.goalTitle}>{title}</Text>
        <Text style={styles.days}>{days}/{WEEK_DAYS}일</Text>
      </View>
      <Text style={styles.goalValue}>
        {value === null || value === undefined ? '—' : n(value, 0)}
        <Text style={styles.goalUnit}> {unit}</Text>
      </Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%` }]} />
      </View>
      <Text style={styles.goalTarget}>목표 {target ? `${n(target, 0)}${unit}` : '—'}</Text>
    </View>
  );
}

function Tile({ label, value, unit, sub }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit && value !== '—' ? <Text style={styles.tileUnit}> {unit}</Text> : null}
      </Text>
      {sub ? <Text style={styles.tileSub}>{sub}</Text> : null}
    </View>
  );
}

function Section({ title, icon, days, daysLabel = '기록한 날', children }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardTitleRow}>
          {icon ? (
            <View style={styles.cardIcon}>
              <MaterialCommunityIcons name={icon} size={16} color={colors.primary} />
            </View>
          ) : null}
          <Text style={styles.cardTitle}>{title}</Text>
        </View>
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

// 디자인 (33일차): 다른 탭과 같은 흰 카드(둥글기 20) · 아이콘 제목 · 숫자 칸
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },

  nav: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  navButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navCenter: { flex: 1, alignItems: 'center' },
  range: { fontSize: 17, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  badge: {
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.primaryLight,
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  disabled: { opacity: 0.3 },
  pressed: { opacity: 0.6 },

  error: { marginBottom: 12, fontSize: 15, fontWeight: '600', color: '#C62828', textAlign: 'center' },
  loading: { marginTop: 60 },

  changes: { backgroundColor: colors.primaryLight, borderRadius: 20, padding: 16, marginBottom: 12 },
  changesTitle: { fontSize: 13, fontWeight: '800', color: colors.primary, marginBottom: 4 },
  changesText: { fontSize: 15, lineHeight: 22, color: colors.text },
  changeChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  changeChip: { paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: colors.card, justifyContent: 'center' },
  changeChipText: { fontSize: 13, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },

  card: { backgroundColor: colors.card, borderRadius: 20, padding: 18, marginBottom: 12 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  days: { fontSize: 12, color: colors.subText },

  heroRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 8 },
  heroLabel: { fontSize: 13, color: colors.subText },
  hero: { fontSize: 30, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  heroUnit: { fontSize: 15, fontWeight: '700', color: colors.subText },
  chip: { paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: colors.background, justifyContent: 'center' },
  chipText: { fontSize: 14, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },

  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 8,
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  label: { fontSize: 14, color: colors.subText },
  value: { flexShrink: 1, textAlign: 'right', fontSize: 14, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  empty: { fontSize: 15, color: colors.subText, paddingVertical: 4 },

  pair: { flexDirection: 'row', gap: 10 },
  goal: { flex: 1, backgroundColor: colors.card, borderRadius: 20, padding: 16 },
  goalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  goalTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  goalValue: { marginTop: 8, fontSize: 24, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  goalUnit: { fontSize: 13, fontWeight: '600', color: colors.subText },
  track: { marginTop: 8, height: 6, borderRadius: 3, backgroundColor: colors.background, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
  goalTarget: { marginTop: 6, fontSize: 12, color: colors.subText },
  pairNote: { marginTop: 6, marginBottom: 12, marginLeft: 4, fontSize: 12, color: colors.subText },

  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, backgroundColor: colors.background, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 10, alignItems: 'center' },
  tileLabel: { fontSize: 12, color: colors.subText },
  tileValue: { marginTop: 4, fontSize: 20, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  tileUnit: { fontSize: 12, fontWeight: '600', color: colors.subText },
  tileSub: { marginTop: 2, fontSize: 11, color: colors.subText },

  subTitle: { fontSize: 13, color: colors.subText, marginBottom: 6 },
  gapTop: { marginTop: 12 },
  seRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  seLabel: { width: 64, fontSize: 14, color: colors.text },
  seTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.background, overflow: 'hidden' },
  seFill: { height: 6, borderRadius: 3, backgroundColor: colors.warningText ?? colors.primary },
  seValue: { width: 30, textAlign: 'right', fontSize: 14, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  injText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.text },
});
