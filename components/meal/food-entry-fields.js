import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../constants/theme';
import { cleanNumber, toNumber, toText } from '../../lib/number-input';

// 음식 입력 부분: 이름 · 양 · 칼로리 · 단백질 (+ "더 입력하기"로 탄수화물 · 지방)
// 나중에 음식 검색(식약처 DB)·사진 인식을 붙일 때는, 그 결과를 foodToFields() 로 바꿔서
// onChange 로 넣어 주기만 하면 된다. (최근 먹은 음식 칩도 같은 방식)
//
// value: { foodName, amountText, kcal, proteinG, carbsG, fatG }  (숫자 칸은 입력 중이라 글자)

export const EMPTY_FOOD_FIELDS = { foodName: '', amountText: '', kcal: '', proteinG: '', carbsG: '', fatG: '' };

// 음식 정보(숫자) → 입력칸 값(글자)
export function foodToFields(food) {
  return {
    foodName: food.foodName ?? '',
    amountText: food.amountText ?? '',
    kcal: toText(food.kcal),
    proteinG: toText(food.proteinG),
    carbsG: toText(food.carbsG),
    fatG: toText(food.fatG),
  };
}

// 입력칸 값(글자) → 음식 정보(숫자)
export function fieldsToFood(f) {
  return {
    foodName: f.foodName.trim(),
    amountText: f.amountText.trim(),
    kcal: toNumber(f.kcal),
    proteinG: toNumber(f.proteinG),
    carbsG: toNumber(f.carbsG),
    fatG: toNumber(f.fatG),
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

export default function FoodEntryFields({ value, onChange }) {
  // 탄수화물·지방은 접어 둔다 (값이 이미 있으면 펼쳐서 시작)
  const [showMore, setShowMore] = useState(Boolean(value.carbsG || value.fatG));
  const set = (key) => (text) => onChange({ [key]: text });
  const moreOpen = showMore || Boolean(value.carbsG || value.fatG);

  return (
    <View>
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
