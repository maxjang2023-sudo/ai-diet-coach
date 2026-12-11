import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { colors } from '../../constants/theme';
import { BLOCKS, customDayName, MAX_CUSTOM_DAYS } from '../../lib/routine-builder';

// 나만의 분할 만들기 (33일차): 하루마다 부위를 골라 조합 (예: 1일차 가슴+어깨, 2일차 등+팔)
//   부위: 가슴 · 등 · 하체 · 둔근 · 어깨 · 팔 · 복근 (data/routine-templates.json blocks)
//   종목·세트는 앱이 부위에 맞춰 채운다. 하루 운동 시간을 정했으면 그 시간에 맞춰 종목 수를 맞춘다
// days: [{ blocks: ['등', '팔'] }], onChange(새 목록) — 누르는 순간 저장 (내 정보 자동 저장)

export default function CustomSplitEditor({ days, onChange }) {
  function toggle(dayIndex, block) {
    onChange(
      days.map((d, i) => {
        if (i !== dayIndex) return d;
        const has = d.blocks.includes(block);
        // 부위 순서는 늘 BLOCKS 순서로
        return { blocks: BLOCKS.filter((b) => (b === block ? !has : d.blocks.includes(b))) };
      })
    );
  }

  return (
    <View style={styles.wrap}>
      {days.map((d, i) => (
        <View key={i} style={styles.day}>
          <View style={styles.dayHead}>
            <Text style={styles.dayNo}>{i + 1}일차</Text>
            <Text style={[styles.dayName, !d.blocks.length && styles.dayEmpty]} numberOfLines={1}>
              {d.blocks.length ? customDayName(d.blocks) : '부위를 골라 주세요'}
            </Text>
            {days.length > 1 ? (
              <Pressable
                onPress={() => onChange(days.filter((_, j) => j !== i))}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`${i + 1}일차 지우기`}
              >
                <MaterialCommunityIcons name="close" size={18} color="#B8BEC7" />
              </Pressable>
            ) : null}
          </View>
          <View style={styles.chips}>
            {BLOCKS.map((b) => {
              const on = d.blocks.includes(b);
              return (
                <Pressable
                  key={b}
                  onPress={() => toggle(i, b)}
                  style={[styles.chip, on && styles.chipOn]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${i + 1}일차 ${b}`}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{b}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      {days.length < MAX_CUSTOM_DAYS ? (
        <Pressable
          onPress={() => onChange([...days, { blocks: [] }])}
          style={({ pressed }) => [styles.add, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>+ 하루 추가</Text>
        </Pressable>
      ) : null}
      <Text style={styles.note}>종목과 세트는 고른 부위에 맞춰 앱이 채워요. 부위를 많이 고를수록 부위마다 종목 수가 줄어요.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 12, gap: 8 },
  day: { backgroundColor: colors.background, borderRadius: 14, padding: 12 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  dayNo: { fontSize: 13, fontWeight: '800', color: colors.primary },
  dayName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  dayEmpty: { color: colors.subText, fontWeight: '500' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.card, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.primary },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.subText },
  chipTextOn: { color: '#fff' },
  add: { height: 40, borderRadius: 20, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  pressed: { opacity: 0.7 },
  note: { fontSize: 12, lineHeight: 17, color: colors.subText },
});
