import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';

import PhotoItemCard from '../components/photo/photo-item-card';
import { colors } from '../constants/theme';
import { addDays, formatKoreanDate, isDateKey, todayKey } from '../lib/date';
import { markMealSaved } from '../lib/last-saved-meal';
import { MEAL_TYPES, mealTotals, planMealTargets } from '../lib/meal-plan';
import {
  diffText,
  mealMacroGoalOf,
  recommendAmountText,
  recommendMeals,
  recommendMemo,
} from '../lib/meal-recommend';
import { requestReschedule } from '../lib/notifications';
import { formatNumber } from '../lib/number-input';
import {
  canSavePhotoItems,
  emptyItem,
  hasUnchosenItems,
  itemAmount,
  itemsToSave,
  itemToMeal,
  photoTotals,
  validatePhotoItems,
} from '../lib/photo-meal';
import { useProfile } from '../lib/profile';
import { addMeals, loadMeals } from '../lib/storage';
import { dailyMacroGoal } from '../lib/nutrition-targets';
import { useNutritionTargets } from '../lib/use-nutrition-targets';

// 끼니 식단 추천 (아래에서 올라오는 창).
//   /recommend-meal?date=2026-12-05&mealType=점심
// 순서: 추천 3개 보기 ("다른 추천"으로 다음 3개) → "이 식단으로 기록" → 확인·양 수정 → 저장
// 권장 칼로리가 큰 끼니는 곁들임(달걀·우유 등)이 붙을 수 있다: 목록에 "+ 곁들임", 확인 화면에서 빼기 가능.
// 추천·계산은 모두 코드 (lib/meal-recommend.js), AI 안 씀. 화면에는 숫자만.
// 저장하면 meal_logs 에 food_id·amount_g 포함, memo 는 "추천: 식단이름" → 식사 탭에서 식후 피드백.

const RECENT_DAYS = 3;

