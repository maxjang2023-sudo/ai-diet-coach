import { StyleSheet, Text, View } from 'react-native';

// "오늘 기록" 탭 화면 (앱을 켜면 처음 보이는 화면)
export default function TodayScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>오늘 기록</Text>
      <Text style={styles.subtitle}>준비 중</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 8 },
  subtitle: { fontSize: 16, color: '#888' },
});
