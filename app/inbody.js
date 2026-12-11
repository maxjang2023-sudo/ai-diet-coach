import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import InbodyChart from '../components/inbody-chart';
import { colors } from '../constants/theme';
import { formatDayWithWeekday, formatKoreanDate, todayKey } from '../lib/date';

// 올해 기록은 "12월 25일 (수)", 다른 해 기록은 "2024년 12월 25일 (수)"
const dayText = (d) => (d.slice(0, 4) === todayKey().slice(0, 4) ? formatDayWithWeekday(d) : formatKoreanDate(d));
import { pickPhoto } from '../lib/food-photo';
import { analyzeInbodySheet, CHART_KEYS, fieldOf, INBODY_FIELDS, loadInbodyRecords, shrinkSheet } from '../lib/inbody';
import { formatNumber, formatSigned } from '../lib/number-input';

// 인바디 (25일차): 리포트 탭 → "인바디".
//   맨 위: 결과지 찍기 / 앨범에서 고르기 / 직접 입력
//     결과지 사진 → AI 가 인쇄된 숫자만 읽음(lib/inbody) → 입력 화면(app/inbody-form)에 채워서 열기 → 확인 후 저장
//   변화: 칸 고르기(체중·골격근량·체지방량·체지방률) → 그래프 + 처음 대비 변화 숫자
//   기록 목록: 누르면 수정. 판정 문구 없음 (숫자만)

export default function InbodyScreen() {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [metric, setMetric] = useState('skeletalMuscleKg');
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      setRecords(await loadInbodyRecords());
      setError('');
    } catch {
      setRecords((r) => r ?? []);
      setError('기록을 불러오지 못했어요. 아래로 당겨 다시 시도해 주세요.');
    }
  }, []);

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

  async function readSheet(source) {
    setMessage('');
    let photo;
    try {
      photo = await pickPhoto(source);
    } catch (e) {
      setMessage(e.message);
      return;
    }
    if (!photo) return;
    setReading(true);
    try {
      const base64 = await shrinkSheet(photo);
      const result = await analyzeInbodySheet(base64);
      if (result.found === 0) {
        setMessage(result.reason || '결과지에서 숫자를 찾지 못했어요. 더 밝고 반듯하게 찍거나 직접 입력해 주세요.');
        return;
      }
      router.push({
        pathname: '/inbody-form',
        params: { prefill: JSON.stringify({ date: result.date, values: result.values }), remaining: String(result.remaining ?? '') },
      });
    } catch (e) {
      setMessage(e.message || '결과지를 읽지 못했어요.');
    } finally {
      setReading(false);
    }
  }

  const field = fieldOf(metric);
  const points = useMemo(
    () => (records ?? []).filter((r) => r[metric] !== null).map((r) => ({ date: r.date, value: r[metric] })),
    [records, metric]
  );
  const change = points.length >= 2 ? points[points.length - 1].value - points[0].value : null;
  const fmt = (f, v) => (v === null ? '—' : `${formatNumber(v, f.decimals)}${f.unit ? ` ${f.unit}` : ''}`);

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="never"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
    >
      <View style={styles.addRow}>
        <AddButton icon="camera-outline" label="결과지 찍기" onPress={() => readSheet('camera')} disabled={reading} primary />
        <AddButton icon="image-outline" label="앨범에서" onPress={() => readSheet('library')} disabled={reading} />
        <AddButton icon="pencil-outline" label="직접 입력" onPress={() => router.push('/inbody-form')} disabled={reading} />
      </View>
      {reading ? (
        <View style={styles.reading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.readingText}>결과지를 읽고 있어요…</Text>
        </View>
      ) : null}
      <Text style={styles.note}>결과지 사진은 숫자만 읽고 저장하지 않아요. 읽은 숫자는 저장 전에 꼭 확인해 주세요.</Text>
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {records === null ? (
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      ) : records.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <MaterialCommunityIcons name="scale-bathroom" size={30} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>첫 인바디를 기록해 보세요</Text>
          <Text style={styles.empty}>결과지를 찍으면 골격근량·체지방 등 8가지 숫자를 읽어 와요.{'\n'}기록이 2번 이상 쌓이면 변화 그래프가 나와요.</Text>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>변화</Text>
            <View style={styles.segment}>
              {CHART_KEYS.map((k) => {
                const on = k === metric;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setMetric(k)}
                    style={[styles.segItem, on && styles.segItemOn]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[styles.segText, on && styles.segTextOn]} numberOfLines={1}>
                      {fieldOf(k).label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {change !== null ? (
              <Text style={styles.change}>
                처음 대비 {formatSigned(change, field.decimals)}
                {field.unit ? ` ${field.unit}` : ''}
                <Text style={styles.changeSub}>  ({dayText(points[0].date)} → {dayText(points[points.length - 1].date)})</Text>
              </Text>
            ) : null}
            <InbodyChart points={points} />
          </View>

          {[...records].reverse().map((r) => (
            <Pressable
              key={r.id}
              onPress={() => router.push({ pathname: '/inbody-form', params: { id: String(r.id) } })}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`${dayText(r.date)} 인바디 기록, 누르면 수정`}
            >
              <View style={styles.recordHead}>
                <Text style={styles.cardTitle}>{dayText(r.date)}</Text>
                <MaterialCommunityIcons name="chevron-right" size={22} color={colors.subText} />
              </View>
              <View style={styles.grid}>
                {INBODY_FIELDS.filter((f) => r[f.key] !== null).map((f) => (
                  <View key={f.key} style={styles.cell}>
                    <Text style={styles.cellLabel}>{f.label}</Text>
                    <Text style={styles.cellValue}>{fmt(f, r[f.key])}</Text>
                  </View>
                ))}
              </View>
            </Pressable>
          ))}
        </>
      )}
    </ScrollView>
  );
}

