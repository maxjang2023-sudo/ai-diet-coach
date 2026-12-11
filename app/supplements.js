import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';

import { colors } from '../constants/theme';
import { rescheduleSupplementReminders } from '../lib/notifications';
import { deleteSupplement, loadSupplements, saveSupplement, TIMINGS } from '../lib/supplements';

// 내 영양제 관리 (26일차): 오늘 기록 탭 → 영양제 칸 "관리".
//   위: 추가·수정 칸 (이름, 먹는 때, 메모) / 아래: 목록 (누르면 수정, 스위치 = 지금 먹는 중, 지우기)
//   앱은 영양제를 추천하거나 먹는 양을 정하지 않는다. 사용자가 이미 먹는 것을 적는 곳.

const EMPTY = { id: null, name: '', timing: '아침', memo: '' };
const NOTE = '먹는 양과 방법은 제품 표시와 약사·의료진 안내를 따르세요. 복용 중인 약이 있으면 새 영양제를 시작하기 전에 상의하세요.';

export default function SupplementsScreen() {
  const headerHeight = useHeaderHeight();
  const [list, setList] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      setList(await loadSupplements());
    } catch {
      setList((l) => l ?? []);
      setMessage('목록을 불러오지 못했어요.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  function changed() {
    rescheduleSupplementReminders().catch(() => {});
    load();
  }

  async function handleSave() {
    if (!form.name.trim()) {
      setMessage('이름을 적어 주세요.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const old = list?.find((s) => s.id === form.id);
      await saveSupplement({ ...form, active: old ? old.active : true });
      setForm(EMPTY);
      changed();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(s, active) {
    setList((prev) => prev.map((x) => (x.id === s.id ? { ...x, active } : x)));
    try {
      await saveSupplement({ ...s, active });
      changed();
    } catch (e) {
      setMessage(e.message);
      load();
    }
  }

  function confirmDelete(s) {
    Alert.alert(`${s.name}을(를) 지울까요?`, '지난 체크 기록도 함께 지워져요. 잠깐 쉬는 거면 스위치를 끄세요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '지우기',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteSupplement(s.id);
            if (form.id === s.id) setForm(EMPTY);
            changed();
          } catch (e) {
            setMessage(e.message);
          }
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{form.id ? '영양제 수정' : '영양제 추가'}</Text>
          <Text style={styles.label}>이름</Text>
          <TextInput
            style={styles.input}
            value={form.name}
            onChangeText={(t) => setForm((f) => ({ ...f, name: t }))}
            placeholder="예: 비타민D, 오메가3, 유산균"
            placeholderTextColor={colors.subText}
            maxLength={40}
            returnKeyType="done"
          />
          <Text style={styles.label}>먹는 때</Text>
          <View style={styles.chips}>
            {TIMINGS.map((t) => {
              const on = form.timing === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => setForm((f) => ({ ...f, timing: t }))}
                  style={[styles.chip, on && styles.chipOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{t}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.label}>메모 (선택)</Text>
          <TextInput
            style={styles.input}
            value={form.memo}
            onChangeText={(t) => setForm((f) => ({ ...f, memo: t }))}
            placeholder="예: 식후, 1알"
            placeholderTextColor={colors.subText}
            maxLength={100}
          />
          {message ? <Text style={styles.error}>{message}</Text> : null}
          <View style={styles.buttonRow}>
            {form.id ? (
              <Pressable onPress={() => setForm(EMPTY)} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} accessibilityRole="button">
                <Text style={styles.secondaryText}>취소</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={({ pressed }) => [styles.primary, (pressed || saving) && styles.pressed]}
              accessibilityRole="button"
            >
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{form.id ? '수정 저장' : '추가'}</Text>}
            </Pressable>
          </View>
        </View>

        <Text style={styles.sectionTitle}>내 영양제</Text>
        {list === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : list.length === 0 ? (
          <Text style={styles.empty}>아직 등록한 영양제가 없어요.</Text>
        ) : (
          list.map((s) => (
            <View key={s.id} style={[styles.item, !s.active && styles.itemOff]}>
              <Pressable
                onPress={() => setForm({ id: s.id, name: s.name, timing: s.timing, memo: s.memo })}
                style={styles.itemMain}
                accessibilityRole="button"
                accessibilityLabel={`${s.name} 수정`}
              >
                <Text style={styles.itemName}>{s.name}</Text>
                <Text style={styles.itemSub}>
                  {s.timing}
                  {s.memo ? ` · ${s.memo}` : ''}
                  {s.active ? '' : ' · 쉬는 중'}
                </Text>
              </Pressable>
              <Switch
                value={s.active}
                onValueChange={(v) => toggleActive(s, v)}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#fff"
                accessibilityLabel={`${s.name} 지금 먹는 중`}
              />
              <Pressable onPress={() => confirmDelete(s)} hitSlop={8} style={styles.delete} accessibilityRole="button" accessibilityLabel={`${s.name} 지우기`}>
                <Text style={styles.deleteText}>지우기</Text>
              </Pressable>
            </View>
          ))
        )}
        <Text style={styles.note}>{NOTE}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 48 },
  pressed: { opacity: 0.7 },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 16 },
  cardTitle: { fontSize: 19, fontWeight: '700', color: colors.text, marginBottom: 4 },
  label: { marginTop: 12, marginBottom: 6, fontSize: 15, fontWeight: '600', color: colors.subText },
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 18,
    color: colors.text,
    backgroundColor: '#fff',
  },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, minHeight: 44, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chipOn: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  chipText: { fontSize: 15, fontWeight: '600', color: colors.text },
  chipTextOn: { color: colors.primary },
  error: { marginTop: 10, fontSize: 15, fontWeight: '600', color: '#C62828' },
  buttonRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  primary: { flex: 1, height: 52, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 17, fontWeight: '700', color: '#fff' },
  secondary: { paddingHorizontal: 20, height: 52, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 17, fontWeight: '600', color: colors.text },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 8 },
  empty: { fontSize: 16, color: colors.subText, textAlign: 'center', marginVertical: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 12, padding: 14, marginBottom: 8 },
  itemOff: { opacity: 0.6 },
  itemMain: { flex: 1, minHeight: 44, justifyContent: 'center' },
  itemName: { fontSize: 17, fontWeight: '700', color: colors.text },
  itemSub: { marginTop: 2, fontSize: 14, color: colors.subText },
  delete: { minHeight: 44, justifyContent: 'center' },
  deleteText: { fontSize: 15, color: '#C62828' },
  note: { marginTop: 12, fontSize: 14, lineHeight: 20, color: colors.subText },
});
