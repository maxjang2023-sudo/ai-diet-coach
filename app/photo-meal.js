import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';

import HeaderClose from '../components/header-close';
import PhotoItemCard from '../components/photo/photo-item-card';
import { colors } from '../constants/theme';
import { formatKoreanDate, isDateKey, todayKey } from '../lib/date';
import { analyzeFoodPhoto, shrinkPhoto } from '../lib/food-photo';
import { markMealSaved } from '../lib/last-saved-meal';
import { MEAL_TYPES } from '../lib/meal-plan';
import { requestReschedule } from '../lib/notifications';
import { formatNumber } from '../lib/number-input';
import {
  CANDIDATE_COUNT,
  canSavePhotoItems,
  emptyItem,
  hasUnchosenItems,
  itemFromAi,
  itemsToSave,
  itemToMeal,
  photoTotals,
  validatePhotoItems,
} from '../lib/photo-meal';
import { addMeals, searchFoods } from '../lib/storage';

// 사진으로 음식 추가 → 확인 화면 (아래에서 올라오는 창).
//   /photo-meal?date=2026-12-03&mealType=점심&uri=...&width=..&height=..
// 순서: 사진 줄이기 → AI 분석(이름 + 대략의 양) → 음식마다 foods 후보 검색 → 사용자가 확인·수정 → 저장
// 저장 전에 반드시 이 화면에서 확인한다 (자동 저장 없음). 사진은 저장하지 않는다.

const NO_FOOD_TEXT = "사진에서 음식을 찾지 못했어요. 아래 '음식 추가'로 직접 넣을 수 있어요.";
const NOTICE = '사진으로 추정한 양이에요. 실제와 다를 수 있으니 확인 후 저장해 주세요.';

/*
  사진 음식 후보 (33일차): 일반 음식(브랜드 없는 음식 DB)을 먼저, 가공식품은 뒤로.
  일반 음식이 거의 없으면 조리법을 뗀 재료 이름으로 한 번 더 찾아 같은 조리법 음식만 더한다
  (예: "돼지고기구이" → "돼지" 로 찾아 이름에 구이·구운 이 들어간 일반 음식)
*/
const COOK_WORDS = [
  ['구이', ['구이', '구운']],
  ['볶음', ['볶음', '볶은']],
  ['무침', ['무침', '무친']],
  ['조림', ['조림']],
  ['찜', ['찜']],
  ['튀김', ['튀김', '튀긴']],
  ['국', ['국']],
  ['찌개', ['찌개']],
];
const isGeneralFood = (f) => !f.brand && f.sourceName !== '가공식품';

async function photoCandidates(name) {
  const first = await searchFoods(name, { limit: 20 });
  let general = first.filter(isGeneralFood);
  if (general.length < 2) {
    const hit = COOK_WORDS.find(([suffix]) => name.endsWith(suffix) && name.length > suffix.length);
    if (hit) {
      const [suffix, marks] = hit;
      const core = name.slice(0, -suffix.length).replace(/고기$/, '').trim();
      if (core.length >= 1) {
        const more = (await searchFoods(core, { limit: 60 })).filter(
          (f) => isGeneralFood(f) && marks.some((m) => f.name.includes(m))
        );
        const seen = new Set(general.map((f) => f.id));
        general = [...general, ...more.filter((f) => !seen.has(f.id))];
      }
    }
  }
  const rank = (f) => (f.name === name ? 0 : f.name.startsWith(name) ? 1 : 2);
  general = [...general].sort((a, b) => rank(a) - rank(b) || a.name.length - b.name.length);
  const branded = first.filter((f) => !isGeneralFood(f));
  return [...general, ...branded].slice(0, CANDIDATE_COUNT);
}