function AddButton({ icon, label, onPress, disabled, primary }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.addButton, primary && styles.addPrimary, (pressed || disabled) && styles.pressed]}
      accessibilityRole="button"
    >
      <View style={[styles.addIcon, primary && styles.addIconPrimary]}>
        <MaterialCommunityIcons name={icon} size={22} color={primary ? '#fff' : colors.primary} />
      </View>
      <Text style={styles.addText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 48 },
  pressed: { opacity: 0.7 },
  addRow: { flexDirection: 'row', gap: 8 },
  // 디자인 (33일차): 리포트 탭 타일처럼 흰 카드 + 동그란 아이콘 (결과지 찍기만 채운 아이콘)
  addButton: { flex: 1, borderRadius: 18, backgroundColor: colors.card, paddingVertical: 14, alignItems: 'center', gap: 6 },
  addPrimary: {},
  addIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addIconPrimary: { backgroundColor: colors.primary },
  addText: { fontSize: 14, fontWeight: '700', color: colors.text },
  reading: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  readingText: { fontSize: 16, color: colors.text },
  note: { marginTop: 8, marginBottom: 12, fontSize: 12, lineHeight: 17, color: colors.subText, textAlign: 'center' },
  error: { marginBottom: 12, fontSize: 15, fontWeight: '600', color: '#C62828', textAlign: 'center' },
  loading: { marginTop: 32 },
  emptyCard: { backgroundColor: colors.card, borderRadius: 20, paddingVertical: 28, paddingHorizontal: 20, alignItems: 'center' },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: 6 },
  empty: { fontSize: 13, lineHeight: 19, color: colors.subText, textAlign: 'center' },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 18, marginBottom: 12 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  segment: { flexDirection: 'row', backgroundColor: colors.background, borderRadius: 10, padding: 3, marginVertical: 12 },
  segItem: { flex: 1, minHeight: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  segItemOn: { backgroundColor: colors.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  segText: { fontSize: 14, color: colors.subText, fontWeight: '600' },
  segTextOn: { color: colors.text },
  change: { fontSize: 20, fontWeight: '700', color: colors.text, marginBottom: 8 },
  changeSub: { fontSize: 13, fontWeight: '400', color: colors.subText },
  recordHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '48.5%', backgroundColor: colors.background, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  cellLabel: { fontSize: 12, color: colors.subText },
  cellValue: { marginTop: 2, fontSize: 17, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
});
