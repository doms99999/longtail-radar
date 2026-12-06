import React, {useMemo} from 'react';
import {View} from 'react-native';
import Svg, {Polyline} from 'react-native-svg';

interface Props {
  data: number[];
  width?: number;
  height?: number;
  positive: boolean;
}

/** Tiny 7d sparkline rendered from CoinGecko sparkline_in_7d data. */
export default function Sparkline({
  data,
  width = 72,
  height = 28,
  positive,
}: Props) {
  const points = useMemo(() => {
    if (data.length < 2) {
      return '';
    }
    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    return data
      .map((v, i) => {
        const x = (i / (data.length - 1)) * width;
        const y = height - ((v - min) / range) * (height - 2) - 1;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [data, width, height]);

  if (!points) {
    return <View style={{width, height}} />;
  }
  return (
    <Svg width={width} height={height}>
      <Polyline
        points={points}
        fill="none"
        stroke={positive ? '#16c784' : '#ea3943'}
        strokeWidth={1.5}
      />
    </Svg>
  );
}
