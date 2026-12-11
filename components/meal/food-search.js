import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors } from '../../constants/theme';
import { describeServing, displayBrand } from '../../lib/food-nutrition';
import { searchFoods } from '../../lib/storage';

// 음식 검색창 + 결과 목록. 결과를 누르면 onPick(음식) (lib/food-nutrition 맨 위의 검색 결과 모양)
// 결과가 없으면 onTypeName(검색어) 로 "이 이름으로 직접 입력" 을 할 수 있다. (onTypeName 을 안 주면 그 링크는 숨김)

const DEBOUNCE_MS = 300;
export const SOURCE_NOTE = '영양 정보 출처: 식품의약품안전처 식품영양성분 데이터베이스 (음식 · 가공식품)';

export default function FoodSearch({ onPick, onTypeName }) {
  const [query, setQuery] = useState('');
  // 상태: idle(검색어 없음) / loading / done / error
  const [state, setState] = useState({ status: 'idle', results: [], for: '' });

  // 입력을 멈추고 0.3초 뒤에 검색 (늦게 도착한 예전 결과는 무시)
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setState({ status: 'idle', results: [], for: '' });
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      setState((prev) => ({ ...prev, status: 'loading' }));
      searchFoods(q)
        .then((results) => active && setState({ status: 'done', results, for: q }))
        .catch(() => active && setState({ status: 'error', results: [], for: q }));
    }, DEBOUNCE_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  function pick(food) {
    onPick(food);
    setQuery('');
  }

  function typeName() {
    onTypeName(query.trim());
    setQuery('');
  }

  const q = query.trim();

  return (
    <View>
      <View style={styles.searchBox}>
        <MaterialCommunityIcons name="magnify" size={20} color={colors.subText} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="음식 검색 (예: 김치찌개)"
          placeholderTextColor="#B8BEC7"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
        {state.status === 'loading' ? <ActivityIndicator color={colors.primary} /> : null}
      </View>

      {q && state.status === 'done' && state.for === q && state.results.length === 0 ? (
        <View style={styles.emptyBox}>
          {onTypeName ? (
            <>
              <Text style={styles.emptyText}>검색 결과가 없어요. 직접 입력해 주세요.</Text>
              <Pressable onPress={typeName} hitSlop={6} accessibilityRole="button">
                <Text style={styles.typeName}>"{q}" 이름으로 직접 입력하기</Text>
              </Pressable>
            </>
          ) : (
            <Text style={styles.emptyText}>검색 결과가 없어요. 다른 이름으로 검색해 보세요.</Text>
          )}
        </View>
      ) : null}

      {q && state.status === 'error' ? (
        <Text style={styles.errorText}>검색하지 못했어요. 인터넷 연결을 확인하거나 직접 입력해 주세요.</Text>
      ) : null}

      {q && state.results.length ? (
        <View style={styles.results}>
          {state.results.map((f) => (
            <Pressable
              key={`${f.source}:${f.id}`}
              onPress={() => pick(f)}
              style={({ pressed }) => [styles.resultRow, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <View style={styles.resultLeft}>
                <Text style={styles.resultName} numberOfLines={1}>
                  {f.name}
                </Text>
                {f.brand ? (
                  <Text style={styles.resultBrand} numberOfLines={1}>
                    {displayBrand(f.brand)}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.resultServing}>{describeServing(f)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <Text style={styles.source}>{SOURCE_NOTE}</Text>
    </View>
  );
}

// 디자인 (33일차): 테두리 없는 연한 회색 칸 · 둥근 알약 버튼
const styles = StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 14,
    backgroundColor: colors.background,
  },
  searchIcon: { fontSize: 16 },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 16, color: colors.text },
  emptyBox: { marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: colors.background },
  emptyText: { fontSize: 14, color: colors.text },
  typeName: { marginTop: 6, fontSize: 14, fontWeight: '700', color: colors.primary, textDecorationLine: 'underline' },
  errorText: { marginTop: 10, fontSize: 13, color: '#C62828' },
  results: { marginTop: 8, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.background },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { backgroundColor: colors.primaryLight },
  resultLeft: { flex: 1, marginRight: 8 },
  resultName: { fontSize: 15, fontWeight: '700', color: colors.text },
  resultBrand: { marginTop: 2, fontSize: 12, color: colors.subText },
  resultServing: { fontSize: 13, color: colors.subText, fontVariant: ['tabular-nums'] },
  source: { marginTop: 6, fontSize: 10, color: '#B8BEC7' },
});
