import React from 'react';
import { View } from 'react-native';
import Svg, {
  Circle,
  G,
  Line,
  Path,
  Rect,
  Text as SvgText,
  Defs,
  LinearGradient,
  Stop,
} from 'react-native-svg';
import { compactNumber } from '@/lib/format';
import { useFormatPrefs } from '@/state/prefs';
import { useTheme } from '@/theme/useTheme';
import { T } from './primitives';

const W = 340;
const niceMax = (m: number) => {
  if (m <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(m));
  const n = m / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
};

export function BarChart({
  labels,
  series,
  height = 180,
  highlight,
}: {
  labels: string[];
  series: { name: string; color: string; values: number[] }[];
  height?: number;
  highlight?: number;
}) {
  const { c } = useTheme();
  const f = useFormatPrefs();
  const max = niceMax(Math.max(...series.flatMap((s) => s.values), 1));
  const pl = 34,
    pb = 20,
    ph = height - pb - 8,
    n = labels.length,
    gw = (W - pl) / Math.max(n, 1),
    bw = Math.min(16, (gw - 6) / series.length);
  return (
    <View
      accessible
      accessibilityLabel={`Bar chart. ${series.map((s) => `${s.name} total ${Math.round(s.values.reduce((a, b) => a + b, 0))}`).join(', ')}`}
    >
      <Svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`}>
        {[0, 0.5, 1].map((t) => (
          <G key={t}>
            <Line
              x1={pl}
              x2={W}
              y1={8 + ph * (1 - t)}
              y2={8 + ph * (1 - t)}
              stroke={c.border}
              strokeWidth={1}
            />
            <SvgText x={pl - 4} y={12 + ph * (1 - t)} fontSize={9} fill={c.textMuted} textAnchor="end">
              {compactNumber(max * t, f.lakhCrore)}
            </SvgText>
          </G>
        ))}
        {labels.map((l, i) => (
          <G key={l + i}>
            {series.map((s, k) => {
              const v = s.values[i] ?? 0,
                h = (v / max) * ph,
                x = pl + i * gw + (gw - bw * series.length) / 2 + k * bw;
              return (
                <Rect
                  key={k}
                  x={x}
                  y={8 + ph - h}
                  width={bw - 1}
                  height={Math.max(0, h)}
                  rx={3}
                  fill={s.color}
                  opacity={highlight === undefined || highlight === i ? 1 : 0.45}
                />
              );
            })}
            {i % Math.ceil(n / 12) === 0 ? (
              <SvgText
                x={pl + i * gw + gw / 2}
                y={height - 4}
                fontSize={9}
                fill={c.textMuted}
                textAnchor="middle"
              >
                {l}
              </SvgText>
            ) : null}
          </G>
        ))}
      </Svg>
    </View>
  );
}

export function AreaChart({
  values,
  labels,
  color,
  height = 150,
  zeroLine,
}: {
  values: number[];
  labels?: string[];
  color: string;
  height?: number;
  zeroLine?: boolean;
}) {
  const { c } = useTheme();
  const f = useFormatPrefs();
  if (values.length < 2) return <View style={{ height }} />;
  const min = Math.min(...values, zeroLine ? 0 : Infinity),
    max = Math.max(...values, zeroLine ? 0 : -Infinity),
    span = max - min || 1;
  const pl = 34,
    pb = labels ? 20 : 6,
    ph = height - pb - 10,
    step = (W - pl - 4) / (values.length - 1);
  const pts = values.map((v, i) => [pl + i * step, 6 + ph * (1 - (v - min) / span)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${pts[pts.length - 1]![0]},${6 + ph} L${pts[0]![0]},${6 + ph} Z`;
  const zeroY = 6 + ph * (1 - (0 - min) / span);
  const every = Math.ceil(values.length / 6);
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`} accessibilityLabel="Trend chart">
      <Defs>
        <LinearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.35} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {[max, (max + min) / 2, min].map((v, i) => (
        <G key={i}>
          <Line x1={pl} x2={W} y1={6 + (ph * i) / 2} y2={6 + (ph * i) / 2} stroke={c.border} />
          <SvgText x={pl - 4} y={10 + (ph * i) / 2} fontSize={9} fill={c.textMuted} textAnchor="end">
            {compactNumber(v, f.lakhCrore)}
          </SvgText>
        </G>
      ))}
      {zeroLine && min < 0 ? (
        <Line x1={pl} x2={W} y1={zeroY} y2={zeroY} stroke={c.expense} strokeDasharray="4 4" />
      ) : null}
      <Path d={area} fill="url(#g)" />
      <Path d={line} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
      <Circle cx={pts[pts.length - 1]![0]} cy={pts[pts.length - 1]![1]} r={4} fill={color} />
      {labels
        ? labels.map((l, i) =>
            i % every === 0 ? (
              <SvgText
                key={i}
                x={pl + i * step}
                y={height - 4}
                fontSize={9}
                fill={c.textMuted}
                textAnchor="middle"
              >
                {l}
              </SvgText>
            ) : null,
          )
        : null}
    </Svg>
  );
}

export function Sparkline({
  values,
  color,
  width = 120,
  height = 36,
}: {
  values: number[];
  color: string;
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values),
    span = Math.max(...values) - min || 1,
    step = width / (values.length - 1);
  const d = values
    .map(
      (v, i) =>
        `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${(height - 3 - ((v - min) / span) * (height - 6)).toFixed(1)}`,
    )
    .join(' ');
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

export function Donut({
  slices,
  size = 170,
  center,
}: {
  slices: { label: string; value: number; color: string }[];
  size?: number;
  center?: React.ReactNode;
}) {
  const { c } = useTheme();
  const total = slices.reduce((s, x) => s + x.value, 0);
  const r = size / 2 - 14,
    cx = size / 2,
    circ = 2 * Math.PI * r;
  let acc = 0;
  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible
      accessibilityLabel={`Donut chart of ${slices.length} slices`}
    >
      <Svg width={size} height={size}>
        <Circle cx={cx} cy={cx} r={r} stroke={c.surfaceAlt} strokeWidth={18} fill="none" />
        {total > 0
          ? slices.map((s, i) => {
              const len = (s.value / total) * circ,
                off = -acc;
              acc += len;
              return (
                <Circle
                  key={i}
                  cx={cx}
                  cy={cx}
                  r={r}
                  stroke={s.color}
                  strokeWidth={18}
                  fill="none"
                  strokeDasharray={`${Math.max(0, len - 2)} ${circ}`}
                  strokeDashoffset={off}
                  rotation={-90}
                  origin={`${cx},${cx}`}
                />
              );
            })
          : null}
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>{center}</View>
    </View>
  );
}

export function Ring({
  progress,
  size = 120,
  color,
  children,
}: {
  progress: number;
  size?: number;
  color: string;
  children?: React.ReactNode;
}) {
  const { c } = useTheme();
  const r = size / 2 - 9,
    circ = 2 * Math.PI * r,
    p = Math.max(0, Math.min(1, progress));
  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessible
      accessibilityLabel={`${Math.round(p * 100)} percent`}
    >
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.surfaceAlt} strokeWidth={10} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={10}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circ * p} ${circ}`}
          rotation={-90}
          origin={`${size / 2},${size / 2}`}
        />
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>{children}</View>
    </View>
  );
}

