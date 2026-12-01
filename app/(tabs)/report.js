import { StyleSheet, Text, View } from 'react-native';

// "리포트" 탭 화면
export default function ReportScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>리포트</Text>
      <Text style={styles.subtitle}>준비 중</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 8 },
  subtitle: { fontSize: 16, color: '#888' },
});
