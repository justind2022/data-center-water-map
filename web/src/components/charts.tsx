import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ReferenceLine, LabelList } from 'recharts';
import type { Monthly } from '../data/types';
import { MONTHS } from '../model/water';
import { pct as fpct, sui as fsui, fmtNum } from '../util/format';
import { LABEL_COLOR } from '../model/colors';

const tick = { fontSize: 12, fill: '#666666' };
const axis = { stroke: '#c2c2c2' };
const grid = { stroke: '#e7e7e7', strokeDasharray: undefined as string | undefined };
export const C1 = '#257de0', C2 = '#f47230', C3 = '#00b894', GRAY = '#9c9c9c', DARK = '#191919';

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

/** Relative monthly water-use shape (seasonal model), one series. */
export function ShapeBars({ shape, height = 110 }: { shape: number[]; height?: number }) {
  const mean = shape.reduce((a, b) => a + b, 0) / 12;
  const data = MONTHS.map((m, i) => ({ m, v: shape[i] / mean }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} {...grid} />
        <XAxis dataKey="m" tick={tick} axisLine={axis} tickLine={false} interval={0} />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={34} tickFormatter={v => `${Number(v).toFixed(1)}x`} />
        <Tooltip formatter={(v) => [`${Number(v).toFixed(2)}x annual average rate`, 'relative water use']} />
        <ReferenceLine y={1} stroke="#c2c2c2" />
        <Bar dataKey="v" fill={C2} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export interface ScenarioRow { name: string; current: number; planned: number | null }
export function ScenarioBars({ rows, height = 260, mwCurrent, mwPlanned }: { rows: ScenarioRow[]; height?: number; mwCurrent: number; mwPlanned: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 60, left: 10, bottom: 4 }} barCategoryGap={8} barGap={2}>
        <CartesianGrid horizontal={false} {...grid} />
        <XAxis type="number" tick={tick} axisLine={axis} tickLine={false} tickFormatter={v => fmtNum(v)} />
        <YAxis type="category" dataKey="name" tick={{ ...tick, fill: '#191919' }} axisLine={false} tickLine={false} width={230} />
        <Tooltip formatter={(v, n) => [`${fmtNum(Number(v), 1)} Mgal/day`, n === 'current' ? 'Current power (Dec 2026)' : 'Planned power (announced)']} />
        <Legend verticalAlign="top" height={22} wrapperStyle={{ fontSize: 12 }} formatter={v => (v === 'current' ? `Current power, ${fmtNum(mwCurrent)} MW` : `Planned power (announced), ${fmtNum(mwPlanned)} MW`)} />
        <Bar dataKey="current" fill={C1} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}><LabelList dataKey="current" position="right" formatter={(v: unknown) => fmtNum(Number(v), 1)} style={{ fontSize: 12, fill: '#191919' }} /></Bar>
        <Bar dataKey="planned" fill={C2} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}><LabelList dataKey="planned" position="right" formatter={(v: unknown) => (v == null ? '' : fmtNum(Number(v), 1))} style={{ fontSize: 12, fill: '#191919' }} /></Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export interface ScatterPt { id: string; name: string; mw: number; peakPct: number; peakMonth: number; label: string; verified: boolean }
export function PeakScatter({ pts, height = 360, labelIds }: { pts: ScatterPt[]; height?: number; labelIds?: Set<string> }) {
  const groups = ['Evaporative', 'Dry', 'Hybrid'] as const;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ScatterChart margin={{ top: 10, right: 20, left: 10, bottom: 24 }}>
        <CartesianGrid {...grid} />
        <XAxis type="number" dataKey="mw" scale="log" domain={[10, 2000]} ticks={[10, 30, 100, 300, 1000]} tick={tick} axisLine={axis} tickLine={false} tickFormatter={v => fmtNum(v)} label={{ value: 'IT power (MW, log scale)', position: 'insideBottom', offset: -12, fontSize: 12, fill: '#666' }} />
        <YAxis type="number" dataKey="peakPct" scale="log" domain={[0.0003, 5]} ticks={[0.001, 0.01, 0.1, 1]} tick={tick} axisLine={false} tickLine={false} width={52} tickFormatter={v => fpct(v)} label={{ value: 'Peak-month direct water use, % of typical flow', angle: -90, position: 'insideLeft', offset: 2, fontSize: 12, fill: '#666' }} />
        <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ payload }) => { const d = payload?.[0]?.payload as ScatterPt | undefined; return d ? <div className="card small"><b>{d.name}</b><br />{fmtNum(d.mw)} MW · {d.label}{d.verified ? ' · verified' : ''}<br />Peak {fpct(d.peakPct)} in {MONTHS[d.peakMonth]}</div> : null; }} />
        <Legend verticalAlign="top" height={22} wrapperStyle={{ fontSize: 12 }} />
        {groups.map(g => (
          <Scatter key={g} name={g} data={pts.filter(p => p.label === g)} fill={LABEL_COLOR[g]} isAnimationActive={false}
            shape={(props: unknown) => { const { cx, cy, payload } = props as { cx: number; cy: number; payload: ScatterPt }; return <g><circle cx={cx} cy={cy} r={6} fill={LABEL_COLOR[g]} stroke={payload.verified ? DARK : '#fff'} strokeWidth={2} />{labelIds?.has(payload.id) && <text x={cx + 9} y={cy + 4} fontSize={11} fill={DARK}>{payload.name}</text>}</g>; }} />
        ))}
      </ScatterChart>
    </ResponsiveContainer>
  );
}

