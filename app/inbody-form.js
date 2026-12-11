import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';

import MonthCalendar from '../components/month-calendar';
import { colors } from '../constants/theme';
import { formatKoreanDate, isDateKey, todayKey } from '../lib/date';
import { checkField, deleteInbodyRecord, INBODY_FIELDS, loadInbodyRecord, saveInbodyRecord } from '../lib/inbody';
import { cleanNumber, toNumber, toText } from '../lib/number-input';

// 인바디 입력·수정 (25일차, 아래에서 올라오는 창).
//   /inbody-form                    → 직접 입력 (빈칸)
//   /inbody-form?prefill={...}      → 결과지 사진에서 AI 가 읽은 숫자로 채움 (노란 칸 = AI 가 읽은 칸). 확인 후 저장
//   /inbody-form?id=12              → 기록 수정 (지우기 가능)
//   빈칸은 저장하지 않아도 된다 (결과지에 없는 칸). 날짜는 달력으로.

export default function InbodyFormScreen() {
  const params = useLocalSearchParams();
  const headerHeight = useHeaderHeight();
  const editId = params.id ? Number(params.id) : null;
  const prefill = (() => {
    try {
      return params.prefill ? JSON.parse(params.prefill) : null;
    } catch {
      return null;
    }
  })();

  const [loading, setLoading] = useState(Boolean(editId));
  const [date, setDate] = useState(() => (isDateKey(prefill?.date) ? prefill.date : todayKey()));
  const [showCalendar, setShowCalendar] = useState(false);
  const [inputs, setInputs] = useState(() =>
    Object.fromEntries(INBODY_FIELDS.map((f) => [f.key, toText(prefill?.values?.[f.key] ?? null)]))
  );
  const [fromAi] = useState(() => new Set(INBODY_FIELDS.filter((f) => prefill?.values?.[f.key] != null).map((f) => f.key)));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!editId) return;
    loadInbodyRecord(editId)
      .then((r) => {
        setDate(r.date);
        setInputs(Object.fromEntries(INBODY_FIELDS.map((f) => [f.key, toText(r[f.key])])));
      })
      .catch(() => setMessage('기록을 불러오지 못했어요.'))
      .finally(() => setLoading(false));
  }, [editId]);

  function change(key, text, decimals) {
    setInputs((prev) => ({ ...prev, [key]: cleanNumber(text, decimals) }));
    setErrors((prev) => ({ ...prev, [key]: null }));
    setMessage('');
  }

  async function handleSave() {
    const values = {};
    const nextErrors = {};
    for (const f of INBODY_FIELDS) {
      const v = toNumber(inputs[f.key]);
      values[f.key] = v;
      const problem = checkField(f, v);
      if (problem) nextErrors[f.key] = problem;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setMessage('빨간 안내가 있는 칸을 고쳐 주세요.');
      return;
    }
    if (INBODY_FIELDS.every((f) => values[f.key] === null)) {
      setMessage('숫자를 하나 이상 적어 주세요.');
      return;
    }
    setSaving(true);
    try {
      await saveInbodyRecord({ id: editId, date, source: prefill ? 'photo' : 'manual', ...values });
      router.back();
    } catch (e) {
      setMessage(e.message);
      setSaving(false);
    }
  }

  function handleDelete() {
    Alert.alert('이 기록을 지울까요?', `${formatKoreanDate(date)} 인바디 기록\n지우면 되돌릴 수 없어요.`, [
      { text: '취소', style: 'cancel' },
      {
        text: '지우기',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteInbodyRecord(editId);
            router.back();
          } catch (e) {
            setMessage(e.message);
          }
        },
      },
    ]);
  }

  const title = editId ? '인바디 수정' : prefill ? '읽은 숫자 확인' : '인바디 직접 입력';

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <Stack.Screen
        options={{
          title,
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button">
              <Text style={styles.headerButton}>취소</Text>
            </Pressable>
          ),
        }}
      />
      {loading ? (
        <ActivityIndicator style={styles.loading} color={colors.primary} />
      ) : (
        <ScrollView style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {prefill ? (
            <Text style={styles.aiNote}>
              노란 칸은 결과지에서 읽은 숫자예요. 결과지와 같은지 꼭 확인해 주세요.
              {params.remaining ? ` (오늘 남은 결과지 읽기 ${params.remaining}회)` : ''}
            </Text>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.label}>측정일</Text>
            <Pressable
              onPress={() => setShowCalendar((s) => !s)}
              style={({ pressed }) => [styles.dateButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`측정일 ${formatKoreanDate(date)}, 누르면 달력`}
            >
              <Text style={styles.dateText}>{formatKoreanDate(date)}</Text>
            </Pressable>
            {showCalendar ? (
              <MonthCalendar
                selected={date}
                maxDate={todayKey()}
                onSelect={(d) => {
                  setDate(d);
                  setShowCalendar(false);
                }}
              />
            ) : null}
          </View>

          <View style={styles.card}>
            {INBODY_FIELDS.map((f, i) => (
              <View key={f.key} style={[styles.row, i > 0 && styles.rowBorder]}>
                <Text style={styles.rowLabel}>{f.label}</Text>
                <View style={styles.inputBox}>
                  <TextInput
                    style={[styles.input, fromAi.has(f.key) && styles.inputAi, errors[f.key] && styles.inputError]}
                    value={inputs[f.key]}
                    onChangeText={(t) => change(f.key, t, f.decimals)}
                    keyboardType={f.decimals ? 'decimal-pad' : 'number-pad'}
                    placeholder="—"
                    placeholderTextColor={colors.subText}
                    accessibilityLabel={`${f.label}${f.unit ? ` ${f.unit}` : ''}`}
                  />
                  <Text style={styles.unit}>{f.unit}</Text>
                </View>
                {errors[f.key] ? <Text style={styles.fieldError}>{errors[f.key]}</Text> : null}
              </View>
            ))}
            <Text style={styles.hint}>결과지에 없는 칸은 비워 두세요.</Text>
          </View>

          {message ? <Text style={styles.error} accessibilityRole="alert">{message}</Text> : null}

          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={({ pressed }) => [styles.save, (pressed || saving) && styles.pressed]}
            accessibilityRole="button"
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>저장</Text>}
          </Pressable>
          {editId ? (
            <Pressable onPress={handleDelete} style={styles.delete} accessibilityRole="button">
              <Text style={styles.deleteText}>이 기록 지우기</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 48 },
  loading: { marginTop: 40 },
  pressed: { opacity: 0.7 },
  headerButton: { fontSize: 17, color: colors.primary },
  aiNote: {
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.warningBg,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    fontSize: 15,
    lineHeight: 22,
    color: colors.warningText,
  },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 12 },
  label: { fontSize: 17, fontWeight: '700', color: colors.text, marginBottom: 8 },
  dateButton: { minHeight: 48, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border, justifyContent: 'center', paddingHorizontal: 14, marginBottom: 8 },
  dateText: { fontSize: 18, color: colors.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingVertical: 8 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowLabel: { flex: 1, fontSize: 17, color: colors.text },
  inputBox: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: {
    width: 110,
    height: 46,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 19,
    textAlign: 'right',
    color: colors.text,
    backgroundColor: '#fff',
  },
  inputAi: { backgroundColor: colors.warningBg, borderColor: colors.warningBorder },
  inputError: { borderColor: '#C62828' },
  unit: { width: 40, fontSize: 15, color: colors.subText },
  fieldError: { width: '100%', marginTop: 4, fontSize: 14, color: '#C62828' },
  hint: { marginTop: 8, fontSize: 13, color: colors.subText },
  error: { marginBottom: 12, fontSize: 15, fontWeight: '600', color: '#C62828', textAlign: 'center' },
  save: { height: 56, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  saveText: { fontSize: 18, fontWeight: '700', color: '#fff' },
  delete: { marginTop: 14, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  deleteText: { fontSize: 16, color: '#C62828', textDecorationLine: 'underline' },
});
