import { useMemo, useState, type ReactNode } from 'react';
import type { Dataset } from '../data/types';
import { EPOCH, LBNL, SIDDIK, USGS } from '../content/links';
import { METHODS_SUMMARY } from '../content/text';
import { MONTHS } from '../model/water';
import { COLUMN_ORIGIN, LEVEL_NAME, STEPS, methodsCsv, methodsRows, methodsTotals, sortRows, type MethodsRow, type SortKey } from '../model/methodsTable';
import { fmtNum, mgd, pct } from '../util/format';
import { downloadText } from './Figure';
import { Info } from './Info';
import Claims from './Claims';
import { Limitations, Sources } from './MethodsNotes';

const A = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;
const rate = (v: number) => (v === 0 ? '0' : v < 0.1 ? v.toFixed(3) : v.toFixed(2));
const water = (v: number) => mgd(v * 365e6);

const COLS: { key: SortKey; label: ReactNode; num?: boolean; w: number; cell: (r: MethodsRow, open: (id: string) => void) => ReactNode }[] = [
  { key: 'site', label: 'Site', w: 144, cell: (r, open) => <><button type="button" className="link" onClick={() => open(r.id)}>{r.site}</button>{r.place && <div className="muted">{r.place}</div>}</> },
  { key: 'operator', label: 'Operator', w: 96, cell: r => r.operator },
  { key: 'mw', label: 'IT power, MW', num: true, w: 60, cell: r => fmtNum(r.mw) },
  { key: 'cooling', label: 'Cooling', w: 80, cell: (r, open) => <button type="button" className="link" title={`Open ${r.site} on the map to see the evidence`} onClick={() => open(r.id)}>{r.cooling}</button> },
  { key: 'level', label: 'Evidence level', w: 96, cell: r => <>{r.level}. {LEVEL_NAME[r.level]}</> },
  { key: 'basis', label: 'Basis', w: 74, cell: r => r.basis },
  { key: 'rate', label: 'Water rate, L/kWh', num: true, w: 90, cell: r => <>{rate(r.rate)}<div><A href={r.rateFrom.url}>{r.rateFrom.name}</A></div></> },
  { key: 'directMgd', label: 'Direct (on-site) water, M gal/day', num: true, w: 84, cell: r => <>{water(r.directMgd)}{r.upperBound && r.directMgd > 0 && <div className="muted">upper bound</div>}</> },
  { key: 'watershed', label: 'Watershed', w: 122, cell: r => <span title={`HUC8 ${r.huc8}`}>{r.watershed}</span> },
  { key: 'peakPct', label: 'Peak % of typical flow', num: true, w: 78, cell: r => (r.peakPct == null ? '–' : <>{pct(r.peakPct)}<div className="muted">{MONTHS[r.peakMonth]}</div></>) },
  { key: 'grid', label: 'Grid region', w: 122, cell: r => <span title={`${r.grid} (${r.gridCode})`}>{r.grid.replace(/,? (LLC|Inc\.)$/, '')}</span> },
  { key: 'gridFactor', label: 'Grid factor, L/kWh', num: true, w: 56, cell: r => r.gridFactor.toFixed(2) },
  { key: 'indirectMgd', label: 'Indirect (off-site) water, M gal/day', num: true, w: 84, cell: r => water(r.indirectMgd) },
];

/** Under each column's name: its source, its calculation step (formula in the ⓘ), or a note. */
function Origin({ col }: { col: SortKey }) {
  const o = COLUMN_ORIGIN[col];
  if ('links' in o) return <div className="origin">{o.links.map(l => <div key={l.url}><A href={l.url}>{l.name}</A></div>)}</div>;
  if ('step' in o) return <div className="origin">calculated, <span className="nowrap">step {o.step} <Info about={`step ${o.step}`}><b>Step {o.step}.</b> {STEPS[o.step]}.</Info></span></div>;
  return <div className="origin">{o.note}</div>;
}

