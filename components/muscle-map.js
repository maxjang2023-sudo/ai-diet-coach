import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Body from 'react-native-body-highlighter';

import { colors } from '../constants/theme';
import { findExercise } from '../lib/exercise-dictionary';
import { exerciseTip } from '../lib/exercise-tips';

// 근육 지도: 종목이 쓰는 근육을 앞모습·뒷모습 그림에 색칠하고, 아래에 한글로도 적는다.
//   근육 정보: data/exercise-dictionary.json 의 muscles (예전 이름 aliases 로도 찾음)
//   주로 쓰는 근육(primary) = 빨강, 같이 쓰는 근육(secondary) = 연한 빨강, 나머지 = 연한 회색
//   유산소 · 사전에 없는 종목 · 근육 정보가 없는 종목이면 아무것도 보여 주지 않는다.
// props: name (종목 이름), sex ('남' | '여', 내 정보의 성별. 없으면 남자 그림)
// 32일차: 그림은 작게(왼쪽) + 오른쪽에 근육 이름, 그림을 누르면 크게 (창). 아래에 운동 팁 (lib/exercise-tips).
//   유산소처럼 그림이 없는 종목도 팁은 보여 준다.

const PRIMARY_COLOR = '#D92D20';
const SECONDARY_COLOR = '#F7A8A0';
const REST_COLOR = '#E4E7EC';
// 이 라이브러리는 intensity 1 → colors[0], intensity 2 → colors[1]
const HIGHLIGHT_COLORS = [PRIMARY_COLOR, SECONDARY_COLOR];

// 그림 한 장의 원래 크기 (라이브러리: scale 1 = 가로 200 × 세로 400)
const BODY_WIDTH = 200;
const GAP = 12; // 앞모습과 뒷모습 사이
const MAX_SCALE = 0.6; // 넓은 화면에서도 너무 커지지 않게
const SMALL_SCALE = 0.22; // 작게 보기 (그림 한 장 약 44 × 88)

const KOREAN = {
  chest: '가슴',
  'upper-back': '등',
  'lower-back': '허리',
  deltoids: '어깨',
  trapezius: '승모근',
  biceps: '이두',
  triceps: '삼두',
  forearm: '전완',
  abs: '복근',
  obliques: '옆구리',
  quadriceps: '대퇴사두',
  hamstring: '햄스트링',
  gluteal: '둔근',
  adductors: '내전근',
  calves: '종아리',
  tibialis: '정강이',
};
const koreanName = (slug) => KOREAN[slug] ?? slug;

// 종목 이름 → { primary, secondary } (그림을 숨길 종목이면 null)
export function musclesFor(name) {
  const exercise = findExercise(name);
  if (!exercise || exercise.part === '유산소') return null;
  const primary = exercise.muscles?.primary ?? [];
  // 주로 쓰는 근육에 이미 있으면 같이 쓰는 근육에서는 뺀다
  const secondary = (exercise.muscles?.secondary ?? []).filter((m) => !primary.includes(m));
  if (!primary.length && !secondary.length) return null;
  return { primary, secondary };
}

