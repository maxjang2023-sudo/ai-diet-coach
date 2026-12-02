import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../constants/theme';
import { amountLabel, defaultPortion, nutritionForAmount } from '../../lib/food-nutrition';
import { cleanNumber, toNumber, toText } from '../../lib/number-input';
import FoodSearch from './food-search';
import RecentFoodChips from './recent-food-chips';
import ServingPicker from './serving-picker';

// 음식 입력 부분 (위에서부터):
//   검색창 → 최근 먹은 음식 칩 → (검색으로 골랐으면) 양 고르기 → 이름 · 양 · 칼로리 · 단백질 (+ 탄수화물 · 지방)
// 검색·칩·나중에 붙일 사진 인식은 모두 결과를 입력칸 값으로 바꿔 onChange 로 넣는다.
//
// value: 입력 상태
//   { foodName, amountText, kcal, proteinG, carbsG, fatG,   ← 글자 (직접 고칠 수 있음)
//     foodId, amountG,                                     ← 저장할 때 같이 저장 (검색으로 고른 경우)
//     food, multiplier, amountInput }                      ← 양 고르기 화면용 (저장 안 함)

export const EMPTY_FOOD_FIELDS = {
  foodName: '',
  amountText: '',
  kcal: '',
  proteinG: '',
  carbsG: '',
  fatG: '',
  foodId: null,
  amountG: null,
  food: null,
  multiplier: null,
  amountInput: '',
};

// 저장된 음식(숫자) → 입력 상태 (최근 먹은 음식 칩, 수정할 때)
export function foodToFields(food) {
  return {
    ...EMPTY_FOOD_FIELDS,
    foodName: food.foodName ?? '',
    amountText: food.amountText ?? '',
    kcal: toText(food.kcal),
    proteinG: toText(food.proteinG),
    carbsG: toText(food.carbsG),
    fatG: toText(food.fatG),
    foodId: food.foodId ?? null,
    amountG: food.amountG ?? null,
  };
}

// 검색 결과 + 먹은 양 → 입력 상태 (영양값은 100당 값 × 양 ÷ 100)
export function fieldsFromSearch(food, amount, multiplier) {
  const n = nutritionForAmount(food, amount);
  return {
    foodName: food.brand ? `${food.name} (${food.brand})` : food.name,
    amountText: amountLabel(food, amount, multiplier),
    kcal: toText(n.kcal),
    proteinG: toText(n.proteinG),
    carbsG: toText(n.carbsG),
    fatG: toText(n.fatG),
    foodId: food.id,
    amountG: amount,
    food,
    multiplier,
    amountInput: String(amount),
  };
}

// 입력 상태 → 저장할 음식(숫자)
export function fieldsToFood(f) {
  return {
    foodName: f.foodName.trim(),
    amountText: f.amountText.trim(),
    kcal: toNumber(f.kcal),
    proteinG: toNumber(f.proteinG),
    carbsG: toNumber(f.carbsG),
    fatG: toNumber(f.fatG),
    foodId: f.foodId ?? null,
    amountG: f.amountG ?? null,
  };
}

function NumberInput({ label, unit, value, decimals, onChangeText }) {
  return (
    <View style={styles.numberField}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, styles.flex]}
          value={value}
          onChangeText={(t) => onChangeText(cleanNumber(t, decimals))}
          keyboardType={decimals === 0 ? 'number-pad' : 'decimal-pad'}
          placeholder="—"
          placeholderTextColor={colors.subText}
        />
        <Text style={styles.unit}>{unit}</Text>
      </View>
    </View>
  );
}

export default function FoodEntryFields({ value, onChange, recentFoods }) {
  // 탄수화물·지방은 접어 둔다 (값이 있으면 펼침)
  const [showMore, setShowMore] = useState(false);
  const set = (key) => (text) => onChange({ [key]: text });
  const moreOpen = showMore || Boolean(value.carbsG || value.fatG);

  function pickSearch(food) {
    const p = defaultPortion(food);
    onChange(fieldsFromSearch(food, p.amount, p.multiplier));
  }

  // 양 고르기: 숫자가 맞으면 영양값 다시 계산, 아직 입력 중이면 글자만 바꿈
  function changePortion({ multiplier, amountInput }) {
    const amount = toNumber(amountInput);
    if (value.food && amount !== null && amount > 0) {
      onChange(fieldsFromSearch(value.food, amount, multiplier));
    } else {
      onChange({ multiplier, amountInput });
    }
  }

  function clearPicked() {
    onChange({ food: null, foodId: null, amountG: null, multiplier: null, amountInput: '' });
  }

  return (
    <View>
      <FoodSearch onPick={pickSearch} onTypeName={(name) => onChange({ ...EMPTY_FOOD_FIELDS, foodName: name })} />

      {recentFoods?.length ? (
        <View style={styles.recent}>
          <RecentFoodChips foods={recentFoods} onPick={(f) => onChange(foodToFields(f))} />
        </View>
      ) : null}

      {value.food ? (
        <ServingPicker
          food={value.food}
          multiplier={value.multiplier}
          amountInput={value.amountInput}
          onChange={changePortion}
          onClear={clearPicked}
        />
      ) : null}

      <View style={styles.divider} />

      <Text style={styles.label}>음식 이름</Text>
      <TextInput
        style={styles.input}
        value={value.foodName}
        onChangeText={set('foodName')}
        placeholder="예: 현미밥"
        placeholderTextColor={colors.subText}
        autoCorrect={false}
      />

      <Text style={[styles.label, styles.gap]}>양</Text>
      <TextInput
        style={styles.input}
        value={value.amountText}
        onChangeText={set('amountText')}
        placeholder="예: 1공기, 200g, 반 개"
        placeholderTextColor={colors.subText}
        autoCorrect={false}
      />

      <View style={[styles.row, styles.gap]}>
        <NumberInput label="칼로리" unit="kcal" value={value.kcal} decimals={0} onChangeText={set('kcal')} />
        <NumberInput label="단백질" unit="g" value={value.proteinG} decimals={1} onChangeText={set('proteinG')} />
      </View>

      {moreOpen ? (
        <View style={[styles.row, styles.gap]}>
          <NumberInput label="탄수화물" unit="g" value={value.carbsG} decimals={1} onChangeText={set('carbsG')} />
          <NumberInput label="지방" unit="g" value={value.fatG} decimals={1} onChangeText={set('fatG')} />
        </View>
      ) : (
        <Pressable onPress={() => setShowMore(true)} hitSlop={8} style={styles.more} accessibilityRole="button">
          <Text style={styles.moreText}>+ 더 입력하기 (탄수화물 · 지방)</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  recent: { marginTop: 14 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 16 },
  label: { fontSize: 15, fontWeight: '600', color: colors.text, marginBottom: 6 },
  gap: { marginTop: 14 },
  row: { flexDirection: 'row', gap: 12 },
  numberField: { flex: 1 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    color: colors.text,
    backgroundColor: '#fff',
  },
  unit: { fontSize: 15, color: colors.subText, minWidth: 30 },
  more: { marginTop: 14, alignSelf: 'flex-start', paddingVertical: 4 },
  moreText: { fontSize: 15, fontWeight: '600', color: colors.primary },
});
