import { useContext, useMemo, useState, type ReactNode } from 'react';
import { MONTHS } from '../model/water';
import { HL } from '../content/highlights';
import { COLUMN_ORIGIN, LEVEL_LABEL, STEPS, methodsCsv, methodsTotals, sortRows, type MethodsRow, type SortKey } from '../model/methodsTable';
import { SOURCE_BY_ID, SOURCE_BY_URL, filterSites, type Show } from '../model/methodsFilter';
import { CLEAR_SITES, CLEAR_SOURCES } from '../state/methods';
import { fmtNum, mgd, pct } from '../util/format';
import { downloadText } from './Figure';
import { Info } from './Info';
import { Chip, Cite, FilterBar, Go, PageContext, Pinned } from './methodsPage';

/** A source by its link: the name goes to its entry in Sources, the arrow to the source itself. */
const By = ({ url, children }: { url: string; children: ReactNode }) => <Cite id={SOURCE_BY_URL.get(url)!.id} url={url}>{children}</Cite>;
const rate = (v: number) => (v === 0 ? '0' : v < 0.1 ? v.toFixed(3) : v.toFixed(2));
const water = (v: number) => mgd(v * 365e6);

type OnShow = (t: Show) => void;
const COLS: { key: SortKey; label: ReactNode; num?: boolean; w: number; cell: (r: MethodsRow, show: OnShow) => ReactNode }[] = [
  { key: 'site', label: 'Site', w: 140, cell: (r, show) => <><button type="button" className="link" title={`Show ${r.site} on the map`} onClick={() => show({ target: HL.siteHead, site: r.id })}>{r.site}</button>{r.place && <div className="muted">{r.place}</div>}
    <div className="row-links"><Go to={{ ...CLEAR_SOURCES, rSite: r.id, hash: 'sources' }}>Sources</Go></div></> },
  { key: 'operator', label: 'Operator', w: 94, cell: r => r.operator },
  { key: 'mw', label: 'IT power, MW', num: true, w: 58, cell: r => fmtNum(r.mw) },
  { key: 'cooling', label: 'Cooling', w: 80, cell: r => <Go to={{ ...CLEAR_SOURCES, rCooling: r.id, hash: 'sources' }} title={`Sources for how we know ${r.site}’s cooling type`}>{r.cooling}</Go> },
  { key: 'level', label: 'Evidence level', w: 94, cell: r => r.level },
  { key: 'basis', label: 'Basis', w: 74, cell: r => r.basis },
  { key: 'rate', label: 'Water rate, L/kWh', num: true, w: 100, cell: r => <>{rate(r.rate)}<div><By url={r.rateFrom.url}>{r.rateFrom.name}</By></div></> },
  { key: 'directMgd', label: 'Direct (on-site) water, M gal/day', num: true, w: 84, cell: r => <>{water(r.directMgd)}{r.upperBound && r.directMgd > 0 && <div className="muted">upper bound</div>}</> },
  { key: 'watershed', label: 'Watershed', w: 122, cell: r => <span title={`USGS watershed ${r.huc8} (HUC8). Flow is measured at its outlet: ${r.outlet} (HUC12)`}>{r.watershed}</span> },
  { key: 'peakPct', label: 'Peak on-site % of typical flow', num: true, w: 78, cell: r => (r.peakPct == null ? '–' : <>{pct(r.peakPct)}<div className="muted">{MONTHS[r.peakMonth]}</div></>) },
  { key: 'grid', label: 'Grid region', w: 122, cell: r => <span title={`${r.grid} (${r.gridCode})`}>{r.grid.replace(/,? (LLC|Inc\.)$/, '')}</span> },
  { key: 'gridFactor', label: 'Grid factor, L/kWh', num: true, w: 56, cell: r => r.gridFactor.toFixed(2) },
  { key: 'indirectMgd', label: 'Indirect (off-site) water, M gal/day', num: true, w: 84, cell: r => water(r.indirectMgd) },
];

