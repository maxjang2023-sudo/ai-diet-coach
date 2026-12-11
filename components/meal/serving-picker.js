import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../constants/theme';
import { describeServing, displayBrand, multiplierLabel, SERVING_MULTIPLIERS, servingAmount, unitOf } from '../../lib/food-nutrition';
import { cleanNumber } from '../../lib/number-input';

// 검색으로 고른 음식의 양 고르기: 0.5 / 1 / 1.5 / 2인분 버튼 + 직접 g(ml) 입력.
// 가공식품은 인분 대신 0.5 / 1 / 1.5 / 2개 (1개 = 포장 1개 무게).
// 1인분(포장 무게) 정보가 없으면 직접 입력만. 단위는 영양값 기준(g 또는 ml)을 따른다.
// food: 검색 결과, multiplier: 고른 인분(직접 입력이면 null), amountInput: 직접 입력칸 글자
// onChange({ multiplier, amountInput }), onClear(): 고른 음식 해제
export default function ServingPicker({ food, multiplier, amountInput, onChange, onClear }) {
  const unit = unitOf(food);
  const serving = servingAmount(food);

  return (
    <View style={styles.box}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={2}>
            {food.name}
            {food.brand ? <Text style={styles.brand}> · {displayBrand(food.brand)}</Text> : null}
          </Text>
          <Text style={styles.info}>{describeServing(food)}</Text>
        </View>
        <Pressable onPress={onClear} hitSlop={10} accessibilityRole="button" accessibilityLabel="고른 음식 해제">
          <Text style={styles.clear}>×</Text>
        </Pressable>
      </View>

      {serving !== null ? (
        <View style={styles.buttons}>
          {SERVING_MULTIPLIERS.map((m) => {
            const selected = multiplier === m;
            return (
              <Pressable
                key={m}
                onPress={() => onChange({ multiplier: m, amountInput: String(Math.round(serving * m * 10) / 10) })}
                style={[styles.button, selected && styles.selected]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.buttonText, selected && styles.buttonTextSelected]}>
                  {multiplierLabel(food, m)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.inputRow}>
        <Text style={styles.label}>먹은 양</Text>
        <TextInput
          style={styles.input}
          value={amountInput}
          onChangeText={(t) => onChange({ multiplier: null, amountInput: cleanNumber(t, 1) })}
          keyboardType="decimal-pad"
          placeholder="100"
          placeholderTextColor="#B8BEC7"
          accessibilityLabel={`먹은 양 ${unit}`}
        />
        <Text style={styles.unit}>{unit}</Text>
      </View>
      <Text style={styles.hint}>양을 바꾸면 아래 영양값이 다시 계산돼요. 숫자는 직접 고칠 수도 있어요.</Text>
    </View>
  );
}

// 디자인 (33일차): 테두리 없는 연한 회색 칸 · 둥근 알약 버튼
const styles = StyleSheet.create({
  flex: { flex: 1 },
  box: { marginTop: 12, padding: 14, borderRadius: 16, backgroundColor: colors.primaryLight },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  name: { fontSize: 16, fontWeight: '800', color: colors.text },
  brand: { fontSize: 13, fontWeight: '400', color: colors.subText },
  info: { marginTop: 2, fontSize: 12, color: colors.subText },
  clear: { fontSize: 24, lineHeight: 24, color: colors.subText },
  buttons: { flexDirection: 'row', gap: 6, marginTop: 12 },
  button: { flex: 1, height: 38, borderRadius: 19, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: colors.primary },
  buttonText: { fontSize: 14, fontWeight: '700', color: colors.text },
  buttonTextSelected: { color: '#fff' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  label: { fontSize: 14, fontWeight: '700', color: colors.text },
  input: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
    backgroundColor: colors.card,
  },
  unit: { fontSize: 14, color: colors.subText, minWidth: 26 },
  hint: { marginTop: 8, fontSize: 12, color: colors.subText },
});
