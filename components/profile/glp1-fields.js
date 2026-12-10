import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../constants/theme';
import { GLP1_DRUGS } from '../../lib/profile-form';
import ChoiceList from './choice-list';

// GLP-1 모드일 때: 약 이름(고르기). 용량은 묻지 않는다.
// 시작일 입력칸은 없앴다 (21일차 2부). DB 의 glp1_start_date 값은 그대로 남는다 (불러온 값을 다시 저장).
export default function Glp1Fields({ drug, onChange }) {
  return (
    <View style={styles.box}>
      <Text style={styles.label}>사용 중인 약</Text>
      <ChoiceList
        horizontal
        options={GLP1_DRUGS.map((d) => ({ value: d, label: d }))}
        value={drug}
        onChange={(v) => onChange({ glp1Drug: v })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 16, padding: 14, borderRadius: 12, backgroundColor: colors.primaryLight },
  label: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 8 },
});
