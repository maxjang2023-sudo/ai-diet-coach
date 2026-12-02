import { StyleSheet, View } from 'react-native';

import { colors } from '../constants/theme';

// 진행 막대. value / max 만큼 채운다 (100% 넘으면 꽉 찬 채로). 판정 색 없음.
export default function ProgressBar({ value, max, height = 10 }) {
  const ratio = max && value !== null && value !== undefined ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2 }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: max ?? 0, now: value ?? 0 }}
    >
      <View style={[styles.fill, { width: `${ratio * 100}%`, borderRadius: height / 2 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { backgroundColor: colors.primaryLight, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.primary },
});