export function MonthHist({ counts, height = 200 }: { counts: number[]; height?: number }) {
  const data = MONTHS.map((m, i) => ({ m, v: counts[i] }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} {...grid} />
        <XAxis dataKey="m" tick={tick} axisLine={axis} tickLine={false} interval={0} />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={30} allowDecimals={false} />
        <Tooltip formatter={(v) => [`${v} sites`, 'lowest typical flow']} />
        <Bar dataKey="v" fill={C1} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}><LabelList dataKey="v" position="top" style={{ fontSize: 12, fill: '#191919' }} formatter={(v: unknown) => (Number(v) > 0 ? String(v) : '')} /></Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export interface BuildRow { year: number; evidenced: number; dry: number; evap: number; indirect: number; mw: number }
export function BuildoutLines({ rows, keys, height = 260 }: { rows: BuildRow[]; keys: { k: keyof BuildRow; name: string; color: string }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={rows} margin={{ top: 10, right: 70, left: 0, bottom: 4 }}>
        <CartesianGrid vertical={false} {...grid} />
        <XAxis dataKey="year" tick={tick} axisLine={axis} tickLine={false} />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={48} tickFormatter={v => fmtNum(v)} />
        <Tooltip formatter={(v, n) => [`${fmtNum(Number(v), 1)} Mgal/day`, keys.find(k => k.k === n)?.name ?? String(n)]} />
        <Legend verticalAlign="top" height={22} wrapperStyle={{ fontSize: 12 }} formatter={v => keys.find(k => k.k === v)?.name ?? v} />
        {keys.map(k => (
          <Line key={k.k} type="monotone" dataKey={k.k} stroke={k.color} strokeWidth={2} dot={{ r: 3, strokeWidth: 2, stroke: '#fff', fill: k.color }} isAnimationActive={false}>
            <LabelList dataKey={k.k} content={({ x, y, value, index }) => (index === rows.length - 1 ? <text x={Number(x) + 8} y={Number(y) + 4} fontSize={11} fill="#191919">{fmtNum(Number(value))}</text> : null)} />
          </Line>
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function PairedBars({ rows, aName, bName, height = 280 }: { rows: { name: string; a: number; b: number }[]; aName: string; bName: string; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 50, left: 10, bottom: 4 }} barCategoryGap={6} barGap={2}>
        <CartesianGrid horizontal={false} {...grid} />
        <XAxis type="number" tick={tick} axisLine={axis} tickLine={false} tickFormatter={v => fpct(v)} />
        <YAxis type="category" dataKey="name" tick={{ ...tick, fill: '#191919' }} axisLine={false} tickLine={false} width={190} interval={0} />
        <Tooltip formatter={(v, n) => [fpct(Number(v)), n === 'a' ? aName : bName]} />
        <Legend verticalAlign="top" height={22} wrapperStyle={{ fontSize: 12 }} formatter={v => (v === 'a' ? aName : bName)} />
        <Bar dataKey="a" fill={GRAY} radius={[0, 4, 4, 0]} maxBarSize={12} isAnimationActive={false} />
        <Bar dataKey="b" fill={C1} radius={[0, 4, 4, 0]} maxBarSize={12} isAnimationActive={false}><LabelList dataKey="b" position="right" formatter={(v: unknown) => fpct(Number(v))} style={{ fontSize: 12, fill: '#191919' }} /></Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Tall segmented bar: one whole split in two parts. */
export function Segmented({ parts, legend }: { parts: { name: string; share: number; color: string }[]; legend: boolean }) {
  return (
    <div>
      <div style={{ display: 'flex', height: 28, gap: 2, borderRadius: 4, overflow: 'hidden' }}>
        {parts.map(p => (
          <div key={p.name} style={{ flex: p.share, background: p.color, color: '#fff', fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', paddingLeft: 8, borderRadius: 4, minWidth: 0 }} title={`${p.name}: ${(100 * p.share).toFixed(0)}%`}>
            {p.share > 0.12 ? `${(100 * p.share).toFixed(0)}%` : ''}
          </div>
        ))}
      </div>
      {legend && <div className="row small muted" style={{ marginTop: 4 }}>{parts.map(p => <span key={p.name}><span className="swatch square" style={{ background: p.color }} />{p.name}</span>)}</div>}
    </div>
  );
}
