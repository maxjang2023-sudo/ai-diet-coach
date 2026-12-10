import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../constants/theme';
import { formatKoreanDate, isDateKey, todayKey } from '../../lib/date';
import { nextInjectionDate } from '../../lib/injection-schedule';
import { cleanNumber, toNumber } from '../../lib/number-input';
import { formatDateInput } from '../../lib/profile-form';

// "내 정보"의 주사 주기 (GLP-1 모드만): 마지막 맞은 날 + 주기(일) + 다음 예정일.
// 주기·용량은 추천하지 않는다. 사용자가 의료진과 정한 값을 입력한다.
// baseDate·intervalDays: 입력 중인 글자, onChange(바뀐 값들)
export default function InjectionFields({ baseDate, intervalDays, onChange }) {
  const today = todayKey();
  const date = baseDate.trim();
  const dateOk = isDateKey(date) && date <= today; // 오늘까지만
  const next = dateOk ? nextInjectionDate(date, toNumber(intervalDays), today) : null;

  return (
    <View>
      <Text style={styles.label}>마지막 맞은 날</Text>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.flex]}
          value={baseDate}
          onChangeText={(t) => onChange({ injectionBaseDate: formatDateInput(t) })}
          keyboardType="number-pad"
          placeholder="예: 2026-12-07"
          placeholderTextColor={colors.subText}
          maxLength={10}
          accessibilityLabel="마지막 맞은 날"
        />
        <Pressable
          onPress={() => onChange({ injectionBaseDate: today })}
          style={({ pressed }) => [styles.todayButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="마지막 맞은 날을 오늘로"
        >
          <Text style={styles.todayText}>오늘</Text>
        </Pressable>
      </View>
      <Text style={styles.hint}>숫자 8개만 입력하면 돼요. 오늘까지만 입력할 수 있어요.</Text>

      <Text style={[styles.label, styles.gap]}>주기(일)</Text>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.flex]}
          value={intervalDays}
          onChangeText={(t) => onChange({ injectionIntervalDays: cleanNumber(t, 0) })}
          keyboardType="number-pad"
          placeholder="예: 7"
          placeholderTextColor={colors.subText}
          maxLength={2}
          accessibilityLabel="주기(일)"
        />
        <Text style={styles.unit}>일</Text>
      </View>

      <View style={styles.nextBox}>
        <Text style={styles.nextLabel}>다음 예정일</Text>
        <Text style={styles.nextValue}>
          {next ? (next === today ? `${formatKoreanDate(next)} · 오늘` : formatKoreanDate(next)) : '—'}
        </Text>
        {!next ? <Text style={styles.hint}>마지막 맞은 날과 주기를 입력하면 보여요.</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  label: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 8 },
  gap: { marginTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 20,
    color: colors.text,
    backgroundColor: '#fff',
  },
  unit: { fontSize: 18, color: colors.subText, minWidth: 30 },
  todayButton: {
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayText: { fontSize: 17, fontWeight: '600', color: colors.primary },
  pressed: { opacity: 0.6 },
  hint: { marginTop: 6, fontSize: 13, color: colors.subText },
  nextBox: { marginTop: 16, padding: 14, borderRadius: 12, backgroundColor: colors.primaryLight },
  nextLabel: { fontSize: 15, fontWeight: '600', color: colors.subText },
  nextValue: { marginTop: 4, fontSize: 20, fontWeight: '700', color: colors.text },
});