export default function RecommendMealScreen() {
  const params = useLocalSearchParams();
  const headerHeight = useHeaderHeight();
  const date = isDateKey(params.date) ? params.date : todayKey();
  const mealType = MEAL_TYPES.includes(params.mealType) ? params.mealType : MEAL_TYPES[0];
  const { profile } = useProfile();
  const { targets, loading: targetsLoading } = useNutritionTargets();

  const [recentMeals, setRecentMeals] = useState(null); // 최근 3일 + 그날 식사 기록
  const [loadError, setLoadError] = useState(false);
  const [page, setPage] = useState(0);
  // 확인 단계: { template, items } (null 이면 추천 목록)
  const [chosen, setChosen] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoadError(false);
      loadMeals({ from: addDays(date, -RECENT_DAYS), to: date })
        .then((meals) => active && setRecentMeals(meals))
        .catch(() => active && setLoadError(true));
      return () => {
        active = false;
      };
    }, [date])
  );

  const ready = recentMeals !== null && !targetsLoading;

  // 이 끼니 남은 권장 칼로리 (식사 탭과 같은 재배분 함수) · 탄단지 목표 · 추천
  //   하루 탄단지 = 단백질 목표 g + 남은 칼로리를 탄수 65 : 지방 35 → 오늘 먹은 양을 빼고 안 먹은 끼니에 나눔
  const info = useMemo(() => {
    if (!ready || !targets) return null;
    const dayMeals = recentMeals.filter((m) => m.date === date);
    const plan = planMealTargets(targets.targetKcal, dayMeals);
    const mealPlan = plan.meals.find((m) => m.label === mealType);
    const proteinGoal = targets.protein?.targetG ?? null;
    const eatenProtein = mealTotals(dayMeals).proteinG ?? 0;
    const remainingProteinG = proteinGoal === null ? null : Math.max(0, proteinGoal - eatenProtein);
    const daily = dailyMacroGoal(targets.targetKcal, proteinGoal);
    const result = recommendMeals({
      mealType,
      mealKcal: mealPlan?.recommendedKcal ?? null,
      macroGoal: mealMacroGoalOf(daily, plan, dayMeals, mealType),
      mode: profile?.mode,
      koreanPref: profile?.koreanPref, // 한식 비중 ("내 정보"에서 고름, 없으면 보통)
      dairyPref: profile?.dairyPref, // 유제품 ("내 정보"에서 고름, 없으면 우유 빼기)
      recentMeals,
      todayMeals: dayMeals, // 같은 곁들임·우유는 하루 1번
    });
    return { eaten: Boolean(mealPlan?.eaten), remainingProteinG, result };
  }, [ready, targets, recentMeals, date, mealType, profile?.mode, profile?.koreanPref, profile?.dairyPref]);

  function choose(rec) {
    setChosen({
      template: rec.template,
      items: rec.lines.map((l) => ({
        ...emptyItem(),
        food: l.food,
        amountInput: String(l.amount),
        portion: l.item.portion,
        label: l.side
          ? `+ 곁들임: ${l.side.name}${l.portionText ? ` ${l.portionText}` : ''}`
          : l.changeText
            ? `추천 양: ${l.changeText}`
            : '추천 음식',
      })),
    });
    setMessage('');
  }

  function updateItem(key, changes) {
    setChosen((prev) => ({ ...prev, items: prev.items.map((i) => (i.key === key ? { ...i, ...changes } : i)) }));
    setMessage('');
  }

  async function handleSave() {
    const problem = validatePhotoItems(chosen.items);
    if (problem) {
      setMessage(problem);
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const memo = recommendMemo(chosen.template.name);
      await addMeals(
        itemsToSave(chosen.items).map((i) => ({
          ...itemToMeal(i, { date, mealType }), // food_id·amount_g·영양값 포함
          amountText: recommendAmountText(i.food, itemAmount(i), i.multiplier, i.portion),
          memo,
        }))
      );
      markMealSaved(date, mealType); // 식사 탭에 식후 피드백 카드
      requestReschedule();
      router.back();
    } catch {
      setSaving(false);
      setMessage('저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    }
  }

  const header = (
    <Stack.Screen
      options={{
        title: chosen ? `추천 기록 · ${mealType}` : `식단 추천 · ${mealType}`,
        headerLeft: () =>
          chosen ? (
            <Pressable onPress={() => setChosen(null)} hitSlop={10} accessibilityRole="button">
              <Text style={styles.headerButton}>‹ 추천</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button">
              <Text style={styles.headerButton}>닫기</Text>
            </Pressable>
          ),
      }}
    />
  );

  if (loadError) {
    return (
      <View style={styles.center}>
        {header}
        <Text style={styles.centerText}>식사 기록을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</Text>
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={styles.center}>
        {header}
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!info) {
    return (
      <View style={styles.center}>
        {header}
        <Text style={styles.centerText}>목표 칼로리를 계산할 수 없어요. "내 정보"를 확인해 주세요.</Text>
      </View>
    );
  }

  // ───────── 확인 단계 (사진 기록 확인 화면과 같은 카드) ─────────
  if (chosen) {
    const totals = photoTotals(chosen.items);
    const canSave = canSavePhotoItems(chosen.items) && !saving;
    const skipNote = canSave && hasUnchosenItems(chosen.items);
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
          <Text style={styles.date}>
            {formatKoreanDate(date)} · {mealType}
          </Text>
          <Text style={styles.chosenName}>{chosen.template.name}</Text>

          {chosen.items.map((item, index) => (
            <PhotoItemCard
              key={item.key}
              item={item}
              index={index}
              onChange={(changes) => updateItem(item.key, changes)}
              onRemove={() => setChosen((prev) => ({ ...prev, items: prev.items.filter((i) => i.key !== item.key) }))}
            />
          ))}

          <Pressable
            onPress={() => setChosen((prev) => ({ ...prev, items: [...prev.items, emptyItem()] }))}
            style={({ pressed }) => [styles.outlineButton, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.outlineText}>+ 음식 추가</Text>
          </Pressable>

          {totals.count ? (
            <Text style={styles.totals}>
              합계 {formatNumber(totals.kcal, 0)}kcal · 단백질 {formatNumber(totals.proteinG, 1)}g · 탄수화물{' '}
              {formatNumber(totals.carbsG, 1)}g · 지방 {formatNumber(totals.fatG, 1)}g
            </Text>
          ) : null}
          {totals.count ? (
            <Text style={styles.totalsSub}>
              {diffText(totals.kcal - info.result.mealKcal)} (권장 {formatNumber(info.result.mealKcal, 0)}kcal)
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

  // ───────── 추천 목록 ─────────
  const { result, remainingProteinG } = info;
  const pages = result.status === 'ok' ? result.pages : [];
  const current = pages.length ? pages[page % pages.length] : [];

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="never">
      {header}
      <Text style={styles.date}>
        {formatKoreanDate(date)} · {mealType}
      </Text>

      <View style={styles.summary}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>남은 권장 칼로리</Text>
          <Text style={styles.summaryValue}>{formatNumber(result.mealKcal, 0)}kcal</Text>
        </View>
        {result.status === 'ok' && result.proteinTargetG !== null ? (
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>이 끼니 단백질</Text>
            <Text style={styles.summaryValue}>{formatNumber(result.proteinTargetG, 0)}g</Text>
            {remainingProteinG !== null ? (
              <Text style={styles.summarySub}>오늘 남은 {formatNumber(remainingProteinG, 0)}g 중</Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {info.eaten ? <Text style={styles.note}>이 끼니에는 이미 기록한 음식이 있어요.</Text> : null}

      {result.status === 'ok' && !current.length ? (
        <Text style={styles.note}>
          {formatNumber(result.mealKcal, 0)}kcal ±10%에 맞는 추천 식단이 없어요. "음식 추가"나 "사진으로 추가"로 기록할 수
          있어요.
        </Text>
      ) : null}

      {current.map((rec) => (
        <RecommendCard key={rec.template.id} rec={rec} onChoose={() => choose(rec)} />
      ))}

      {pages.length > 1 ? (
        <Pressable
          onPress={() => setPage((p) => (p + 1) % pages.length)}
          style={({ pressed }) => [styles.outlineButton, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.outlineText}>
            다른 추천 ({(page % pages.length) + 1}/{pages.length})
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

// 추천 카드 하나: 이름 · 분류 · 음식별 양·kcal (+ 양 바뀐 안내) · 합계 · 목표 대비 · "이 식단으로 기록"
function RecommendCard({ rec, onChoose }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{rec.template.name}</Text>
        <Text style={styles.chip}>{rec.template.category}</Text>
      </View>

      {rec.lines.map((l) => (
        <View key={(l.side ? 'side:' : '') + l.food.id + l.item.query} style={styles.line}>
          <View style={styles.lineRow}>
            <Text style={styles.lineName} numberOfLines={1}>
              {l.side ? <Text style={styles.sideTag}>+ 곁들임 </Text> : null}
              {l.food.name}
            </Text>
            <Text style={styles.lineValue}>
              {formatNumber(l.amount, 1)}
              {l.food.basisUnit === 'ml' ? 'ml' : 'g'}
              {l.portionText ? ` (${l.portionText})` : ''} · {formatNumber(l.nutrition.kcal ?? 0, 0)}kcal
            </Text>
          </View>
          {l.changeText ? <Text style={styles.changeText}>{l.changeText}</Text> : null}
        </View>
      ))}

      <View style={styles.cardTotals}>
        <Text style={styles.cardTotal}>
          합계 {formatNumber(rec.kcal, 0)}kcal · 단백질 {formatNumber(rec.proteinG, 0)}g
        </Text>
        {/* 근거 한 줄 (숫자만): "단백질 24% · 채소 2가지 · 밥 1공기" */}
        {rec.basis ? <Text style={styles.cardBasis}>{rec.basis}</Text> : null}
        <Text style={styles.cardDiff}>{diffText(rec.diffKcal)}</Text>
      </View>

      <Pressable
        onPress={onChoose}
        style={({ pressed }) => [styles.chooseButton, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`${rec.template.name} 식단으로 기록`}
      >
        <Text style={styles.chooseText}>이 식단으로 기록</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, backgroundColor: colors.background, flexGrow: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.background,
  },
  centerText: { fontSize: 17, lineHeight: 25, color: colors.text, textAlign: 'center' },
  headerButton: { fontSize: 17, color: colors.primary },
  date: { fontSize: 13, fontWeight: '700', color: colors.subText, marginBottom: 10, marginLeft: 4 },
  chosenName: { fontSize: 20, fontWeight: '700', color: colors.text, marginBottom: 12 },
  summary: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.primaryLight,
    marginBottom: 12,
  },
  summaryItem: { flex: 1 },
  summaryLabel: { fontSize: 12, color: colors.subText },
  summaryValue: { marginTop: 2, fontSize: 22, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  summarySub: { marginTop: 2, fontSize: 12, color: colors.subText },
  note: { fontSize: 15, lineHeight: 22, color: colors.text, marginBottom: 12 },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 18, marginBottom: 12 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: colors.text },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    overflow: 'hidden',
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  line: { paddingVertical: 4 },
  lineRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  lineName: { flex: 1, fontSize: 14, color: colors.text },
  lineValue: { fontSize: 14, color: colors.subText, fontVariant: ['tabular-nums'] },
  changeText: { marginTop: 1, fontSize: 12, color: colors.primary },
  sideTag: { fontSize: 12, fontWeight: '700', color: colors.primary },
  cardTotals: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  cardTotal: { fontSize: 15, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
  cardBasis: { marginTop: 2, fontSize: 13, color: colors.subText, fontVariant: ['tabular-nums'] },
  cardDiff: { marginTop: 2, fontSize: 12, color: colors.subText, fontVariant: ['tabular-nums'] },
  chooseButton: {
    marginTop: 12,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chooseText: { fontSize: 15, fontWeight: '700', color: '#fff' },
  outlineButton: {
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  totals: { marginTop: 14, fontSize: 15, fontWeight: '600', color: colors.text, textAlign: 'center' },
  totalsSub: { marginTop: 4, fontSize: 14, color: colors.subText, textAlign: 'center' },
  skipNote: { marginTop: 12, fontSize: 14, lineHeight: 20, color: colors.subText, textAlign: 'center' },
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
