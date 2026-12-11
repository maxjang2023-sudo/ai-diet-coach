import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { colors } from '../../constants/theme';
import { defaultPortion, describeServing, displayBrand } from '../../lib/food-nutrition';
import { formatNumber } from '../../lib/number-input';
import { aiEstimateText, itemNutrition } from '../../lib/photo-meal';
import FoodSearch from '../meal/food-search';
import ServingPicker from '../meal/serving-picker';

// 사진 기록 확인 화면의 음식 한 줄:
//   AI 추정 → foods 후보(최대 5개, 첫 번째 기본 선택) → 양(인분 버튼/g 입력) → 계산된 영양값 → 빼기
// item: lib/photo-meal.js 의 한 줄 모양, onChange(바꿀 값들), onRemove()
//   (식단 추천 확인 화면도 이 카드를 쓴다: item.label = 맨 위 제목, 예: "추천 양: 2/3공기 (140g)")
export default function PhotoItemCard({ item, index, onChange, onRemove }) {
  const [searching, setSearching] = useState(item.ai === null && !item.food); // 직접 추가한 줄은 검색창부터
  // 33일차: 후보 목록은 접어 둔다 (고른 음식 한 줄만). "다른 음식" 을 누르면 후보 + 직접 검색
  const [showOthers, setShowOthers] = useState(false);
  const n = itemNutrition(item);

  function choose(food) {
    // AI 줄은 AI 가 추정한 양을 그대로 두고, 직접 추가한 줄은 1인분(없으면 100g)으로 시작
    const portion = item.ai ? null : defaultPortion(food);
    onChange({
      food,
      multiplier: portion ? portion.multiplier : null,
      amountInput: portion ? String(portion.amount) : item.amountInput,
    });
    setSearching(false);
    setShowOthers(false);
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.number}>{index + 1}</Text>
        <Text style={styles.estimate}>
          {item.ai ? aiEstimateText(item.ai, item.food) : item.label ?? '직접 추가한 음식'}
        </Text>
        <Pressable
          onPress={onRemove}
          hitSlop={8}
          style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`${index + 1}번 음식 빼기`}
        >
          <Text style={styles.removeText}>빼기</Text>
        </Pressable>
      </View>

      {/* foods 후보 (33일차: 고른 것만 보이고, 나머지는 "다른 음식 n개" 로 펼침) */}
      {item.ai ? (
        item.search === 'loading' ? (
          <View style={styles.searchingRow}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.sub}>"{item.ai.name}" 찾는 중…</Text>
          </View>
        ) : item.search === 'error' ? (
          <Text style={styles.error}>음식을 찾지 못했어요. 아래 "직접 검색"을 눌러 주세요.</Text>
        ) : !item.candidates.length ? (
          <Text style={[styles.sub, styles.gapTop]}>"{item.ai.name}"(으)로 찾은 음식이 없어요. 직접 검색해 주세요.</Text>
        ) : null
      ) : null}

      {item.ai && item.candidates?.length && (showOthers || !item.food) ? (
        <View style={styles.candidates}>
          {item.candidates.map((c) => {
            const selected = item.food?.id === c.id && item.food?.source === c.source;
            return (
              <Pressable
                key={`${c.source}:${c.id}`}
                onPress={() => choose(c)}
                style={[styles.candidate, selected && styles.candidateSelected]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <MaterialCommunityIcons
                  name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                  size={20}
                  color={selected ? colors.primary : '#B8BEC7'}
                />
                <View style={styles.flex}>
                  <Text style={styles.candidateName} numberOfLines={1}>
                    {c.name}
                    {c.brand ? <Text style={styles.brand}> · {displayBrand(c.brand)}</Text> : null}
                  </Text>
                  <Text style={styles.sub}>{describeServing(c)}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* 직접 검색 (기존 음식 검색 재사용) */}
      {searching ? (
        <View style={styles.searchBox}>
          <FoodSearch onPick={choose} />
          {item.food || item.ai ? (
            <Pressable onPress={() => setSearching(false)} hitSlop={6} style={styles.link} accessibilityRole="button">
              <Text style={styles.linkText}>검색 닫기</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.links}>
          {item.ai && item.food && item.candidates?.length > 1 ? (
            <Pressable onPress={() => setShowOthers((v) => !v)} hitSlop={6} style={styles.pill} accessibilityRole="button">
              <Text style={styles.pillText}>{showOthers ? '후보 접기 ▴' : `다른 음식 ${item.candidates.length - 1}개 ▾`}</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => setSearching(true)} hitSlop={6} style={styles.pill} accessibilityRole="button">
            <MaterialCommunityIcons name="magnify" size={16} color={colors.primary} />
            <Text style={styles.pillText}>직접 검색</Text>
          </Pressable>
        </View>
      )}

      {/* 양 (기존 인분 버튼 / g 입력 그대로) + 계산된 영양값 */}
      {item.food ? (
        <>
          <ServingPicker
            food={item.food}
            multiplier={item.multiplier}
            amountInput={item.amountInput}
            onChange={({ multiplier, amountInput }) => onChange({ multiplier, amountInput })}
            onClear={() => onChange({ food: null, multiplier: null })}
          />
          <Text style={styles.nutrition}>
            {n
              ? [
                  n.kcal === null ? null : `${formatNumber(n.kcal, 0)}kcal`,
                  n.proteinG === null ? null : `단백질 ${formatNumber(n.proteinG, 1)}g`,
                  n.carbsG === null ? null : `탄수화물 ${formatNumber(n.carbsG, 1)}g`,
                  n.fatG === null ? null : `지방 ${formatNumber(n.fatG, 1)}g`,
                ]
                  .filter(Boolean)
                  .join(' · ') || '영양 정보 없음'
              : '양을 입력하면 영양값이 계산돼요.'}
          </Text>
        </>
      ) : null}
    </View>
  );
}

// 디자인 (33일차): 둥근 카드 · 후보 접기 · 회색 칸
const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  number: {
    width: 22,
    height: 22,
    borderRadius: 11,
    overflow: 'hidden',
    textAlign: 'center',
    lineHeight: 22,
    fontSize: 12,
    fontWeight: '800',
    color: '#fff',
    backgroundColor: colors.primary,
    marginTop: 1,
  },
  estimate: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.text },
  remove: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: colors.background },
  removeText: { fontSize: 12, color: colors.subText, fontWeight: '700' },
  pressed: { opacity: 0.5 },
  searchingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  gapTop: { marginTop: 10 },
  candidates: { marginTop: 10, gap: 6 },
  candidate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: colors.background,
  },
  candidateSelected: { backgroundColor: colors.primaryLight },
  candidateName: { fontSize: 14, fontWeight: '700', color: colors.text },
  brand: { fontSize: 12, fontWeight: '400', color: colors.subText },
  sub: { fontSize: 12, color: colors.subText },
  error: { marginTop: 10, fontSize: 13, color: '#C62828' },
  searchBox: { marginTop: 10 },
  links: { flexDirection: 'row', gap: 6, marginTop: 10 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors.background,
  },
  pillText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  link: { marginTop: 8, alignSelf: 'flex-start', paddingVertical: 4 },
  linkText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  nutrition: { marginTop: 10, fontSize: 14, fontWeight: '800', color: colors.text, fontVariant: ['tabular-nums'] },
});
