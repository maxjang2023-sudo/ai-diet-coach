import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../constants/theme';

// 입력 항목 하나를 감싸는 흰색 카드. 위에 제목, (있으면) 작은 설명, 아래에 입력칸.
export default function FormSection({ title, hint, children }) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  title: { fontSize: 19, fontWeight: '700', color: colors.text },
  hint: { fontSize: 14, color: colors.subText, marginTop: 4 },
  body: { marginTop: 12 },
});
