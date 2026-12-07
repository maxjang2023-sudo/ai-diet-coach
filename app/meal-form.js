import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';

import FormSection from '../components/form-section';
import CopyYesterdayButton from '../components/meal/copy-yesterday-button';
import FoodEntryFields, {
  EMPTY_FOOD_FIELDS,
  fieldsToFood,
  foodToFields,
} from '../components/meal/food-entry-fields';
import MealTypePicker from '../components/meal/meal-type-picker';
import { colors } from '../constants/theme';
import { addDays, formatKoreanDate, isDateKey, todayKey } from '../lib/date';
import { displayFoodName } from '../lib/food-nutrition';
import { markMealSaved } from '../lib/last-saved-meal';
import { MEAL_TYPES } from '../lib/meal-plan';
import { requestReschedule } from '../lib/notifications';
import { addMeals, deleteMeal, loadMeal, loadMeals, loadRecentFoods, saveMeal } from '../lib/storage';

// 음식 추가/수정 창 (아래에서 올라오는 모달). 화면 조각은 components/meal/ 에 있다.
//   새로 추가: /meal-form?date=2026-12-02&mealType=점심
//   수정:      /meal-form?id=123

export default function MealFormScreen() {
  const params = useLocalSearchParams();
  const editId = typeof params.id === 'string' && params.id ? params.id : null;
  const headerHeight = useHeaderHeight();

  const [entryDate, setEntryDate] = useState(isDateKey(params.date) ? params.date : todayKey());
  const [mealType, setMealType] = useState(MEAL_TYPES.includes(params.mealType) ? params.mealType : MEAL_TYPES[0]);
  const [fields, setFields] = useState(EMPTY_FOOD_FIELDS);
  const [memo, setMemo] = useState('');
  const [original, setOriginal] = useState(null); // 수정할 때 원래 기록
  const [recentFoods, setRecentFoods] = useState([]);
  const [yesterday, setYesterday] = useState(undefined); // 어제 같은 끼니 음식들 (undefined = 불러오는 중)
  const [fieldsKey, setFieldsKey] = useState(0); // 수정할 기록을 불러온 뒤 입력 부분을 새로 그리기 위함
  // 상태: loading / idle / saving / copying / deleting / load-error
  const [status, setStatus] = useState(editId ? 'loading' : 'idle');
  const [message, setMessage] = useState('');

  // 최근 먹은 음식 (실패해도 입력은 되니 조용히 넘어감)
  useEffect(() => {
    loadRecentFoods(15)
      .then(setRecentFoods)
      .catch(() => {});
  }, []);

  // 수정이면 원래 기록 불러오기
  useEffect(() => {
    if (!editId) return;
    let active = true;
    loadMeal(editId)
      .then((meal) => {
        if (!active) return;
        if (!meal) {
          setStatus('load-error');
          setMessage('이 식사 기록을 찾을 수 없어요. 이미 삭제되었을 수 있어요.');
          return;
        }
        setOriginal(meal);
        setEntryDate(meal.date);
        setMealType(MEAL_TYPES.includes(meal.mealType) ? meal.mealType : MEAL_TYPES[0]);
        setFields(foodToFields(meal));
        setFieldsKey((k) => k + 1);
        setMemo(meal.memo ?? '');
        setStatus('idle');
      })
      .catch(() => {
        if (!active) return;
        setStatus('load-error');
        setMessage('식사 기록을 불러오지 못했어요. 창을 닫고 다시 열어 주세요.');
      });
    return () => {
      active = false;
    };
  }, [editId]);

  // 새로 추가할 때만: 어제 같은 끼니 음식들 (끼니를 바꾸면 다시)
  useEffect(() => {
    if (editId) return;
    let active = true;
    setYesterday(undefined);
    const day = addDays(entryDate, -1);
    loadMeals({ from: day, to: day, mealType })
      .then((meals) => active && setYesterday(meals))
      .catch(() => active && setYesterday([]));
    return () => {
      active = false;
    };
  }, [editId, entryDate, mealType]);

  function updateFields(changes) {
    setFields((prev) => ({ ...prev, ...changes }));
    setMessage('');
  }

  const isBusy = status !== 'idle';

  async function handleSave() {
    const food = fieldsToFood(fields);
    if (!food.foodName) {
      setMessage('음식 이름을 입력해 주세요.');
      return;
    }
    setStatus('saving');
    setMessage('');
    try {
      await saveMeal({ id: original?.id, date: entryDate, mealType, ...food, memo });
      markMealSaved(entryDate, mealType); // 식사 탭에 "방금 기록한 끼니" 카드 보여주기
      requestReschedule(); // 저녁 알림 문구(안 적은 끼니) 다시 예약
      router.back();
    } catch (e) {
      setStatus('idle');
      setMessage('저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    }
  }

  async function handleCopyYesterday() {
    setStatus('copying');
    setMessage('');
    try {
      await addMeals(
        yesterday.map((m) => ({
          date: entryDate,
          mealType,
          foodName: m.foodName,
          amountText: m.amountText,
          kcal: m.kcal,
          proteinG: m.proteinG,
          carbsG: m.carbsG,
          fatG: m.fatG,
          memo: m.memo,
          foodId: m.foodId,
          amountG: m.amountG,
        }))
      );
      markMealSaved(entryDate, mealType);
      requestReschedule();
      router.back();
    } catch (e) {
      setStatus('idle');
      setMessage('복사하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.');
    }
  }

  function handleDelete() {
    Alert.alert('이 음식을 삭제할까요?', `${displayFoodName(original.foodName)} 기록이 지워져요.`, [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          setStatus('deleting');
          try {
            await deleteMeal(original.id);
            requestReschedule();
            router.back();
          } catch (e) {
            setStatus('idle');
            setMessage('삭제하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
          }
        },
      },
    ]);
  }

  const header = (
    <Stack.Screen
      options={{
        title: editId ? '음식 수정' : '음식 추가',
        headerLeft: () => (
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button">
            <Text style={styles.headerButton}>취소</Text>
          </Pressable>
        ),
      }}
    />
  );

  if (status === 'loading' || status === 'load-error') {
    return (
      <View style={styles.center}>
        {header}
        {status === 'loading' ? (
          <ActivityIndicator size="large" color={colors.primary} />
        ) : (
          <Text style={styles.errorText}>{message}</Text>
        )}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={headerHeight}>
      {header}
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <Text style={styles.date}>{formatKoreanDate(entryDate)}</Text>

        <FormSection title="끼니">
          <MealTypePicker
            value={mealType}
            onChange={(t) => {
              setMealType(t);
              setMessage('');
            }}
          />
          {!editId ? (
            <View style={styles.copy}>
              <CopyYesterdayButton
                mealType={mealType}
                foods={yesterday}
                busy={status === 'copying'}
                onPress={handleCopyYesterday}
              />
            </View>
          ) : null}
        </FormSection>

        <FormSection title="음식">
          {/* 검색창 → 최근 먹은 음식 칩 → 양 고르기 → 입력칸 */}
          <FoodEntryFields key={fieldsKey} value={fields} onChange={updateFields} recentFoods={recentFoods} />
        </FormSection>

        <FormSection title="메모">
          <TextInput
            style={styles.memo}
            value={memo}
            onChangeText={(t) => {
              setMemo(t);
              setMessage('');
            }}
            multiline
            placeholder="자유롭게 적어 주세요"
            placeholderTextColor={colors.subText}
          />
        </FormSection>

        {message ? (
          <Text style={styles.errorText} accessibilityRole="alert">
            {message}
          </Text>
        ) : null}

        <Pressable
          onPress={handleSave}
          disabled={isBusy}
          style={({ pressed }) => [styles.saveButton, pressed && styles.pressed, isBusy && styles.disabled]}
          accessibilityRole="button"
        >
          <Text style={styles.saveText}>{status === 'saving' ? '저장 중…' : '저장'}</Text>
        </Pressable>

        {original ? (
          <Pressable
            onPress={handleDelete}
            disabled={isBusy}
            style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed, isBusy && styles.disabled]}
            accessibilityRole="button"
          >
            <Text style={styles.deleteText}>{status === 'deleting' ? '삭제 중…' : '삭제'}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 48, backgroundColor: colors.background, flexGrow: 1 },
  headerButton: { fontSize: 17, color: colors.primary },
  date: { fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: 12 },
  copy: { marginTop: 12 },
  memo: {
    minHeight: 80,
    textAlignVertical: 'top',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
    color: colors.text,
    backgroundColor: '#fff',
  },
  errorText: {
    marginBottom: 12,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: '#C62828',
    textAlign: 'center',
  },
  saveButton: {
    height: 58,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { fontSize: 20, fontWeight: '700', color: '#fff' },
  deleteButton: {
    marginTop: 12,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E57373',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { fontSize: 18, fontWeight: '700', color: '#C62828' },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
});
