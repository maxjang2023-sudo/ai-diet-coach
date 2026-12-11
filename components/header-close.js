import { Pressable, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { colors } from '../constants/theme';

// 모달 화면 오른쪽 위 닫기 ✕ (33일차). 왼쪽 위는 개발용 톱니 버튼에 가려져서 모두 오른쪽으로 모았다.
// onBack 을 주면 ✕ 앞에 ‹ (뒤로) 도 보여 준다 (예: 식단 추천에서 고른 식단 → 추천 목록으로)
export default function HeaderClose({ onPress, onBack, backLabel = '뒤로' }) {
  return (
    <View style={styles.row}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={10} accessibilityRole="button" accessibilityLabel={backLabel}>
          <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
        </Pressable>
      ) : null}
      <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel="닫기">
        <MaterialCommunityIcons name="close" size={26} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
