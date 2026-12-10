import { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useHeaderHeight } from 'expo-router/react-navigation';

import SaveStatus from '../components/save-status';
import { colors } from '../constants/theme';
import {
  cleanMissing,
  countHave,
  equipmentByGroup,
  equipmentExamples,
  searchEquipment,
  TOTAL_EQUIPMENT,
} from '../lib/gym-equipment';
import { useProfile } from '../lib/profile';
import { saveGymMissingEquipment } from '../lib/storage';
import { useAutoSave, useSaveBeforeLeave } from '../lib/use-auto-save';

// "내 헬스장 기구" 화면 (22일차): 내 정보 → 운동 장소(헬스장) 아래 줄을 눌러서 연다.
//   기구 목록: data/gym-equipment.json (묶음별). 처음에는 모두 체크(있음) → 없는 기구만 체크를 푼다
//   저장: 프로필의 gymMissingEquipment (없는 기구 코드만). 체크를 바꾸는 순간 자동 저장 (lib/use-auto-save.js)
//     빠르게 여러 개 눌러도: 누를 때마다 "지금까지 바뀐 전체 목록"을 저장 대기에 넣고,
//     저장은 한 번에 하나씩, 보내는 동안 바뀌면 가장 마지막 목록을 이어서 보낸다 → 빠지는 것 없음
//   묶음은 접어 두고 누르면 펼친다. 검색하면 맞는 기구만 펼쳐서 보여 준다 (브랜드 이름으로도 검색)
//   검색 중 "모두 선택 / 모두 해제"는 보이는 기구에만
//   루틴 추천은 체크된 기구로 할 수 있는 운동만 고른다 (lib/routine-builder.js)

