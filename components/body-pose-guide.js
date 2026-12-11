import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse, Line, Path } from 'react-native-svg';

// 몸 사진 찍기 화면 위에 그리는 자세 가이드 선 (24일차).
// 매번 같은 거리·자세로 찍도록 머리 위·발끝 가로선, 가운데 세로선, 몸 윤곽(앞/뒤 = 정면, 옆 = 옆모습)을 보여 준다.
// 터치는 받지 않는다 (pointerEvents none).

const STROKE = 'rgba(255,255,255,0.85)';
const LINE = 'rgba(255,255,255,0.45)';

// 정면 윤곽 (앞·뒤 같은 모양) — viewBox 200 x 500
const FRONT =
  'M100 92 C86 92 80 100 80 108 L80 118 C62 120 48 128 44 142 L34 250 C33 262 44 264 46 252 L58 168 ' +
  'L62 250 L64 300 L70 470 C70 482 90 482 90 470 L96 318 L104 318 L110 470 C110 482 130 482 130 470 ' +
  'L136 300 L138 250 L142 168 L154 252 C156 264 167 262 166 250 L156 142 C152 128 138 120 120 118 L120 108 C120 100 114 92 100 92 Z';
// 옆모습 윤곽 — 오른쪽을 보고 선 모습
const SIDE =
  'M98 92 C90 92 88 100 88 110 L86 120 C74 126 70 140 72 160 L74 250 C76 270 86 290 84 300 ' +
  'L86 470 C86 482 112 482 112 474 L110 318 C120 290 124 270 122 250 L124 170 C126 140 122 126 110 120 L108 110 C108 100 106 92 98 92 Z';

export default function BodyPoseGuide({ pose }) {
  const side = pose === 'side';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 200 500" preserveAspectRatio="xMidYMid meet">
        {/* 머리 위·발끝 선: 이 두 선 사이에 몸이 꽉 차게 */}
        <Line x1="10" y1="40" x2="190" y2="40" stroke={LINE} strokeWidth="1" strokeDasharray="4 4" />
        <Line x1="10" y1="482" x2="190" y2="482" stroke={LINE} strokeWidth="1" strokeDasharray="4 4" />
        {/* 가운데 세로선 */}
        <Line x1="100" y1="30" x2="100" y2="492" stroke={LINE} strokeWidth="1" strokeDasharray="2 6" />
        {/* 머리 */}
        <Ellipse cx={side ? 100 : 100} cy="66" rx={side ? 20 : 22} ry="26" fill="none" stroke={STROKE} strokeWidth="1.6" strokeDasharray="5 4" />
        {/* 몸 */}
        <Path d={side ? SIDE : FRONT} fill="none" stroke={STROKE} strokeWidth="1.6" strokeDasharray="5 4" />
      </Svg>
    </View>
  );
}
