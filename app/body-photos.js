import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { colors } from '../constants/theme';
import { formatDayWithWeekday } from '../lib/date';
import { deleteBodyPhoto, loadBodyPhotoDays, POSES, signedUrls } from '../lib/body-photos';
import { rescheduleBodyPhotoReminders } from '../lib/notifications';

// 몸 사진 (24일차): 리포트 탭 → "몸 사진".
//   맨 위: 사진 찍기 버튼 / 비교 (자세 고르기 → 처음·최근 날짜 사진을 나란히, 날짜를 눌러 바꿈)
//   아래: 날짜별 앞·옆·뒤 사진. 사진을 길게 누르면 지우기.
//   사진은 본인만 볼 수 있는 저장소에 있고, 보여 줄 때 1시간짜리 임시 주소를 만든다.

export default function BodyPhotosScreen() {
  const [days, setDays] = useState(null); // null = 불러오는 중
  const [urls, setUrls] = useState({});
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [pose, setPose] = useState('front');
  const [pick, setPick] = useState({ before: null, after: null }); // 비교 날짜 (null = 처음·최근)

  const load = useCallback(async () => {
    try {
      const list = await loadBodyPhotoDays();
      setDays(list);
      setError('');
      const paths = list.flatMap((d) => Object.values(d.photos).map((p) => p.path));
      setUrls(await signedUrls(paths));
    } catch {
      setDays((d) => d ?? []);
      setError('사진을 불러오지 못했어요. 아래로 당겨 다시 시도해 주세요.');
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

  // 비교: 이 자세 사진이 있는 날짜들 (오래된 순)
  const poseDays = useMemo(
    () => (days ?? []).filter((d) => d.photos[pose]).map((d) => d.date).sort(),
    [days, pose]
  );
  const before = poseDays.includes(pick.before) ? pick.before : poseDays[0] ?? null;
  const after = poseDays.includes(pick.after) ? pick.after : poseDays[poseDays.length - 1] ?? null;
  const photoOn = (date) => days?.find((d) => d.date === date)?.photos[pose] ?? null;

  function confirmDelete(photo) {
    Alert.alert('이 사진을 지울까요?', `${formatDayWithWeekday(photo.date)} · ${POSES.find((p) => p.key === photo.pose)?.label}모습\n지우면 되돌릴 수 없어요.`, [
      { text: '취소', style: 'cancel' },
      {
        text: '지우기',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteBodyPhoto(photo);
            rescheduleBodyPhotoReminders().catch(() => {});
            load();
          } catch (e) {
            Alert.alert('지우지 못했어요', e.message);
          }
        },
      },
    ]);
  }

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="never"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
    >
      <Pressable
        onPress={() => router.push('/body-photo-camera')}
        style={({ pressed }) => [styles.shootButton, pressed && styles.pressed]}
        accessibilityRole="button"
      >
        <MaterialCommunityIcons name="camera-outline" size={24} color="#fff" />
        <Text style={styles.shootText}>오늘 몸 사진 찍기</Text>
      </Pressable>
      {days?.length ? <Text style={styles.note}>사진은 본인만 볼 수 있어요. 같은 시간·같은 옷·같은 장소에서 찍으면 비교하기 좋아요.</Text> : <View style={styles.gap} />}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {days === null ? (
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      ) : days.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <MaterialCommunityIcons name="human" size={32} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>첫 몸 사진을 남겨 보세요</Text>
          <View style={styles.tips}>
            {[
              ['account-multiple-outline', '앞 · 옆 · 뒤 3장을 한 번에'],
              ['timer-outline', '혼자 찍어도 타이머·음성 안내'],
              ['tshirt-crew-outline', '같은 시간·옷·장소에서 찍으면 비교가 쉬워요'],
              ['lock-outline', '사진은 본인만 볼 수 있어요'],
            ].map(([icon, text]) => (
              <View key={text} style={styles.tip}>
                <MaterialCommunityIcons name={icon} size={18} color={colors.subText} />
                <Text style={styles.tipText}>{text}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : (
        <>
          {/* 비교 */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>비교</Text>
            <View style={styles.segment}>
              {POSES.map((p) => {
                const on = p.key === pose;
                return (
                  <Pressable
                    key={p.key}
                    onPress={() => setPose(p.key)}
                    style={[styles.segItem, on && styles.segItemOn]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[styles.segText, on && styles.segTextOn]}>{p.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {poseDays.length === 0 ? (
              <Text style={styles.empty}>이 자세 사진이 아직 없어요.</Text>
            ) : (
              <>
                <View style={styles.compareRow}>
                  {[
                    ['before', before],
                    ['after', after],
                  ].map(([which, date]) => {
                    const p = photoOn(date);
                    return (
                      <View key={which} style={styles.compareCol}>
                        <Text style={styles.compareLabel}>{which === 'before' ? '처음' : '최근'}</Text>
                        {p && urls[p.path] ? (
                          <Image source={{ uri: urls[p.path] }} style={styles.compareImage} resizeMode="cover" accessibilityLabel={`${formatDayWithWeekday(date)} 사진`} />
                        ) : (
                          <View style={[styles.compareImage, styles.placeholder]} />
                        )}
                        <Text style={styles.compareDate}>{date ? formatDayWithWeekday(date) : ''}</Text>
                      </View>
                    );
                  })}
                </View>
                {poseDays.length > 2 ? (
                  <>
                    <Text style={styles.chipHint}>날짜를 눌러 바꾸기 (처음 / 최근)</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                      {poseDays.map((d) => {
                        const tag = d === before ? '처음' : d === after ? '최근' : null;
                        return (
                          <Pressable
                            key={d}
                            onPress={() =>
                              setPick((prev) =>
                                d < (after ?? '') ? { ...prev, before: d } : { ...prev, after: d }
                              )
                            }
                            style={[styles.chip, tag && styles.chipOn]}
                            accessibilityRole="button"
                          >
                            <Text style={[styles.chipText, tag && styles.chipTextOn]}>
                              {d.slice(5).replace('-', '/')}
                              {tag ? ` ${tag}` : ''}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  </>
                ) : null}
              </>
            )}
          </View>

          {/* 날짜별 */}
          {days.map((d) => (
            <View key={d.date} style={styles.card}>
              <Text style={styles.cardTitle}>{formatDayWithWeekday(d.date)}</Text>
              <View style={styles.thumbRow}>
                {POSES.map((p) => {
                  const photo = d.photos[p.key];
                  return (
                    <View key={p.key} style={styles.thumbCol}>
                      {photo && urls[photo.path] ? (
                        <Pressable onLongPress={() => confirmDelete(photo)} style={styles.thumbPress} accessibilityRole="imagebutton" accessibilityLabel={`${p.label}모습 사진, 길게 누르면 지우기`}>
                          <Image source={{ uri: urls[photo.path] }} style={styles.thumb} resizeMode="cover" />
                        </Pressable>
                      ) : (
                        <View style={[styles.thumb, styles.placeholder]} />
                      )}
                      <Text style={styles.thumbLabel}>{p.label}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
          <Text style={styles.note}>사진을 길게 누르면 지울 수 있어요.</Text>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 48 },
  pressed: { opacity: 0.8 },
  // 디자인 (33일차): 둥근 버튼 · 흰 카드 둥글기 20 · 빈 화면 안내 카드
  shootButton: {
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shootText: { fontSize: 16, fontWeight: '700', color: '#fff' },
  note: { marginTop: 8, marginBottom: 12, fontSize: 12, lineHeight: 17, color: colors.subText, textAlign: 'center' },
  gap: { height: 12 },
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
  emptyTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: 14 },
  tips: { alignSelf: 'stretch', gap: 10 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.background, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  tipText: { flex: 1, fontSize: 14, color: colors.text },
  error: { marginBottom: 12, fontSize: 15, fontWeight: '600', color: '#C62828', textAlign: 'center' },
  loading: { marginTop: 32 },
  empty: { marginVertical: 16, fontSize: 14, color: colors.subText, textAlign: 'center' },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 18, marginBottom: 12 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.text, marginBottom: 12 },
  segment: { flexDirection: 'row', backgroundColor: colors.background, borderRadius: 10, padding: 3, marginBottom: 12 },
  segItem: { flex: 1, minHeight: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  segItemOn: { backgroundColor: colors.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  segText: { fontSize: 14, color: colors.subText, fontWeight: '600' },
  segTextOn: { color: colors.text, fontWeight: '800' },
  compareRow: { flexDirection: 'row', gap: 10 },
  compareCol: { flex: 1 },
  compareLabel: { fontSize: 14, fontWeight: '700', color: colors.subText, marginBottom: 6 },
  compareImage: { width: '100%', aspectRatio: 3 / 4, borderRadius: 14, backgroundColor: colors.background },
  compareDate: { marginTop: 6, fontSize: 14, color: colors.text, textAlign: 'center' },
  placeholder: { backgroundColor: colors.background },
  chipHint: { marginTop: 12, fontSize: 13, color: colors.subText },
  chips: { gap: 8, paddingVertical: 8 },
  chip: { minHeight: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: colors.background, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.primaryLight },
  chipText: { fontSize: 14, color: colors.text },
  chipTextOn: { fontWeight: '700', color: colors.primary },
  thumbRow: { flexDirection: 'row', gap: 8 },
  thumbCol: { flex: 1, alignItems: 'center' },
  thumb: { width: '100%', aspectRatio: 3 / 4, borderRadius: 12 },
  thumbPress: { width: '100%' },
  thumbLabel: { marginTop: 4, fontSize: 14, color: colors.subText },
});
