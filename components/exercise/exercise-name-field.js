import { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors } from '../../constants/theme';
import { searchExerciseNames } from '../../lib/exercise-dictionary';

// 종목 이름 입력. 글자를 치는 동안에만 아래에 비슷한 종목 (최대 5개, 한 줄에 하나)
//   찾는 곳: 예전에 입력한 종목(previous) + 운동 사전 (lib/exercise-dictionary searchExerciseNames)
//   하나를 고르면 입력칸에 들어가고 목록·키보드가 닫힌다. 목록에 없는 이름도 그대로 입력할 수 있다.
// value, onChange(이름), previous: ['스쿼트', ...], category, placeholder
export default function ExerciseNameField({ value, onChange, previous, category, placeholder }) {
  const inputRef = useRef(null);
  const [typing, setTyping] = useState(false); // 입력칸에서 글자를 친 뒤에만 true (열자마자는 목록 없음)

  const matches = typing ? searchExerciseNames(value, { previous: previous ?? [], category }) : [];

  function choose(name) {
    onChange(name);
    setTyping(false);
    inputRef.current?.blur();
    Keyboard.dismiss();
  }

  return (
    <View>
      <TextInput
        ref={inputRef}
        style={styles.input}
        value={value}
        onChangeText={(t) => {
          setTyping(true);
          onChange(t);
        }}
        onBlur={() => setTyping(false)}
        placeholder={placeholder}
        placeholderTextColor={colors.subText}
        autoCorrect={false}
        returnKeyType="done"
      />
      {matches.length ? (
        <View style={styles.list}>
          {matches.map((n, i) => (
            <Pressable
              key={n}
              onPress={() => choose(n)}
              style={({ pressed }) => [styles.item, i > 0 && styles.itemLine, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.itemText} numberOfLines={1}>
                {n}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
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
  list: {
    marginTop: 6,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  item: { paddingHorizontal: 14, paddingVertical: 13 },
  itemLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.primaryLight },
  itemText: { fontSize: 17, color: colors.text },
});
