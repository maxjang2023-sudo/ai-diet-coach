import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../constants/theme';
import { cleanNumber } from '../../lib/number-input';

// 시간(분)·거리(km) 입력칸. duration/distance 는 입력 중이라 글자.
// onChange({ duration } 또는 { distance })
export default function CardioFields({ duration, distance, onChange }) {
  return (
    <View style={styles.row}>
      <Field
        label="시간"
        unit="분"
        value={duration}
        placeholder="예: 30"
        onChangeText={(t) => onChange({ duration: cleanNumber(t, 1) })}
      />
      <Field
        label="거리"
        unit="km"
        value={distance}
        placeholder="예: 5"
        onChangeText={(t) => onChange({ distance: cleanNumber(t, 2) })}
      />
    </View>
  );
}

function Field({ label, unit, value, placeholder, onChangeText }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          keyboardType="decimal-pad"
          placeholder={placeholder}
          placeholderTextColor={colors.subText}
        />
        <Text style={styles.unit}>{unit}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  field: { flex: 1 },
  label: { fontSize: 15, fontWeight: '600', color: colors.text, marginBottom: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    color: colors.text,
    backgroundColor: '#fff',
  },
  unit: { fontSize: 15, color: colors.subText, minWidth: 26 },
});
