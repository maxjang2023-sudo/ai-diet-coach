import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import DateNav from '../../components/date-nav';
import MealCard from '../../components/meal/meal-card';
import MealDayTotals from '../../components/meal/meal-day-totals';
import MealFeedbackCard from '../../components/meal/meal-feedback-card';
import { colors } from '../../constants/theme';
import { formatDayWithWeekday, todayKey } from '../../lib/date';
import { takeMealSaved } from '../../lib/last-saved-meal';
import { buildMealFeedback } from '../../lib/meal-feedback';
import { groupByMealType, mealTotals, planMealTargets } from '../../lib/meal-plan';
import { loadMeals } from '../../lib/storage';
import { useNutritionTargets } from '../../lib/use-nutrition-targets';

// "식사" 탭: (방금 기록한 끼니 카드) → 날짜 이동 → 합계 카드 → 끼니 카드 4개 (아침·점심·저녁·간식)
// 끼니 권장 칼로리는 "먹은 만큼 다음 끼니 자동 조정" (lib/meal-plan.js)
// 탭에 들어올 때마다(추가/수정 창을 닫고 돌아올 때 포함) 새로 불러온다.

export default function MealScreen() {
  const [dateKey, setDateKey] = useState(todayKey());
  const [data, setData] = useState(null); // { date, meals }
  const [loadError, setLoadError] = useState(false);
  const { targets, loading: targetsLoading } = useNutritionTargets();
  // "방금 기록한 끼니" 카드: { date, mealType } (없으면 null)
  // 음식 추가/수정 창에서 저장하고 돌아왔을 때만 생기고, 탭을 나갔다 오거나 날짜를 바꾸면 사라진다.
  const [justSaved, setJustSaved] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let active = true; // 빠르게 날짜를 넘길 때 늦게 온 예전 결과 무시
      const saved = takeMealSaved();
      setJustSaved(saved && saved.date === dateKey ? saved : null);
      setLoadError(false);
      loadMeals({ from: dateKey, to: dateKey })
        .then((meals) => active && setData({ date: dateKey, meals }))
        .catch(() => active && setLoadError(true));
      return () => {
        active = false;
      };
    }, [dateKey])
  );

  const ready = data !== null && data.date === dateKey;
  const meals = ready ? data.meals : [];
  const totals = useMemo(() => (ready ? mealTotals(meals) : null), [ready, meals]);
  const groups = useMemo(() => groupByMealType(meals), [meals]);
  const plan = useMemo(() => planMealTargets(targets?.targetKcal ?? null, meals), [targets, meals]);
  const feedback = useMemo(
    () =>
      justSaved && ready && !targetsLoading
        ? buildMealFeedback({ mealType: justSaved.mealType, meals, targets })
        : null,
    [justSaved, ready, targetsLoading, meals, targets]
  );

  const isToday = dateKey === todayKey();

  function openAdd(mealType) {
    router.push({ pathname: '/meal-form', params: { date: dateKey, mealType } });
  }

  function openEdit(meal) {
    router.push({ pathname: '/meal-form', params: { id: String(meal.id) } });
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {feedback ? <MealFeedbackCard feedback={feedback} onClose={() => setJustSaved(null)} /> : null}

      <DateNav dateKey={dateKey} onChange={setDateKey} />

      {loadError ? (
        <Text style={styles.error}>식사 기록을 불러오지 못했어요. 다른 탭에 갔다가 다시 와 보세요.</Text>
      ) : null}

      <MealDayTotals
        title={isToday ? '오늘 합계' : `${formatDayWithWeekday(dateKey)} 합계`}
        totals={totals}
        targets={targets}
        loading={!ready || targetsLoading}
      />

      {plan.meals.map((p) => (
        <MealCard
          key={p.key}
          plan={p}
          foods={groups[p.label] ?? []}
          onAdd={() => openAdd(p.label)}
          onPressFood={openEdit}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 40 },
  error: { marginBottom: 12, fontSize: 15, fontWeight: '600', color: '#C62828', textAlign: 'center' },
});
