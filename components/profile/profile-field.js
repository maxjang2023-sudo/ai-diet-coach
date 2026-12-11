import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../constants/theme';
import { cleanNumber } from '../../lib/number-input';
import {
  ACTIVITY_OPTIONS,
  DAIRY_PREF_OPTIONS,
  KOREAN_PREF_OPTIONS,
  MODE_OPTIONS,
  ROUTINE_STYLE_OPTIONS,
  SEX_OPTIONS,
  WORKOUT_DAYS_OPTIONS,
  WORKOUT_LEVEL_OPTIONS,
  WORKOUT_PLACE_OPTIONS,
  CUSTOM_SPLIT_EXAMPLE,
  WORKOUT_MINUTES_OPTIONS,
  WORKOUT_SPLIT_OPTIONS,
} from '../../lib/profile-form';
import CustomSplitEditor from './custom-split-editor';
import ChoiceList from './choice-list';
import Glp1Fields from './glp1-fields';

// 프로필 입력칸 하나. fieldKey 에 맞는 입력을 보여 준다.
// form: 프로필 입력 상태 (lib/profile-form 의 EMPTY_PROFILE_FORM 모양), onChange(바뀐 값들)
// autoFocus: 처음 설정 화면에서 글자 입력칸에 바로 커서

const NUMBER_FIELDS = {
  birthYear: { unit: '년', decimals: 0, placeholder: '예: 1985', maxLength: 4 },
  heightCm: { unit: 'cm', decimals: 1, placeholder: '예: 165' },
  startWeightKg: { unit: 'kg', decimals: 1, placeholder: '예: 72.4' },
  goalWeightKg: { unit: 'kg', decimals: 1, placeholder: '예: 65' },
};

export default function ProfileField({ fieldKey, form, onChange, autoFocus = false }) {
  if (fieldKey === 'nickname') {
    return (
      <TextInput
        style={styles.input}
        value={form.nickname}
        onChangeText={(t) => onChange({ nickname: t })}
        placeholder="예: 다이어터"
        placeholderTextColor={colors.subText}
        maxLength={20}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="done"
      />
    );
  }

  if (fieldKey === 'sex') {
    return <ChoiceList horizontal options={SEX_OPTIONS} value={form.sex} onChange={(v) => onChange({ sex: v })} />;
  }

  if (fieldKey === 'koreanPref') {
    return (
      <ChoiceList
        horizontal
        options={KOREAN_PREF_OPTIONS}
        value={form.koreanPref ?? '보통'}
        onChange={(v) => onChange({ koreanPref: v })}
      />
    );
  }

  if (fieldKey === 'dairyPref') {
    return (
      <ChoiceList
        options={DAIRY_PREF_OPTIONS}
        value={form.dairyPref ?? '우유 빼기'}
        onChange={(v) => onChange({ dairyPref: v })}
      />
    );
  }

  // 분할 (33일차): 설명이 붙은 세로 목록
  if (fieldKey === 'workoutSplit') {
    return (
      <View>
        <ChoiceList
          options={WORKOUT_SPLIT_OPTIONS}
          value={form.workoutSplit ?? '자동'}
          onChange={(v) =>
            // 나만의 분할을 처음 고르면 예시 3일을 채워 둔다
            onChange(
              v === '나만의 분할' && !(form.workoutCustomSplit ?? []).length
                ? { workoutSplit: v, workoutCustomSplit: CUSTOM_SPLIT_EXAMPLE }
                : { workoutSplit: v }
            )
          }
        />
        {form.workoutSplit === '나만의 분할' ? (
          <CustomSplitEditor days={form.workoutCustomSplit ?? []} onChange={(days) => onChange({ workoutCustomSplit: days })} />
        ) : null}
      </View>
    );
  }

  // 하루 운동 시간 (33일차)
  if (fieldKey === 'workoutMinutes') {
    return (
      <ChoiceList
        horizontal
        options={WORKOUT_MINUTES_OPTIONS}
        value={form.workoutMinutes ?? 0}
        onChange={(v) => onChange({ workoutMinutes: v })}
      />
    );
  }

  // 운동 추천 설정 (가로 선택 4개)
  const workout = {
    workoutPlace: [WORKOUT_PLACE_OPTIONS, '헬스장'],
    workoutLevel: [WORKOUT_LEVEL_OPTIONS, '초급'],
    workoutDays: [WORKOUT_DAYS_OPTIONS, 3],
    routineStyle: [ROUTINE_STYLE_OPTIONS, '자동'],
  }[fieldKey];
  if (workout) {
    return (
      <ChoiceList
        horizontal
        options={workout[0]}
        value={form[fieldKey] ?? workout[1]}
        onChange={(v) => onChange({ [fieldKey]: v })}
      />
    );
  }

  if (fieldKey === 'activityLevel') {
    return (
      <ChoiceList
        options={ACTIVITY_OPTIONS}
        value={form.activityLevel}
        onChange={(v) => onChange({ activityLevel: v })}
      />
    );
  }

  if (fieldKey === 'mode') {
    return (
      <View>
        <ChoiceList options={MODE_OPTIONS} value={form.mode} onChange={(v) => onChange({ mode: v })} />
        {form.mode === 'GLP-1' ? (
          <Glp1Fields drug={form.glp1Drug} onChange={onChange} />
        ) : null}
      </View>
    );
  }

  const info = NUMBER_FIELDS[fieldKey];
  if (!info) return null;
  return (
    <View style={styles.inputRow}>
      <TextInput
        style={[styles.input, styles.flex]}
        value={form[fieldKey]}
        onChangeText={(t) => onChange({ [fieldKey]: cleanNumber(t, info.decimals) })}
        keyboardType={info.decimals === 0 ? 'number-pad' : 'decimal-pad'}
        placeholder={info.placeholder}
        placeholderTextColor={colors.subText}
        maxLength={info.maxLength}
        autoFocus={autoFocus}
      />
      <Text style={styles.unit}>{info.unit}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 20,
    color: colors.text,
    backgroundColor: '#fff',
  },
  unit: { fontSize: 18, color: colors.subText, minWidth: 30 },
});
