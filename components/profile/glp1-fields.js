import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../constants/theme';
import { formatDateInput, GLP1_DRUGS } from '../../lib/profile-form';
import ChoiceList from './choice-list';

// GLP-1 모드일 때: 약 이름(고르기) + 시작일(선택). 용량은 묻지 않는다.
export default function Glp1Fields({ drug, startDate, onChange }) {
  return (
    <View style={styles.box}>
      <Text style={styles.label}>사용 중인 약</Text>
      <ChoiceList
        horizontal
        options={GLP1_DRUGS.map((d) => ({ value: d, label: d }))}
        value={drug}
        onChange={(v) => onChange({ glp1Drug: v })}
      />
      <Text style={[styles.label, styles.gap]}>시작일 (선택)</Text>
      <TextInput
        style={styles.input}
        value={startDate}
        onChangeText={(t) => onChange({ glp1StartDate: formatDateInput(t) })}
        keyboardType="number-pad"
        placeholder="예: 2026-11-01"
        placeholderTextColor={colors.subText}
        maxLength={10}
      />
      <Text style={styles.hint}>숫자 8개만 입력하면 돼요. 예: 20261101</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 16, padding: 14, borderRadius: 12, backgroundColor: colors.primaryLight },
  label: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 8 },
  gap: { marginTop: 16 },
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
  hint: { marginTop: 6, fontSize: 13, color: colors.subText },
});