export default function PhotoMealScreen() {
  const params = useLocalSearchParams();
  const headerHeight = useHeaderHeight();
  const date = isDateKey(params.date) ? params.date : todayKey();
  const mealType = MEAL_TYPES.includes(params.mealType) ? params.mealType : MEAL_TYPES[0];

  // 단계: analyzing(사진을 보고 있어요) / review(확인) / error / saving
  const [phase, setPhase] = useState('analyzing');
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState(null); // 줄인 사진 (이 화면에서만 보여 줌, 저장 안 함)
  const [items, setItems] = useState([]);
  const [remaining, setRemaining] = useState(null);
  const [limit, setLimit] = useState(null);
  const started = useRef(false);

  function updateItem(key, changes) {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...changes } : i)));
    setMessage('');
  }

  // 처음 한 번: 사진 줄이기 → 분석 → 후보 검색
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const small = await shrinkPhoto({
          uri: params.uri,
          width: Number(params.width) || 0,
          height: Number(params.height) || 0,
        });
        setPreview(small.uri);
        const result = await analyzeFoodPhoto(small.base64);
        setRemaining(result.remaining);
        setLimit(result.limit);
        // AI 가 쓴 이유 문장(result.reason)은 화면에 보여 주지 않는다 (ai_photo_logs 에만 남음)
        const list = (result.foods ?? []).map(itemFromAi);
        setItems(list);
        setPhase('review');

        // 음식마다 foods 후보 검색 (기존 검색 함수), 첫 번째를 기본 선택
        list.forEach((item) => {
          photoCandidates(item.ai.name)
            .then((found) =>
              updateItem(item.key, { search: 'done', candidates: found, food: found[0] ?? null })
            )
            .catch(() => updateItem(item.key, { search: 'error' }));
        });
      } catch (e) {
        if (e.remaining !== null && e.remaining !== undefined) setRemaining(e.remaining);
        setMessage(e.message || '사진을 분석하지 못했어요.');
        setPhase('error');
      }
    })();
  }, [params.uri, params.width, params.height]);

  async function handleSave() {
    const problem = validatePhotoItems(items);
    if (problem) {
      setMessage(problem);
      return;
    }
    setPhase('saving');
    setMessage('');
    try {
      await addMeals(itemsToSave(items).map((i) => itemToMeal(i, { date, mealType }))); // 빈 줄은 빼고
      markMealSaved(date, mealType); // 식사 탭에 "방금 기록한 끼니" 카드
      requestReschedule();
      router.back();
    } catch {
      setPhase('review');
      setMessage('저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    }
  }

  const header = (
    <Stack.Screen
      options={{
        title: `사진으로 추가 · ${mealType}`,
        // 33일차: 닫기는 오른쪽 위 ✕ (왼쪽은 개발용 톱니 버튼에 가려짐)
        headerRight: () => <HeaderClose onPress={() => router.back()} />,
      }}
    />
  );

  const remainingText =
    remaining === null ? null : `오늘 남은 사진 분석 ${remaining}${limit ? `/${limit}` : ''}`;

  if (phase === 'analyzing') {
    return (
      <View style={styles.center}>
        {header}
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.centerText}>사진을 보고 있어요…</Text>
      </View>
    );
  }

  if (phase === 'error') {
    return (
      <View style={styles.center}>
        {header}
        <Text style={styles.centerText}>{message}</Text>
        {remainingText ? <Text style={styles.remaining}>{remainingText}</Text> : null}
        <Pressable onPress={() => router.back()} style={styles.closeButton} accessibilityRole="button">
          <Text style={styles.closeText}>닫기</Text>
        </Pressable>
      </View>
    );
  }

  const totals = photoTotals(items);
  const saving = phase === 'saving';
  // "음식을 고르고 양이 0보다 큰 줄"이 1개 이상일 때만 저장
  const canSave = canSavePhotoItems(items) && !saving;
  const skipNote = canSave && hasUnchosenItems(items);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={headerHeight}>
      {header}
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.top}>
          {preview ? <Image source={{ uri: preview }} style={styles.preview} accessibilityLabel="분석한 사진" /> : null}
          <View style={styles.flex}>
            <Text style={styles.date}>
              {formatKoreanDate(date)} · {mealType}
            </Text>
            {remainingText ? <Text style={styles.remaining}>{remainingText}</Text> : null}
          </View>
        </View>

        <View style={styles.notice}>
          <Text style={styles.noticeText}>{NOTICE}</Text>
        </View>

        {!items.length ? (
          <Text style={styles.reason}>{NO_FOOD_TEXT}</Text>
        ) : null}

        {items.map((item, index) => (
          <PhotoItemCard
            key={item.key}
            item={item}
            index={index}
            onChange={(changes) => updateItem(item.key, changes)}
            onRemove={() => setItems((prev) => prev.filter((i) => i.key !== item.key))}
          />
        ))}

        <Pressable
          onPress={() => setItems((prev) => [...prev, emptyItem()])}
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>+ 음식 추가</Text>
        </Pressable>

        {totals.count ? (
          <Text style={styles.totals}>
            합계 {formatNumber(totals.kcal, 0)}kcal · 단백질 {formatNumber(totals.proteinG, 1)}g · 탄수화물{' '}
            {formatNumber(totals.carbsG, 1)}g · 지방 {formatNumber(totals.fatG, 1)}g
          </Text>
        ) : null}

        {skipNote ? <Text style={styles.skipNote}>음식을 고르지 않은 줄이 있어요. 그 줄은 빼고 저장돼요.</Text> : null}

        {message ? (
          <Text style={styles.error} accessibilityRole="alert">
            {message}
          </Text>
        ) : null}

        <Pressable
          onPress={handleSave}
          disabled={!canSave}
          style={({ pressed }) => [styles.saveButton, pressed && canSave && styles.pressed, !canSave && styles.disabled]}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSave }}
        >
          <Text style={styles.saveText}>{saving ? '저장 중…' : `이 끼니에 저장 (${mealType})`}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, backgroundColor: colors.background, flexGrow: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.background,
  },
  centerText: { marginTop: 14, fontSize: 17, lineHeight: 25, color: colors.text, textAlign: 'center' },
  headerButton: { fontSize: 17, color: colors.primary },
  closeButton: {
    marginTop: 20,
    paddingHorizontal: 28,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 16, fontWeight: '700', color: '#fff' },
  // 디자인 (33일차): 흰 카드 위 사진·날짜, 둥근 버튼
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12, backgroundColor: colors.card, borderRadius: 20, padding: 12 },
  preview: { width: 64, height: 64, borderRadius: 14, backgroundColor: colors.background },
  date: { fontSize: 15, fontWeight: '800', color: colors.text },
  remaining: { marginTop: 3, fontSize: 12, color: colors.subText },
  notice: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.primaryLight,
    marginBottom: 12,
  },
  noticeText: { fontSize: 13, lineHeight: 19, color: colors.text },
  reason: { fontSize: 14, lineHeight: 21, color: colors.text, marginBottom: 12, marginHorizontal: 4 },
  addButton: {
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  totals: { marginTop: 14, fontSize: 15, fontWeight: '800', color: colors.text, textAlign: 'center' },
  skipNote: { marginTop: 10, fontSize: 12, lineHeight: 17, color: colors.subText, textAlign: 'center' },
  error: { marginTop: 12, fontSize: 15, lineHeight: 22, fontWeight: '600', color: '#C62828', textAlign: 'center' },
  saveButton: {
    marginTop: 14,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { fontSize: 17, fontWeight: '700', color: '#fff' },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
});
