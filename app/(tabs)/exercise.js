import { StyleSheet, Text, View } from 'react-native';

// "운동" 탭 화면
export default function ExerciseScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>운동</Text>
      <Text style={styles.subtitle}>준비 중</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 8 },
  subtitle: { fontSize: 16, color: '#888' },
});
