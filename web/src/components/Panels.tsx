import { SHOW_FINDINGS } from '../config';
import type { Dataset, Site, WatershedProps } from '../data/types';
import type { AppState, Drop } from '../state/url';
import { MONTHS, peak, DRY_LOW_MEASURED_L_PER_KWH, shownCooling, waterFor, type WaterResult } from '../model/water';
import { DROP_RATE } from '../model/analysis';
import { galYr, mgd, mw as fmw, pct, sui as fsui, fmtNum, people, galMonth } from '../util/format';
import { ShareBars, SuiLines, ShapeBars } from './charts';
import GridMix from './GridMix';
import { LABEL_COLOR } from '../model/colors';

const INDIRECT_NOTE = 'used at power plants, which can be in other watersheds';

const TIER_TEXT: Record<number, string> = {
  1: 'Verified: the operator reports water for these buildings',
  2: 'Operator-measured rate applied to Epoch IT power',
  3: 'Cooling evidence + published rate (EPRI)',
  4: 'Generic: US-average rate (planned site, design not published)',
};

export function SitePanel({ site, r, ds, state, onClose, onZoom }: { site: Site; r: WaterResult; ds: Dataset; state: AppState; onClose: () => void; onZoom: () => void }) {
  const p = site.p; const ws = ds.wsByHuc8.get(p.huc8); const pk = peak(r.pct); const m = state.month;
  const operating = r.mw > 0;
  return (
    <div>
      <div className="row"><h2 className="grow" style={{ margin: 0 }}>{p.name}</h2><button className="small" onClick={onZoom}>Zoom</button><button className="small" onClick={onClose}>Close</button></div>
      <div className="muted small" style={{ margin: '2px 0 8px' }}>{p.owner?.replace(' #confident', '') ?? 'Owner not published'}{p.address ? ` · ${p.address}` : ''}</div>
      <div style={{ marginBottom: 8 }}>
        <span className="badge"><span className="swatch" style={{ background: LABEL_COLOR[shownCooling(site, state.cooling)] }} />{shownCooling(site, state.cooling) === p.cooling_label ? p.cooling_label : `${shownCooling(site, state.cooling)} (scenario; actual: ${p.cooling_label})`}</span>
        <span className="badge">{operating ? 'Operating' : 'Planned'}</span>
        {r.basis === 'reported' ? <span className="badge ok">Verified: operator-reported water</span> : <span className="badge est">Estimated</span>}
        <span className="badge tier">Tier {p.evidence_tier}</span>
      </div>
      <div className="tiles" style={{ gridTemplateColumns: '1fr 1fr', margin: '6px 0 10px' }}>
        <div className="tile"><div className="label">On-site water</div><div className="value">{mgd(r.directGalYr)}</div><div className="sub">million gal/day · {galYr(r.directGalYr)}</div></div>
        <div className="tile"><div className="label">Peak share of typical flow</div><div className="value">{pk.value >= 0 ? pct(pk.value) : 'n/a'}</div><div className="sub">{pk.month >= 0 ? `in ${MONTHS[pk.month]}` : ''}</div></div>
        <div className="tile"><div className="label">IT power</div><div className="value">{fmtNum(r.mw)} MW</div><div className="sub">{p.mw_planned > r.mw ? `announced: ${fmtNum(p.mw_planned)} MW${p.planned_by ? ` by ${p.planned_by}` : ''}` : 'current power, Dec 2026'}</div></div>
        <div className="tile"><div className="label">Indirect water (power plants)</div><div className="value">{mgd(r.indirectGalYr)}</div><div className="sub">million gal/day, {INDIRECT_NOTE}</div></div>
      </div>
      <GridMix grid={ds.gridMix.grids[p.ba]} fuels={ds.gridMix.fuel_groups} />
      {p.cooling_label === 'Dry' && p.evidence_tier === 3 && r.basis === 'estimated' && (state.cooling === 'default' || state.cooling === 'evidenced') && r.wue > DRY_LOW_MEASURED_L_PER_KWH && (
        <div className="todo" style={{ background: '#eef4fb', borderColor: '#cfe0f5', color: '#163f7a', marginBottom: 10 }}>
          Upper bound. This estimate uses EPRI’s published dry-cooling rate ({r.wue} L/kWh). The lowest operator-verified dry site (Google Storey County, 2025) measured {DRY_LOW_MEASURED_L_PER_KWH} L/kWh; at that rate this site would use {mgd(r.directGalYr * DRY_LOW_MEASURED_L_PER_KWH / r.wue)} million gal/day and peak at {pct(pk.value * DRY_LOW_MEASURED_L_PER_KWH / r.wue)} of typical flow. Sealed closed-loop designs can be lower still.
        </div>
      )}
      <h3>Share of typical monthly streamflow</h3>
      <ShareBars pct={r.pct} month={m} />
      <h3 style={{ marginTop: 10 }}>Watershed stress index, typical vs with this site</h3>
      <SuiLines before={ws?.sui ?? []} after={r.newSui} month={m} />
      {r.seasonalShape && <><h3 style={{ marginTop: 10 }}>Seasonal model: relative monthly water use</h3><ShapeBars shape={r.seasonalShape} /><div className="hint">Annual total unchanged; months redistributed by local climate (see About).</div></>}
      <h3 style={{ marginTop: 12 }}>This month ({MONTHS[m]})</h3>
      <dl className="kv">
        <dt>Water used</dt><dd>{galMonth(r.monthlyGal[m])}</dd>
        <dt>Typical flow</dt><dd>{ws?.median_flow_gal[m] ? galMonth(ws.median_flow_gal[m] as number) : 'n/a'}</dd>
        <dt>Stress index</dt><dd>{fsui(ws?.sui[m])} typical → {fsui(r.newSui[m])} with this site</dd>
      </dl>
      <h3 style={{ marginTop: 12 }}>Evidence</h3>
      <dl className="kv">
        <dt>Evidence tier</dt><dd>{p.evidence_tier}: {TIER_TEXT[p.evidence_tier]}</dd>
        <dt>Water rate</dt><dd>{r.wue} L per kWh of IT energy{state.cooling !== 'default' && state.cooling !== 'evidenced' ? ' (scenario rate)' : ''}</dd>
        {p.rate_basis && <><dt>Rate basis</dt><dd>{p.rate_basis}{p.rate_source && <> · <a href={p.rate_source} target="_blank" rel="noreferrer">source</a></>}</dd></>}
        <dt>Cooling (Epoch)</dt><dd>{p.epoch_cooling}</dd>
        {p.reported_gal_yr != null && <><dt>Operator report</dt><dd>{galYr(p.reported_gal_yr)} in {p.reported_year} ({p.reported_location}); {p.reported_scope}{p.reported_is_context ? ' — shown as context only' : ''}{p.reported_source && <> · <a href={p.reported_source} target="_blank" rel="noreferrer">source</a></>}</dd></>}
        <dt>Utilization</dt><dd>{ds.constants.utilization * 100}% of IT power (LBNL 2024)</dd>
        <dt>Watershed</dt><dd>{ws?.outlet_name} (HUC8 {p.huc8}), {fmtNum(ws?.upstream_km2 ?? 0)} km² upstream</dd>
        <dt>Location</dt><dd>{p.geocode_method.replace(/_/g, ' ')}</dd>
        {p.users && <><dt>Users</dt><dd>{p.users.replace(/ #confident/g, '')}</dd></>}
      </dl>
    </div>
  );
}

export function DropPanel({ drop, r, ws, ds, state, drops, onChange, onRemove, onClose, onSelect }: {
  drop: Drop; r: WaterResult; ws: WatershedProps | undefined; ds: Dataset; state: AppState;
  drops: { d: Drop; r: WaterResult; ws: WatershedProps | undefined }[];
  onChange: (p: Partial<Drop>) => void; onRemove: () => void; onClose: () => void; onSelect: (id: string) => void;
}) {
  const m = state.month; const pk = peak(r.pct); const pkSui = peak(r.newSui);
  const coolName = (c: Drop['cool']) => (c === 'evap' ? 'Evaporative' : c === 'dry' ? 'Dry / closed-loop' : 'US average');
  return (
    <div>
      <div className="row"><h2 className="grow" style={{ margin: 0 }}>Hypothetical data center</h2><button className="small" onClick={onRemove}>Remove</button><button className="small" onClick={onClose}>Close</button></div>
      <div className="muted small" style={{ margin: '2px 0 8px' }}>{ws ? `${ws.outlet_name} watershed (HUC8 ${ws.huc8})` : 'Outside the mapped watersheds'} · {drop.lat.toFixed(3)}, {drop.lon.toFixed(3)} · drag the marker to move</div>
      <div className="card" style={{ marginBottom: 10 }}>
        <div className="row"><span className="grow">IT power: <b>{fmtNum(drop.mw)} MW</b></span>{ds.constants.size_presets_mw.map(v => <button key={v} className={`small${drop.mw === v ? ' on' : ''}`} onClick={() => onChange({ mw: v })}>{v}</button>)}</div>
        <input type="range" min={10} max={2000} step={10} value={drop.mw} onChange={e => onChange({ mw: +e.target.value })} />
        <div className="row"><span className="grow">Cooling</span>{(['dry', 'avg', 'evap'] as const).map(c => <button key={c} className={`small${drop.cool === c ? ' on' : ''}`} onClick={() => onChange({ cool: c })}>{coolName(c)} · {DROP_RATE(ds, c)} L/kWh</button>)}</div>
      </div>
      <div className="tiles" style={{ gridTemplateColumns: '1fr 1fr', margin: '6px 0 10px' }}>
        <div className="tile"><div className="label">On-site water</div><div className="value">{mgd(r.directGalYr)}</div><div className="sub">million gal/day · {galYr(r.directGalYr)} · about {people(r.directGalYr)}</div></div>
        <div className="tile"><div className="label">Peak share of typical flow</div><div className="value">{ws && pk.value >= 0 ? pct(pk.value) : 'n/a'}</div><div className="sub">{ws && pk.value >= 0 ? `in ${MONTHS[pk.month]}` : 'no streamflow data for this watershed'}</div></div>
        <div className="tile"><div className="label">Stress this month ({MONTHS[m]})</div><div className="value">{fsui(ws?.sui[m])} → {fsui(r.newSui[m])}</div><div className="sub">typical → with this site{pkSui.value >= 0 ? ` · peak ${fsui(pkSui.value)} in ${MONTHS[pkSui.month]}` : ''}</div></div>
        <div className="tile"><div className="label">Indirect water (power plants)</div><div className="value">{isFinite(r.indirectGalYr) ? mgd(r.indirectGalYr) : 'n/a'}</div><div className="sub">{ws ? `million gal/day, ${INDIRECT_NOTE}` : 'no grid region outside the mapped watersheds'}</div></div>
      </div>
      {ws && <GridMix grid={ds.gridMix.grids[ws.ba]} fuels={ds.gridMix.fuel_groups} approximate />}
      <h3>Share of typical monthly streamflow</h3>
      <ShareBars pct={r.pct} month={m} />
      <h3 style={{ marginTop: 10 }}>Watershed stress index, typical vs with this site</h3>
      <SuiLines before={ws?.sui ?? []} after={r.newSui} month={m} />
      {r.seasonalShape && <><h3 style={{ marginTop: 10 }}>Seasonal model: relative monthly water use</h3><ShapeBars shape={r.seasonalShape} /></>}
      {drops.length > 1 && <>
        <h3 style={{ marginTop: 12 }}>Compare your data centers</h3>
        <table className="data"><thead><tr><th>Watershed</th><th className="num">MW</th><th>Cooling</th><th className="num">Water</th><th className="num">Peak share</th><th className="num">Peak stress</th></tr></thead>
          <tbody>{drops.map(x => { const k = peak(x.r.pct), ks = peak(x.r.newSui); return (
            <tr key={x.d.id} style={{ cursor: 'pointer', fontWeight: x.d.id === drop.id ? 600 : 400 }} onClick={() => onSelect(x.d.id)}>
              <td>{x.ws?.outlet_name ?? 'n/a'}</td><td className="num">{fmtNum(x.d.mw)}</td><td>{coolName(x.d.cool)}</td><td className="num">{mgd(x.r.directGalYr)}</td><td className="num">{x.ws && k.value >= 0 ? `${pct(k.value)} ${MONTHS[k.month]}` : 'n/a'}</td><td className="num">{x.ws && ks.value >= 0 ? `${fsui(ks.value)} ${MONTHS[ks.month]}` : 'n/a'}</td>
            </tr>); })}</tbody></table>
        <div className="hint">Water in million gal/day. Peak share = highest month of on-site water as a share of typical monthly flow.</div>
      </>}
      <div className="hint" style={{ marginTop: 10 }}>Estimate = IT power × {ds.constants.utilization * 100}% utilization × rate. Shows exposure in the watershed the point falls in, not measured harm; many sites buy utility water or pump groundwater.</div>
    </div>
  );
}

/** At a glance: the view's totals, each with something to compare it to. Recomputed for the current scenario and filters. */
function AtAGlance({ ds, sites, results, label }: { ds: Dataset; sites: Site[]; results: Map<string, WaterResult>; label: string }) {
  if (!sites.length) return <p className="muted">No sites match the filters.</p>;
  const direct = sites.reduce((a, s) => a + results.get(s.p.id)!.directGalYr, 0);
  const indirect = sites.reduce((a, s) => a + results.get(s.p.id)!.indirectGalYr, 0);
  // the same sites under the best estimate, so a "what if" shows how far it moves the total (annual totals ignore the seasonal toggle)
  const best = sites.reduce((a, s) => a + waterFor(s, { cooling: 'default', power: 'current', year: 2026, seasonal: false }, ds).directGalYr, 0);
  const diff = (direct - best) / 365 / 1e6;
  const peaks = sites.map(s => ({ s, v: peak(results.get(s.p.id)!.pct).value })).filter(x => x.v >= 0).sort((a, b) => a.v - b.v);
  const median = peaks.length ? peaks[Math.floor(peaks.length / 2)].v : null;
  const top = peaks[peaks.length - 1];
  const all = sites.length === ds.sites.filter(s => s.p.mw_current > 0).length;
  return (
    <div className="glance">
      <h3>At a glance</h3>
      <div className="glance-scope">{all ? `All ${sites.length} operating sites` : `${sites.length} of ${ds.sites.filter(s => s.p.mw_current > 0).length} operating sites (filtered)`} · {label}</div>
      <div className="stat">
        <div className="stat-label">On-site water</div>
        <div className="stat-value">{mgd(direct)}<span className="stat-unit">million gal/day</span></div>
        <div className="stat-sub">about what <b>{people(direct)}</b> use at home</div>
        {Math.abs(diff) >= 0.05 && <div className={`stat-delta ${diff > 0 ? 'up' : 'down'}`}>{diff > 0 ? '▲' : '▼'} {fmtNum(Math.abs(diff), 1)} vs best estimate ({mgd(best)})</div>}
      </div>
      {median != null && top && <div className="stat">
        <div className="stat-label">Share of local streamflow, peak month</div>
        <div className="stat-value">{pct(median)}<span className="stat-unit">typical site</span></div>
        <div className="stat-sub">highest: <b>{pct(top.v)}</b>, {top.s.p.name}</div>
      </div>}
      {direct > 0 && <div className="stat">
        <div className="stat-label">Indirect water (power plants)</div>
        <div className="stat-value">{mgd(indirect)}<span className="stat-unit">million gal/day</span></div>
        <div className="stat-sub"><b>{fmtNum(indirect / direct, 1)}×</b> the on-site water · our estimate from each site’s grid (Siddik et al. 2024). Excludes hydropower reservoir evaporation</div>
      </div>}
      <p className="hint">This map focuses on direct water: what each site uses on site for cooling, compared with its own watershed. Indirect water, used at the power plants that supply the electricity, is shown for scale only; it uses each regional grid’s average, and the plants can be in other watersheds.</p>
    </div>
  );
}

export function EmptyPanel({ ds, sites, results, label }: { ds: Dataset; sites: Site[]; results: Map<string, WaterResult>; label: string }) {
  return (
    <div>
      <AtAGlance ds={ds} sites={sites} results={results} label={label} />
      <div className="help">
        <h2 style={{ marginTop: 16 }}>How to use the map</h2>
        <ul className="small muted" style={{ paddingLeft: 18 }}>
          <li>Click a watershed for stress and typical flow; click a site for its water, evidence, and share of flow.</li>
          <li>Move the month slider or press Play to see a year of stress.</li>
          <li>Use <b>Drop a data center</b> to place a hypothetical site anywhere; drop two to compare.</li>
          <li>Switch <b>Color by</b> to <b>Share of flow</b> to see how much of each watershed's flow its data centers use, or to <b>Indirect water</b> to see how much water each region's power plants use per kWh.</li>
        </ul>
        <p className="hint">Dot size = on-site water. Fill color = cooling design (all one color under an all-dry, all-evaporative or US-average scenario). Dark ring = operator-reported water. Only operating sites are shown{SHOW_FINDINGS ? '; planned growth is on the Findings page' : ''}.</p>
      </div>
    </div>
  );
}
export { fmw };
