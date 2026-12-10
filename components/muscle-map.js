import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Body from 'react-native-body-highlighter';

import { colors } from '../constants/theme';
import { findExercise } from '../lib/exercise-dictionary';

// 근육 지도: 종목이 쓰는 근육을 앞모습·뒷모습 그림에 색칠하고, 아래에 한글로도 적는다.
//   근육 정보: data/exercise-dictionary.json 의 muscles (예전 이름 aliases 로도 찾음)
//   주로 쓰는 근육(primary) = 빨강, 같이 쓰는 근육(secondary) = 연한 빨강, 나머지 = 연한 회색
//   유산소 · 사전에 없는 종목 · 근육 정보가 없는 종목이면 아무것도 보여 주지 않는다.
// props: name (종목 이름), sex ('남' | '여', 내 정보의 성별. 없으면 남자 그림)

const PRIMARY_COLOR = '#D92D20';
const SECONDARY_COLOR = '#F7A8A0';
const REST_COLOR = '#E4E7EC';
// 이 라이브러리는 intensity 1 → colors[0], intensity 2 → colors[1]
const HIGHLIGHT_COLORS = [PRIMARY_COLOR, SECONDARY_COLOR];

// 그림 한 장의 원래 크기 (라이브러리: scale 1 = 가로 200 × 세로 400)
const BODY_WIDTH = 200;
const GAP = 12; // 앞모습과 뒷모습 사이
const MAX_SCALE = 0.6; // 넓은 화면에서도 너무 커지지 않게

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
  const [width, setWidth] = useState(0); // 그림이 놓일 칸의 실제 폭
  const muscles = musclesFor(name);
  if (!muscles) return null;

  const data = [
    ...muscles.primary.map((slug) => ({ slug, intensity: 1 })),
    ...muscles.secondary.map((slug) => ({ slug, intensity: 2 })),
  ];
  const gender = sex === '여' ? 'female' : 'male';
  // 칸 폭에 두 장이 나란히 들어가는 크기 (작은 화면이면 더 작게)
  const scale = Math.min(MAX_SCALE, Math.max(0, (width - GAP) / 2 / BODY_WIDTH));

  const lines = [
    muscles.primary.length ? `주로 쓰는 근육: ${muscles.primary.map(koreanName).join(', ')}` : null,
    muscles.secondary.length ? `같이 쓰는 근육: ${muscles.secondary.map(koreanName).join(', ')}` : null,
  ].filter(Boolean);

  return (
    <View style={[styles.wrap, style]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {scale > 0 ? (
        <View style={styles.bodies} accessible accessibilityLabel={`근육 그림. ${lines.join('. ')}`}>
          {['front', 'back'].map((side) => (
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
              <Text style={styles.sideLabel}>{side === 'front' ? '앞' : '뒤'}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Text style={styles.text}>{lines.join(' / ')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 12, width: '100%' },
  bodies: { flexDirection: 'row', justifyContent: 'center', gap: GAP },
  body: { alignItems: 'center' },
  sideLabel: { marginTop: 2, fontSize: 13, color: colors.subText },
  text: { marginTop: 8, fontSize: 15, lineHeight: 21, color: colors.text, textAlign: 'center' },
});
