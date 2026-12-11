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
        placeholderTextColor="#B8BEC7"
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

// 디자인 (33일차): 테두리 없는 회색 칸
const styles = StyleSheet.create({
  input: {
    height: 48,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
    backgroundColor: colors.background,
  },
  list: { marginTop: 6, borderRadius: 14, backgroundColor: colors.background, overflow: 'hidden' },
  item: { paddingHorizontal: 14, paddingVertical: 12 },
  itemLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.primaryLight },
  itemText: { fontSize: 15, color: colors.text },
});
