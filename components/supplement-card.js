import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { colors } from '../constants/theme';
import { todayKey } from '../lib/date';
import { rescheduleSupplementReminders } from '../lib/notifications';
import { loadChecks, loadSupplements, setChecked } from '../lib/supplements';

// 오늘 기록 탭의 "영양제" 칸 (26일차): 지금 먹는 영양제를 먹는 때별로 보여 주고, 누르면 바로 체크(저장).
//   등록한 게 없으면 등록 안내. 오른쪽 위 "관리"는 app/supplements.js
//   dateKey: 탭 위에서 고른 날짜

export default function SupplementCard({ dateKey }) {
  const [list, setList] = useState(null);
  const [checks, setChecks] = useState(new Set());
  const [error, setError] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([loadSupplements({ activeOnly: true }), loadChecks(dateKey)])
        .then(([l, c]) => {
          if (!active) return;
          setList(l);
          setChecks(c);
          setError('');
        })
        .catch(() => active && setError('영양제를 불러오지 못했어요.'));
      return () => {
        active = false;
      };
    }, [dateKey])
  );

  function flip(id, on) {
    setChecks((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function toggle(s) {
    const on = !checks.has(s.id);
    flip(s.id, on);
    setError('');
    try {
      await setChecked(s.id, dateKey, on);
      if (dateKey === todayKey()) rescheduleSupplementReminders().catch(() => {});
    } catch (e) {
      setError(e.message);
      flip(s.id, !on); // 되돌림
    }
  }

  const done = list ? list.filter((s) => checks.has(s.id)).length : 0;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>{list?.length ? `영양제 ${done}/${list.length}` : '영양제'}</Text>
        <Pressable onPress={() => router.push('/supplements')} hitSlop={10} style={styles.manage} accessibilityRole="button">
          <Text style={styles.manageText}>관리</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {list === null ? null : list.length === 0 ? (
        <Pressable
          onPress={() => router.push('/supplements')}
          style={({ pressed }) => [styles.empty, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.emptyText}>먹고 있는 영양제를 등록하면 여기서 매일 체크할 수 있어요</Text>
        </Pressable>
      ) : (
        list.map((s) => {
          const on = checks.has(s.id);
          return (
            <Pressable
              key={s.id}
              onPress={() => toggle(s)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${s.timing} ${s.name}`}
            >
              <MaterialCommunityIcons
                name={on ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                size={28}
                color={on ? colors.primary : colors.border}
              />
              <Text style={styles.timing}>{s.timing}</Text>
              <Text style={[styles.name, on && styles.nameDone]} numberOfLines={1}>
                {s.name}
              </Text>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { fontSize: 19, fontWeight: '700', color: colors.text },
  manage: { minHeight: 32, justifyContent: 'center' },
  manageText: { fontSize: 16, fontWeight: '600', color: colors.primary },
  error: { fontSize: 14, color: '#C62828', marginBottom: 6 },
  empty: { minHeight: 48, borderRadius: 10, backgroundColor: colors.primaryLight, padding: 12, justifyContent: 'center' },
  emptyText: { fontSize: 15, lineHeight: 21, color: colors.primary, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  timing: { width: 56, fontSize: 14, color: colors.subText },
  name: { flex: 1, fontSize: 17, color: colors.text },
  nameDone: { color: colors.subText },
  pressed: { opacity: 0.6 },
});
