import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';

import { colors } from '../constants/theme';
import { formatMonthDay } from '../lib/date';

// 체중 그래프: 날마다 체중은 점, 7일 이동평균은 선.
// points: [{ date, weight, average }] (체중을 적은 날만, 날짜 오래된 순)
// 체중을 안 적은 날은 points에 없으므로 자연스럽게 건너뛰고 선은 이어진다.

const Y_LABEL_WIDTH = 40;
const SIDE_SPACING = 12;
const MAX_SECTIONS = 4;
const X_LABEL_COUNT = 4;
const LABEL_WIDTH = 44;
const DOT_COLOR = '#B8BEC7'; // 연한 회색 (선보다 연하게, 33일차)

// 세로축 범위 정하기: 체중이 70kg 근처라도 그래프가 0부터 시작하지 않게
function computeAxis(values) {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const pad = Math.max(0.5, (hi - lo) * 0.1);
  lo -= pad;
  hi += pad;
  const step =
    [0.5, 1, 2, 5, 10].find((s) => Math.ceil(hi / s) - Math.floor(lo / s) <= MAX_SECTIONS) ?? 20;
  const bottom = Math.floor(lo / step) * step;
  const sections = Math.max(1, Math.ceil((hi - bottom) / step));
  return { bottom, step, sections };
}

export default function WeightChart({ points }) {
  const [width, setWidth] = useState(0);

  if (points.length === 0) {
    return <Text style={styles.empty}>이 기간에 적은 체중이 없어요.</Text>;
  }

  const axis = computeAxis(points.flatMap((p) => [p.weight, p.average]));

  // 가로 폭에 점이 모두 들어가게 간격 계산 (옆으로 스크롤 없음)
  const plotWidth = Math.max(0, width - Y_LABEL_WIDTH - 8);
  const spacing =
    points.length > 1 ? (plotWidth - SIDE_SPACING * 2) / (points.length - 1) : plotWidth / 2;

  // 아래 날짜 글자는 몇 개만 (겹치지 않게)
  const labelEvery = Math.max(1, Math.ceil(points.length / X_LABEL_COUNT));
  const showLabel = (i) => i % labelEvery === 0 || i === points.length - 1;
  // 마지막 글자와 바로 앞 글자가 너무 붙으면 앞 글자를 숨긴다
  const tooClose = (i) =>
    i !== points.length - 1 && i % labelEvery === 0 && points.length - 1 - i < labelEvery / 2;

  // 그래프 도구는 날짜 글자 칸을 점 간격만큼만 줘서 촘촘하면 글자가 잘린다.
  // → 넉넉한 칸(LABEL_WIDTH)을 점 바로 아래 가운데에 직접 놓는다.
  const labelShift = spacing / 2 - LABEL_WIDTH / 2;
  const dots = points.map((p, i) => {
    const item = { value: p.weight };
    if (showLabel(i) && !tooClose(i)) {
      const text = formatMonthDay(p.date);
      item.labelComponent = () => (
        <Text style={[styles.axisText, styles.xLabel, { marginLeft: labelShift }]} numberOfLines={1}>
          {text}
        </Text>
      );
    }
    return item;
  });
  const line = points.map((p) => ({ value: p.average }));

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <LineChart
          data={dots}
          data2={line}
          width={plotWidth}
          height={200}
          yAxisOffset={axis.bottom}
          stepValue={axis.step}
          noOfSections={axis.sections}
          maxValue={axis.step * axis.sections}
          showFractionalValues={axis.step < 1}
          roundToDigits={axis.step < 1 ? 1 : 0}
          spacing={spacing}
          initialSpacing={SIDE_SPACING}
          endSpacing={SIDE_SPACING}
          disableScroll
          // 1번(점): 선은 안 보이게, 점만
          color1="transparent"
          thickness1={0}
          dataPointsColor1={DOT_COLOR}
          dataPointsRadius1={points.length > 60 ? 2 : 3.5}
          // 2번(7일 평균): 선만, 점은 숨김
          color2={colors.primary}
          thickness2={2.5}
          hideDataPoints2
          yAxisLabelWidth={Y_LABEL_WIDTH}
          yAxisTextStyle={styles.axisText}
          yAxisColor={colors.border}
          xAxisColor={colors.border}
          rulesColor="#ECECEC"
        />
      ) : (
        <View style={{ height: 230 }} />
      )}

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={styles.legendDot} />
          <Text style={styles.legendText}>매일 체중</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={styles.legendLine} />
          <Text style={styles.legendText}>7일 이동평균</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { paddingVertical: 40, textAlign: 'center', fontSize: 16, color: colors.subText },
  axisText: { fontSize: 11, color: colors.subText },
  xLabel: { width: LABEL_WIDTH, textAlign: 'center' },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: DOT_COLOR },
  legendLine: { width: 18, height: 3, borderRadius: 2, backgroundColor: colors.primary },
  legendText: { fontSize: 13, color: colors.subText },
});