export default function MuscleMap({ name, sex, style }) {
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState(0); // 크게 보기 창 안의 폭
  const muscles = musclesFor(name);
  const tip = exerciseTip(name);
  if (!muscles && !tip) return null;

  const data = muscles
    ? [
        ...muscles.primary.map((slug) => ({ slug, intensity: 1 })),
        ...muscles.secondary.map((slug) => ({ slug, intensity: 2 })),
      ]
    : [];
  const gender = sex === '여' ? 'female' : 'male';
  const bigScale = Math.min(MAX_SCALE * 1.4, Math.max(0, (width - GAP) / 2 / BODY_WIDTH));

  function bodies(scale, labels) {
    return ['front', 'back'].map((side) => (
      <View key={side} style={styles.body}>
        <Body
          data={data}
          colors={HIGHLIGHT_COLORS}
          side={side}
          gender={gender}
          scale={scale}
          defaultFill={REST_COLOR}
          border="#C9CDD4"
        />
        {labels ? <Text style={styles.sideLabel}>{side === 'front' ? '앞' : '뒤'}</Text> : null}
      </View>
    ));
  }

  return (
    <View style={[styles.wrap, style]}>
      {muscles ? (
        <View style={styles.row}>
          <Pressable
            onPress={() => setOpen(true)}
            style={({ pressed }) => [styles.thumb, pressed && styles.pressed]}
            accessibilityRole="imagebutton"
            accessibilityLabel="근육 그림 크게 보기"
          >
            <View style={styles.bodies}>{bodies(SMALL_SCALE, false)}</View>
            <View style={styles.zoom}>
              <MaterialCommunityIcons name="magnify-plus-outline" size={14} color={colors.subText} />
            </View>
          </Pressable>
          <View style={styles.muscleText}>
            {muscles.primary.length ? (
              <View style={styles.legendRow}>
                <View style={[styles.dot, { backgroundColor: PRIMARY_COLOR }]} />
                <Text style={styles.legend}>
                  <Text style={styles.legendHead}>주로 </Text>
                  {muscles.primary.map(koreanName).join(', ')}
                </Text>
              </View>
            ) : null}
            {muscles.secondary.length ? (
              <View style={styles.legendRow}>
                <View style={[styles.dot, { backgroundColor: SECONDARY_COLOR }]} />
                <Text style={styles.legend}>
                  <Text style={styles.legendHead}>같이 </Text>
                  {muscles.secondary.map(koreanName).join(', ')}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      {tip ? (
        <View style={styles.tipBox}>
          <MaterialCommunityIcons name="lightbulb-on-outline" size={18} color={colors.primary} />
          <Text style={styles.tipText}>{tip}</Text>
        </View>
      ) : null}

      {muscles ? (
        <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="닫기">
            <View style={styles.sheet} onLayout={(e) => setWidth(e.nativeEvent.layout.width - 32)}>
              <Text style={styles.sheetTitle}>{name}</Text>
              {bigScale > 0 ? <View style={styles.bodiesBig}>{bodies(bigScale, true)}</View> : null}
              <Text style={styles.sheetText}>
                {[
                  muscles.primary.length ? `주로 쓰는 근육: ${muscles.primary.map(koreanName).join(', ')}` : null,
                  muscles.secondary.length ? `같이 쓰는 근육: ${muscles.secondary.map(koreanName).join(', ')}` : null,
                ]
                  .filter(Boolean)
                  .join('\n')}
              </Text>
              <Text style={styles.close}>아무 곳이나 누르면 닫혀요</Text>
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 12, width: '100%', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { backgroundColor: colors.background, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 10 },
  pressed: { opacity: 0.7 },
  bodies: { flexDirection: 'row', gap: 4 },
  bodiesBig: { flexDirection: 'row', justifyContent: 'center', gap: GAP, marginVertical: 8 },
  body: { alignItems: 'center' },
  zoom: { position: 'absolute', right: 4, bottom: 4 },
  sideLabel: { marginTop: 2, fontSize: 13, color: colors.subText },
  muscleText: { flex: 1, gap: 6 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legend: { flex: 1, fontSize: 14, color: colors.text },
  legendHead: { color: colors.subText },
  tipBox: { flexDirection: 'row', gap: 8, backgroundColor: colors.primaryLight, borderRadius: 14, padding: 12 },
  tipText: { flex: 1, fontSize: 14, lineHeight: 21, color: colors.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 16 },
  sheet: { backgroundColor: colors.card, borderRadius: 20, padding: 16 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: colors.text, textAlign: 'center' },
  sheetText: { marginTop: 4, fontSize: 15, lineHeight: 22, color: colors.text, textAlign: 'center' },
  close: { marginTop: 10, fontSize: 13, color: colors.subText, textAlign: 'center' },
});
