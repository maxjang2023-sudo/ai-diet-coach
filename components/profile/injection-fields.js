import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../constants/theme';
import MonthCalendar from '../month-calendar';
import { formatKoreanDate, isDateKey, todayKey } from '../../lib/date';
import { isInjectionDay, nextInjectionDate, showInjectionOn } from '../../lib/injection-schedule';
import { cleanNumber, toNumber } from '../../lib/number-input';

// "내 정보"의 주사 주기 (GLP-1 모드만): 마지막 맞은 날(달력) + 주기(일) + 다음 예정일.
// 주기·용량은 추천하지 않는다. 사용자가 의료진과 정한 값을 입력한다.
// baseDate·intervalDays: 지금 입력 값, periods: 지난 주기, onChange(바뀐 값들)
// onIntervalDone(): 주기 칸 입력을 마쳤을 때 (칸을 벗어남). 입력 도중의 숫자는 여기서 처리하지 않는다
// 달력 (22일차): 💉 맞은 날 · 초록 테두리 앞으로의 예정일 · 초록 배경 선택된 마지막 맞은 날
//   💉는 리포트와 같은 showInjectionOn 으로 계산. 날짜를 누르면 마지막 맞은 날로 (오늘 이후는 못 누름)
export default function InjectionFields({ baseDate, intervalDays, periods, onChange, onIntervalDone }) {
  const today = todayKey();
  const date = baseDate.trim();
  const dateOk = isDateKey(date) && date <= today; // 오늘까지만
  const interval = toNumber(intervalDays);
  const next = dateOk ? nextInjectionDate(date, interval, today) : null;
  const schedule = {
    injectionBaseDate: dateOk ? date : null,
    injectionIntervalDays: interval,
    injectionPeriods: periods ?? [],
  };
  const marksOf = (key) => ({
    injection: showInjectionOn(key, false, schedule, today),
    upcoming: key > today && dateOk && isInjectionDay(date, interval, key),
  });

  return (
    <View>
      <View style={[styles.row, styles.labelRow]}>
        <Text style={[styles.label, styles.flex, styles.noGap]}>마지막 맞은 날</Text>
        <Pressable
          onPress={() => onChange({ injectionBaseDate: today })}
          style={({ pressed }) => [styles.todayButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="마지막 맞은 날을 오늘로"
        >
          <Text style={styles.todayText}>오늘</Text>
        </Pressable>
      </View>
      <MonthCalendar
        selected={dateOk ? date : null}
        onSelect={(key) => onChange({ injectionBaseDate: key })}
        maxDate={today}
        marksOf={marksOf}
      />

      <Text style={[styles.label, styles.gap]}>주기(일)</Text>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.flex]}
          value={intervalDays}
          onChangeText={(t) => onChange({ injectionIntervalDays: cleanNumber(t, 0) })}
          onEndEditing={onIntervalDone}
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
  labelRow: { marginBottom: 8 },
  noGap: { marginBottom: 0 },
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