export default function GymEquipmentScreen() {
  const { profile, patch } = useProfile();
  const headerHeight = useHeaderHeight();

  // 없는 기구 코드 (화면의 기준 값). 빠르게 누를 때 바로 앞 변경을 놓치지 않게 ref 로도 들고 있는다
  const [missing, setMissing] = useState(() => cleanMissing(profile?.gymMissingEquipment));
  const missingRef = useRef(missing);
  const [query, setQuery] = useState('');
  const [openGroups, setOpenGroups] = useState([]); // 펼친 묶음 (처음에는 모두 접힘, 검색 중에는 모두 펼침)
  const searching = query.trim().length > 0;
  const toggleGroup = (group) =>
    setOpenGroups((cur) => (cur.includes(group) ? cur.filter((g) => g !== group) : [...cur, group]));

  const autoSave = useAutoSave(async (codes) => {
    const saved = await saveGymMissingEquipment(codes);
    patch({ gymMissingEquipment: saved }); // 내 정보의 "n개 있음"도 바로 바뀌게
  });
  useSaveBeforeLeave(autoSave); // 나갈 때 남은 변경 저장

  function change(nextMissing) {
    missingRef.current = nextMissing;
    setMissing(nextMissing);
    autoSave.schedule(nextMissing, { immediate: true });
  }

  function toggle(code) {
    const cur = missingRef.current;
    change(cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code]);
  }

  // 묶음의 (보이는) 기구를 모두 있음 / 모두 없음으로
  function setAll(items, have) {
    const codes = items.map((e) => e.code);
    const cur = missingRef.current;
    const next = have ? cur.filter((c) => !codes.includes(c)) : [...new Set([...cur, ...codes])];
    if (next.length !== cur.length) change(next);
  }

  const groups = useMemo(() => equipmentByGroup(searchEquipment(query)), [query]);
  const missingSet = new Set(missing);
  const saveError = autoSave.error?.missingColumn ? '아직 저장할 수 없어요. (서버 준비 중)' : undefined;

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <SaveStatus status={autoSave.status} onRetry={autoSave.retry} errorText={saveError} />

        <Text style={styles.guide}>없는 기구만 체크를 풀어주세요</Text>
        <Text style={styles.count}>체크된 기구로만 루틴을 추천해요</Text>
        <Text style={styles.count}>
          전체 {TOTAL_EQUIPMENT}개 중 {countHave(missing)}개 있음
        </Text>

        <View style={styles.searchBox}>
          <MaterialCommunityIcons name="magnify" size={22} color={colors.subText} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="기구·브랜드 검색 (예: 해머 하이로우)"
            placeholderTextColor={colors.subText}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="기구 이름 검색"
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="검색어 지우기">
              <MaterialCommunityIcons name="close-circle" size={20} color={colors.subText} />
            </Pressable>
          ) : null}
        </View>

        {groups.length === 0 ? <Text style={styles.empty}>찾는 기구가 없어요.</Text> : null}

        {groups.map(({ group, items }) => {
          const open = searching || openGroups.includes(group);
          const haveCount = items.filter((e) => !missingSet.has(e.code)).length;
          return (
          <View key={group} style={styles.group}>
            <Pressable
              onPress={() => toggleGroup(group)}
              disabled={searching}
              style={({ pressed }) => [styles.groupBar, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={`${group}, ${items.length}개 중 ${haveCount}개 있음`}
            >
              <Text style={styles.groupTitle}>{group}</Text>
              <Text style={styles.groupCount}>
                {haveCount} / {items.length}
              </Text>
              {searching ? null : (
                <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={24} color={colors.subText} />
              )}
            </Pressable>
            {open ? (
            <>
            <View style={styles.groupHeader}>
              <Pressable
                onPress={() => setAll(items, true)}
                hitSlop={8}
                style={styles.groupButton}
                accessibilityRole="button"
                accessibilityLabel={`${group} 모두 선택`}
              >
                <Text style={styles.groupButtonText}>모두 선택</Text>
              </Pressable>
              <Text style={styles.divider}>/</Text>
              <Pressable
                onPress={() => setAll(items, false)}
                hitSlop={8}
                style={styles.groupButton}
                accessibilityRole="button"
                accessibilityLabel={`${group} 모두 해제`}
              >
                <Text style={styles.groupButtonText}>모두 해제</Text>
              </Pressable>
            </View>

            <View style={styles.card}>
              {items.map((item, i) => {
                const have = !missingSet.has(item.code);
                const examples = equipmentExamples(item.code);
                return (
                  <Pressable
                    key={item.code}
                    onPress={() => toggle(item.code)}
                    style={({ pressed }) => [styles.row, i > 0 && styles.rowBorder, pressed && styles.pressed]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: have }}
                    accessibilityLabel={item.name}
                  >
                    <MaterialCommunityIcons
                      name={have ? 'checkbox-marked' : 'checkbox-blank-outline'}
                      size={26}
                      color={have ? colors.primary : colors.subText}
                    />
                    <View style={styles.rowText}>
                      <Text style={[styles.name, !have && styles.nameOff]}>{item.name}</Text>
                      {examples.length ? <Text style={styles.examples}>{examples.join(' · ')}</Text> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            </>
            ) : null}
          </View>
          );
        })}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, paddingBottom: 48, backgroundColor: colors.background, flexGrow: 1 },
  guide: { fontSize: 18, fontWeight: '700', color: colors.text, textAlign: 'center' },
  count: { marginTop: 4, fontSize: 15, color: colors.subText, textAlign: 'center' },
  searchBox: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  searchInput: { flex: 1, fontSize: 17, color: colors.text, paddingVertical: 0 },
  empty: { marginTop: 24, fontSize: 16, color: colors.subText, textAlign: 'center' },
  group: { marginTop: 12 },
  groupBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  groupCount: { fontSize: 15, color: colors.subText },
  groupHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginVertical: 8, paddingHorizontal: 4 },
  groupTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text },
  groupButton: { paddingVertical: 4, paddingHorizontal: 2 },
  groupButtonText: { fontSize: 14, fontWeight: '600', color: colors.primary },
  divider: { marginHorizontal: 6, fontSize: 14, color: colors.border },
  card: { borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 14 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.primaryLight },
  rowText: { flex: 1 },
  name: { fontSize: 17, fontWeight: '600', color: colors.text },
  nameOff: { color: colors.subText },
  examples: { marginTop: 2, fontSize: 13, color: colors.subText },
});
