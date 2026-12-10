import React, {useMemo, useState} from 'react';
import {LayoutChangeEvent, StyleSheet, View} from 'react-native';
import Svg, {Line, Path, Text as SvgText} from 'react-native-svg';
import {PricePoint} from '../types';
import {formatUsd} from '../utils/format';

interface Props {
  data: PricePoint[];
  height?: number;
}

/** Full price-history line chart (CoinGecko /coins/{id}/market_chart). */
export default function PriceChart({data, height = 180}: Props) {
  const [width, setWidth] = useState(0);

  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
  };

  const model = useMemo(() => {
    if (data.length < 2 || width === 0) {
      return null;
    }
    const prices = data.map(d => d.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const range = max - min || 1;
    const stepX = width / (data.length - 1);
    const path = data
      .map((d, i) => {
        const x = i * stepX;
        const y = height - ((d.price - min) / range) * (height - 24) - 8;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const rising = prices[prices.length - 1] >= prices[0];
    return {path, min, max, rising};
  }, [data, width, height]);

  return (
    <View style={styles.container} onLayout={onLayout}>
      {model && (
        <Svg width={width} height={height}>
          <Line
            x1={0}
            y1={height - 8}
            x2={width}
            y2={height - 8}
            stroke="#1e2836"
            strokeWidth={1}
          />
          <Path
            d={model.path}
            fill="none"
            stroke={model.rising ? '#16c784' : '#ea3943'}
            strokeWidth={2}
          />
          <SvgText x={4} y={14} fill="#8a8f98" fontSize={10}>
            {`High ${formatUsd(model.max)}`}
          </SvgText>
          <SvgText x={4} y={height - 12} fill="#8a8f98" fontSize={10}>
            {`Low ${formatUsd(model.min)}`}
          </SvgText>
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
});
