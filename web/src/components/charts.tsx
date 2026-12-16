import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Monthly } from '../data/types';
import { MONTHS } from '../model/water';
import { pct as fpct, sui as fsui } from '../util/format';

const tick = { fontSize: 12, fill: '#666666' };
const axis = { stroke: '#c2c2c2' };
const grid = { stroke: '#e7e7e7', strokeDasharray: undefined as string | undefined };
const C1 = '#257de0', GRAY = '#9c9c9c';

/** J F M … so twelve labels fit the side panel; the tooltip gives the full month. */
const initial = (m: string) => m[0];
/** Axis percentages keep two significant digits, so ticks stay distinct at sites with tiny shares. */
const axisPct = (v: number) => `${+v.toPrecision(2)}%`;

/** Small hover box: the month, then its value. The heading above the chart already says what is measured. */
const Tip = ({ title, rows }: { title: string; rows: [string, string][] }) => (
  <div className="chart-tip"><b>{title}</b>{rows.map(([k, v]) => <div key={k}>{k}{k && ' '}<b>{v}</b></div>)}</div>
);

/** Share of typical monthly flow, one series, current month emphasised. */
export function ShareBars({ pct, month, height = 150 }: { pct: Monthly; month: number; height?: number }) {
  const data = MONTHS.map((m, i) => ({ m, v: pct[i] ?? 0 }));
  const yWidth = 20 + 7 * Math.max(...[0.5, 1].map(f => axisPct(f * Math.max(...data.map(d => d.v))).length)); // fits its longest label, so the bars start near the panel's edge
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} {...grid} />
        <XAxis dataKey="m" tick={tick} axisLine={axis} tickLine={false} interval={0} tickFormatter={initial} height={18} />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={yWidth} tickCount={3} interval={0} tickFormatter={axisPct} />
        <Tooltip cursor={{ fill: 'rgba(0, 0, 0, 0.06)' }} content={({ payload }) => (payload?.length ? <Tip title={payload[0].payload.m} rows={[['', fpct(payload[0].payload.v)]]} /> : null)} />
        <Bar dataKey="v" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
          {data.map((_, i) => <Cell key={i} fill={i === month ? '#0e3d7e' : C1} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Stress index before and after adding the site: two series, legend present. */
export function SuiLines({ before, after, month, height = 150 }: { before: Monthly; after: Monthly; month: number; height?: number }) {
  const data = MONTHS.map((m, i) => ({ m, before: before[i], after: after[i] }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} {...grid} />
        <XAxis dataKey="m" tick={tick} axisLine={axis} tickLine={false} interval={0} tickFormatter={initial} />
        <YAxis domain={[0, 1]} ticks={[0, 0.5, 1]} tick={tick} axisLine={false} tickLine={false} width={30} />
        <Tooltip content={({ payload }) => (payload?.length ? <Tip title={payload[0].payload.m} rows={[['Typical', fsui(payload[0].payload.before)], ['With this site', fsui(payload[0].payload.after)]]} /> : null)} />
        <Legend verticalAlign="top" height={20} iconType="plainline" wrapperStyle={{ fontSize: 12 }} formatter={v => <span style={{ color: '#191919' }}>{v === 'before' ? 'Typical stress' : 'With this site’s direct water'}</span>} />
        <ReferenceLine x={MONTHS[month]} stroke="#c2c2c2" />
        <Line type="monotone" dataKey="before" stroke={GRAY} strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line type="monotone" dataKey="after" stroke={C1} strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