export default function Methods({ ds, onOpen }: { ds: Dataset; onOpen: (id: string) => void }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'directMgd', dir: -1 });
  const rows = useMemo(() => methodsRows(ds), [ds]);
  const shown = useMemo(() => sortRows(rows, sort.key, sort.dir), [rows, sort]);
  const t = methodsTotals(rows); const c = ds.constants;
  const n = (f: (p: Dataset['sites'][number]['p']) => boolean) => ds.sites.filter(s => s.p.mw_current > 0 && f(s.p)).length;
  const by = (key: SortKey, num?: boolean) => setSort(s => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: num ? -1 : 1 }));
  return (
    <div className="page methods"><div className="inner">
      <h1>Methods and sources</h1>
      <div className="methods-intro">
        <h2>Summary</h2>
        {METHODS_SUMMARY ? <p>{METHODS_SUMMARY}</p> : <div className="todo">Team methods summary to be written (src/content/text.ts → METHODS_SUMMARY).</div>}
      </div>
      <div className="methods-top">
        <div>
          <h2>The calculation</h2>
          <ol>
            <li><b>Electricity (IT kWh)</b> = <A href={EPOCH}>MW</A> × 1,000 × 8,760 hours × <A href={LBNL}>{c.utilization} utilization</A></li>
            <li><b>Direct (on-site) gallons</b> = kWh × water rate in L/kWh (source in each row) ÷ {c.liters_per_gallon.toFixed(3)} L per gallon</li>
            <li><b>% of typical flow</b> = direct gallons ÷ <A href={USGS}>median monthly flow</A> at the watershed’s outlet</li>
            <li><b>Indirect (off-site) gallons</b> = kWh × <A href={LBNL}>{c.pue} PUE</A> × <A href={SIDDIK}>grid factor</A> ÷ {c.liters_per_gallon.toFixed(3)}</li>
          </ol>
        </div>
        <div>
          <h2>Evidence levels</h2>
          <ul>
            <li><b>1. Verified, reported</b> ({n(p => p.verified_kind === 'reported')}): the operator’s reported water for the same buildings</li>
            <li><b>1. Verified, stated</b> ({n(p => p.verified_kind === 'statement')}): a direct statement or projection for that site, quoted in its panel</li>
            <li><b>2. Operator’s rate</b> ({n(p => p.evidence_tier === 2)}): our estimate, with a rate from the operator’s own reports</li>
            <li><b>3. Published rate</b> ({n(p => p.evidence_tier === 3)}): our estimate, with a published rate for this kind of cooling</li>
          </ul>
        </div>
      </div>
      <div className="row methods-bar">
        <span className="small muted grow">The {rows.length} operating sites on the map, at today’s power. Click a column to sort, or a site to open it on the map. Limitations and sources are below the table.</span>
        <button type="button" className="small" onClick={() => downloadText('data_center_water_methods.csv', methodsCsv(shown))}>Download CSV</button>
      </div>
      <div className="methods-scroll" tabIndex={0} role="region" aria-label="Calculation for each site">
        <table className="data methods-table">
          <colgroup>{COLS.map(x => <col key={x.key} style={{ width: x.w }} />)}</colgroup>
          <thead><tr>{COLS.map(x => <th key={x.key} className={x.num ? 'num' : ''} aria-sort={sort.key === x.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
            <button type="button" onClick={() => by(x.key, x.num)}>{x.label}<span aria-hidden="true">{sort.key === x.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</span></button><Origin col={x.key} /></th>)}</tr></thead>
          <tbody>{shown.map(r => <tr key={r.id}>{COLS.map(x => (x.key === 'site' ? <th key={x.key} scope="row">{x.cell(r, onOpen)}</th> : <td key={x.key} className={x.num ? 'num' : ''}>{x.cell(r, onOpen)}</td>))}</tr>)}</tbody>
          <tfoot><tr>{COLS.map(x => { const v = x.key === 'site' ? `Total, ${rows.length} sites` : x.key === 'mw' ? fmtNum(t.mw) : x.key === 'directMgd' ? water(t.directMgd) : x.key === 'indirectMgd' ? water(t.indirectMgd) : '';
            return x.key === 'site' ? <th key={x.key} scope="row">{v}</th> : <td key={x.key} className={x.num ? 'num' : ''}>{v}</td>; })}</tr></tfoot>
        </table>
      </div>
      <p className="small muted">At level 1 the water comes first: it is the operator’s own figure, and the rate is worked back from it using the power running at the time. So multiplying a level 1 row across at today’s power can give a different number.</p>
      <Claims />
      <Limitations ds={ds} />
      <Sources />
    </div></div>
  );
}