/** Calendar heatmap of daily spend for a single month. */
export function Heatmap({ ym, totals, color }: { ym: string; totals: Map<string, number>; color: string }) {
  const { c } = useTheme();
  const y = Number(ym.slice(0, 4)),
    m = Number(ym.slice(5, 7));
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(),
    days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const max = Math.max(1, ...[...totals.values()]);
  const cells: (number | null)[] = [
    ...Array(first).fill(null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  while (cells.length % 7) cells.push(null);
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row' }}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <T v="caption" muted>
              {d}
            </T>
          </View>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, w) => (
        <View key={w} style={{ flexDirection: 'row', gap: 4 }}>
          {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
            const v = d ? (totals.get(`${ym}-${String(d).padStart(2, '0')}`) ?? 0) : 0;
            return (
              <View
                key={i}
                style={{
                  flex: 1,
                  aspectRatio: 1,
                  borderRadius: 6,
                  backgroundColor: d ? (v ? color : c.surfaceAlt) : 'transparent',
                  opacity: d && v ? 0.25 + 0.75 * (v / max) : 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {d ? (
                  <T v="caption" color={v / max > 0.6 ? '#FFFFFF' : c.textMuted}>
                    {d}
                  </T>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/**
 * Two lines on one chart for the cash forecast: "expected" (solid) and "cautious" (dashed), a line for the balance you want to
 * keep, and a marker on the first day the cautious line goes under it.
 */
export function ForecastChart({
  labels,
  expected,
  cautious,
  buffer,
  warnIndex,
  height = 190,
}: {
  labels: string[];
  expected: number[];
  cautious: number[];
  buffer: number;
  warnIndex: number | null;
  height?: number;
}) {
  const { c } = useTheme();
  const f = useFormatPrefs();
  const n = expected.length;
  if (n < 2) return <View style={{ height }} />;
  const all = [...expected, ...cautious, 0, buffer];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const pl = 40;
  const pb = 20;
  const ph = height - pb - 10;
  const step = (W - pl - 6) / (n - 1);
  const y = (v: number) => 6 + ph * (1 - (v - min) / span);
  const path = (vals: number[]) =>
    vals.map((v, i) => `${i ? 'L' : 'M'}${(pl + i * step).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const ticks = [min, (min + max) / 2, max];
  const every = Math.ceil(n / 5);
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`} accessibilityLabel="Cash forecast chart">
      {ticks.map((t, i) => (
        <G key={i}>
          <Line x1={pl} x2={W - 6} y1={y(t)} y2={y(t)} stroke={c.border} strokeWidth={1} />
          <SvgText x={pl - 4} y={y(t) + 3} fontSize={9} fill={c.textMuted} textAnchor="end">
            {compactNumber(t, f.lakhCrore)}
          </SvgText>
        </G>
      ))}
      <Line x1={pl} x2={W - 6} y1={y(0)} y2={y(0)} stroke={c.expense} strokeWidth={1} opacity={0.5} />
      {buffer > 0 ? (
        <Line
          x1={pl}
          x2={W - 6}
          y1={y(buffer)}
          y2={y(buffer)}
          stroke={c.warn}
          strokeWidth={1}
          strokeDasharray="4 3"
        />
      ) : null}
      <Path d={path(cautious)} fill="none" stroke={c.warn} strokeWidth={2} strokeDasharray="5 4" />
      <Path d={path(expected)} fill="none" stroke={c.primary} strokeWidth={2.5} />
      {warnIndex !== null ? (
        <Circle cx={pl + warnIndex * step} cy={y(cautious[warnIndex]!)} r={5} fill={c.expense} />
      ) : null}
      {labels.map((l, i) =>
        i % every === 0 ? (
          <SvgText
            key={i}
            x={pl + i * step}
            y={height - 4}
            fontSize={9}
            fill={c.textMuted}
            textAnchor="middle"
          >
            {l}
          </SvgText>
        ) : null,
      )}
    </Svg>
  );
}
