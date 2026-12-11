import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LineChart } from 'react-native-gifted-charts';

import { colors } from '../constants/theme';
import { formatMonthDay } from '../lib/date';

// 인바디 변화 그래프 (25일차): 측정한 날만 점, 점끼리 선으로 잇는다. 판정 없이 숫자만.
// points: [{ date, value }] (날짜 오래된 순, 값이 있는 날만)

const Y_LABEL_WIDTH = 40;
const SIDE_SPACING = 14;
const MAX_SECTIONS = 4;
const X_LABEL_COUNT = 4;
const LABEL_WIDTH = 44;

function computeAxis(values) {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const pad = Math.max(0.5, (hi - lo) * 0.15);
  lo -= pad;
  hi += pad;
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100].find((s) => Math.ceil(hi / s) - Math.floor(lo / s) <= MAX_SECTIONS) ?? 200;
  const bottom = Math.max(0, Math.floor(lo / step) * step);
  const sections = Math.max(1, Math.ceil((hi - bottom) / step));
  return { bottom, step, sections };
}

export default function InbodyChart({ points }) {
  const [width, setWidth] = useState(0);
  if (points.length < 2) {
    return <Text style={styles.empty}>두 번 이상 기록하면 변화 그래프가 보여요.</Text>;
  }
  const axis = computeAxis(points.map((p) => p.value));
  const plotWidth = Math.max(0, width - Y_LABEL_WIDTH - 8);
  const spacing = (plotWidth - SIDE_SPACING * 2) / (points.length - 1);
  const labelEvery = Math.max(1, Math.ceil(points.length / X_LABEL_COUNT));
  const labelShift = spacing / 2 - LABEL_WIDTH / 2;
  const data = points.map((p, i) => {
    const item = { value: p.value };
    const last = i === points.length - 1;
    const tooClose = !last && points.length - 1 - i < labelEvery / 2;
    if ((i % labelEvery === 0 && !tooClose) || last) {
      const text = formatMonthDay(p.date);
      item.labelComponent = () => (
        <Text style={[styles.axisText, styles.xLabel, { marginLeft: labelShift }]} numberOfLines={1}>
          {text}
        </Text>
      );
    }
    return item;
  });

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <LineChart
          data={data}
          width={plotWidth}
          height={180}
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
          color={colors.primary}
          thickness={2.5}
          dataPointsColor={colors.primary}
          dataPointsRadius={4}
          yAxisLabelWidth={Y_LABEL_WIDTH}
          yAxisTextStyle={styles.axisText}
          yAxisColor={colors.border}
          xAxisColor={colors.border}
          rulesColor="#ECECEC"
        />
      ) : (
        <View style={{ height: 210 }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { paddingVertical: 28, textAlign: 'center', fontSize: 15, color: colors.subText },
  axisText: { fontSize: 11, color: colors.subText },
  xLabel: { width: LABEL_WIDTH, textAlign: 'center' },
});