/** Under each column's name: its source, its calculation step (formula in the ⓘ), or a note. */
function Origin({ col }: { col: SortKey }) {
  const o = COLUMN_ORIGIN[col];
  if ('links' in o) return <div className="origin">{o.links.map(l => <div key={l.url}><By url={l.url}>{l.name}</By></div>)}</div>;
  if ('step' in o) return <div className="origin">calculated, <span className="nowrap">step {o.step} <Info about={`step ${o.step}`}><b>Step {o.step}.</b> {STEPS[o.step]}.</Info></span></div>;
  return <div className="origin">{o.note}</div>;
}
const uniq = (v: string[]) => [...new Set(v)].sort((a, b) => a.localeCompare(b));

export default function SiteTable({ rows, onShow }: { rows: MethodsRow[]; onShow: OnShow }) {
  const { m, set } = useContext(PageContext);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'directMgd', dir: -1 });
  const shown = useMemo(() => sortRows(filterSites(rows, m), sort.key, sort.dir), [rows, m, sort]);
  const opts = useMemo(() => ({ operator: uniq(rows.map(r => r.operator)), cooling: uniq(rows.map(r => r.cooling)), level: Object.values(LEVEL_LABEL).filter(l => rows.some(r => r.level === l)), basis: uniq(rows.map(r => r.basis)) }), [rows]);
  const filtered = Object.keys(CLEAR_SITES).some(k => m[k as keyof typeof CLEAR_SITES]);
  const t = methodsTotals(shown);
  const by = (key: SortKey, num?: boolean) => setSort(s => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: num ? -1 : 1 }));
  return (
    <>
      <FilterBar label="Search site, operator or place" query={m.sQ} onQuery={sQ => set({ sQ })} count={`${shown.length} of ${rows.length} sites`} active={filtered} onClear={() => set(CLEAR_SITES)}
        end={<button type="button" className="small" onClick={() => downloadText('data_center_water_methods.csv', methodsCsv(shown, filtered))}>Download CSV</button>}>
        <Chip name="Operator" value={m.sOperator} options={opts.operator} onChange={sOperator => set({ sOperator })} />
        <Chip name="Cooling type" value={m.sCooling} options={opts.cooling} onChange={sCooling => set({ sCooling })} />
        <Chip name="Evidence level" value={m.sLevel} options={opts.level} onChange={sLevel => set({ sLevel })} />
        <Chip name="Basis" value={m.sBasis} options={opts.basis} onChange={sBasis => set({ sBasis })} />
        {m.sSite && <Pinned onRemove={() => set({ sSite: '' })}>{rows.find(r => r.id === m.sSite)?.site ?? m.sSite}</Pinned>}
        {m.sSource && <Pinned onRemove={() => set({ sSource: '' })}>{`Uses ${SOURCE_BY_ID.get(m.sSource)?.short ?? m.sSource}`}</Pinned>}
      </FilterBar>
      <div className="methods-scroll" tabIndex={0} role="region" aria-label="Calculation for each site">
        <table className="data methods-table">
          <colgroup>{COLS.map(x => <col key={x.key} style={{ width: x.w }} />)}</colgroup>
          <thead><tr>{COLS.map(x => <th key={x.key} className={x.num ? 'num' : ''} aria-sort={sort.key === x.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
            <button type="button" onClick={() => by(x.key, x.num)}>{x.label}<span aria-hidden="true">{sort.key === x.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</span></button><Origin col={x.key} /></th>)}</tr></thead>
          <tbody>{shown.map(r => <tr key={r.id}>{COLS.map(x => (x.key === 'site' ? <th key={x.key} scope="row">{x.cell(r, onShow)}</th> : <td key={x.key} className={x.num ? 'num' : ''}>{x.cell(r, onShow)}</td>))}</tr>)}
            {!shown.length && <tr><td colSpan={COLS.length} className="none">No sites match these filters.</td></tr>}</tbody>
          <tfoot><tr>{COLS.map(x => { const v = x.key === 'site' ? (filtered ? 'Total, filtered' : `Total, ${rows.length} sites`) : x.key === 'mw' ? fmtNum(t.mw) : x.key === 'directMgd' ? water(t.directMgd) : x.key === 'indirectMgd' ? water(t.indirectMgd) : '';
            return x.key === 'site' ? <th key={x.key} scope="row">{v}</th> : <td key={x.key} className={x.num ? 'num' : ''}>{v}</td>; })}</tr></tfoot>
        </table>
      </div>
    </>
  );
}
