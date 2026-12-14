import { useMemo } from 'react';
import type { Dataset } from '../data/types';
import { allResults, buildout, evapShare, flowSeasonality, minFlowMonthHist, scatterData } from '../model/analysis';
import { MONTHS, peak, isUpperBound, seasonalKind, distribute, type Scenario } from '../model/water';
import { shapeFor } from '../model/seasonal';
import { mgd, fmtNum, pct } from '../util/format';
import Figure, { downloadText } from './Figure';
import { BuildoutLines, MonthHist, PairedBars, PeakScatter, ScenarioBars, Segmented, C1, C2, C3, GRAY } from './charts';

const SRC_METHODS = 'Epoch AI (2026) sites and IT power; USGS NWAA monthly streamflow and stress, water years 2010–2020; rates from EPRI 2025, LBNL 2024 and operator reports (Google, Meta, AWS, SpaceX). Computed live by this tool from data/processed.';

export default function Findings({ ds, fig }: { ds: Dataset; fig?: string | null }) {
  const only = (id: string) => !fig || fig === id;
  const sc = (o: Partial<Scenario>): Scenario => ({ cooling: 'default', power: 'current', year: 2026, seasonal: false, ...o });
  const R = useMemo(() => ({
    def: allResults(ds, sc({})), evid: allResults(ds, sc({ cooling: 'evidenced' })), evidP: allResults(ds, sc({ cooling: 'evidenced', power: 'planned' })),
    dry: allResults(ds, sc({ cooling: 'dry' })), dryP: allResults(ds, sc({ cooling: 'dry', power: 'planned' })),
    avg: allResults(ds, sc({ cooling: 'avg' })), avgP: allResults(ds, sc({ cooling: 'avg', power: 'planned' })),
    evap: allResults(ds, sc({ cooling: 'evap' })), evapP: allResults(ds, sc({ cooling: 'evap', power: 'planned' })),
    flat: allResults(ds, { cooling: 'default', power: 'current', year: 2026, seasonal: false }),
    seas: ds.climate ? allResults(ds, { cooling: 'default', power: 'current', year: 2026, seasonal: true }) : null,
  }), [ds]); // eslint-disable-line react-hooks/exhaustive-deps
  const sum = (m: Map<string, { directGalYr: number; indirectGalYr: number }>, k: 'directGalYr' | 'indirectGalYr') => [...m.values()].reduce((a, r) => a + r[k], 0) / 365 / 1e6;
  const rows = [
    { name: 'Best estimate (operator’s figure where available)', current: sum(R.def, 'directGalYr'), planned: null },
    { name: 'Best estimate, modeled for every site', current: sum(R.evid, 'directGalYr'), planned: sum(R.evidP, 'directGalYr') },
    { name: 'All dry-cooled (0.2 L/kWh)', current: sum(R.dry, 'directGalYr'), planned: sum(R.dryP, 'directGalYr') },
    { name: 'All at US average (0.36 L/kWh)', current: sum(R.avg, 'directGalYr'), planned: sum(R.avgP, 'directGalYr') },
    { name: 'All evaporative (2.8 L/kWh), worst case', current: sum(R.evap, 'directGalYr'), planned: sum(R.evapP, 'directGalYr') },
    { name: 'Indirect water, excl. reservoirs (any cooling)', current: sum(R.evid, 'indirectGalYr'), planned: sum(R.evidP, 'indirectGalYr') },
  ];
  const es = evapShare(ds, R.evid);
  const pts = scatterData(ds, R.def);
  const peaks = ds.sites.filter(s => (R.def.get(s.p.id)?.mw ?? 0) > 0).map(s => peak(R.def.get(s.p.id)!.pct).value).filter(v => v >= 0).sort((a, b) => a - b); const medianPeak = peaks[Math.floor(peaks.length / 2)] ?? 0;
  const hist = minFlowMonthHist(ds, R.def); const fs = flowSeasonality(ds, R.def);
  const bo = useMemo(() => buildout(ds), [ds]);
  const stressed = ds.sites.filter(s => (R.def.get(s.p.id)?.mw ?? 0) > 0 && Math.max(...(ds.wsByHuc8.get(s.p.huc8)?.sui.map(v => v ?? 0) ?? [0])) >= 0.5).length;
  const nOper = peaks.length;
  const seasonalSites = ds.sites.filter(s => seasonalKind(s, 'default') !== 'dry' && (R.flat.get(s.p.id)?.mw ?? 0) > 0);
  const seasonalRows = R.seas ? seasonalSites
    .map(s => ({ name: s.p.name, a: peak(R.flat.get(s.p.id)!.pct).value, b: peak(R.seas!.get(s.p.id)!.pct).value, am: peak(R.flat.get(s.p.id)!.pct).month, bm: peak(R.seas!.get(s.p.id)!.pct).month }))
    .sort((x, y) => y.b - x.b).slice(0, 12) : [];
  const seasonalAll = R.seas ? seasonalSites.map(s => ({ flat: peak(R.flat.get(s.p.id)!.pct).value, seas: peak(R.seas!.get(s.p.id)!.pct).value })) : [];
  const medianRise = seasonalAll.length ? seasonalAll.map(x => x.seas / x.flat).sort((a, b) => a - b)[Math.floor(seasonalAll.length / 2)] : 0;
  // Robustness: the same statistic with the Li curve's winter floor raised from 0.01 to 1.0 L/kWh
  const medianRiseHighFloor = (() => {
    if (!ds.climate) return 0;
    const rs = seasonalSites.map(s => { const flat = R.flat.get(s.p.id)!; const k = seasonalKind(s, 'default'); const clim = ds.climate!.sites[s.p.id];
      const shape = k === 'evap' ? shapeFor('evap', clim, 1.0) : shapeFor(k, clim); const alt = distribute(flat.directGalYr, shape, ds.wsByHuc8.get(s.p.huc8));
      return peak(alt.pct).value / peak(flat.pct).value; }).filter(v => isFinite(v) && v > 0).sort((a, b) => a - b);
    return rs[Math.floor(rs.length / 2)] ?? 0;
  })();

  const csv = () => {
    const h = ['name', 'owner', 'status', 'state_address', 'cooling_label', 'evidence_tier', 'water_basis', 'mw_current', 'mw_planned', 'wue_l_per_kwh', 'direct_mgd', 'indirect_mgd', 'grid_ba', 'grid_l_per_kwh', 'peak_share_pct', 'peak_month', 'watershed', 'huc8', 'peak_sui_typical'];
    const lines = ds.sites.map(s => { const r = R.def.get(s.p.id)!; const pk = peak(r.pct); const ws = ds.wsByHuc8.get(s.p.huc8);
      return [s.p.name, s.p.owner?.replace(' #confident', '') ?? '', r.mw > 0 ? 'operating' : 'planned', s.p.address ?? '', s.p.cooling_label, s.p.evidence_tier, r.basis, r.mw, s.p.mw_planned, r.wue, (r.directGalYr / 365 / 1e6).toFixed(3), (r.indirectGalYr / 365 / 1e6).toFixed(2), s.p.ba, s.p.ba_factor_l_per_kwh, pk.value > 0 ? pk.value.toFixed(4) : '', pk.value > 0 ? MONTHS[pk.month] : '', ws?.outlet_name ?? '', s.p.huc8, ws ? Math.max(...ws.sui.map(v => v ?? 0)).toFixed(2) : '']
        .map(v => `"${String(v).replace(/"/g, '""')}"`).join(','); });
    downloadText('data_center_water_sites.csv', [h.join(','), ...lines].join('\n'));
  };

  return (
    <div className="page"><div className="inner">
      {!fig && <h1>Findings</h1>}
      {!fig && <p className="muted">Everything on this page is computed from the same data and formulas as the map (default view: the operator’s own figure, reported or stated, at the {ds.sites.filter(s => s.p.verified).length} verified sites, estimates elsewhere; current power as of Dec 4, 2026).</p>}
      {!fig && <div className="tiles">
        <div className="tile hero"><div className="label">Direct water use, {ds.sites.length} sites today</div><div className="value">{fmtNum(sum(R.def, 'directGalYr'), 1)}</div><div className="sub">million gallons per day</div></div>
        <div className="tile"><div className="label">Indirect water use</div><div className="value">{fmtNum(sum(R.evid, 'indirectGalYr'))}</div><div className="sub">million gal/day · {fmtNum(sum(R.evid, 'indirectGalYr') / sum(R.def, 'directGalYr'), 1)}× direct</div></div>
        <div className="tile"><div className="label">Direct % of flow: median site, peak month</div><div className="value">{pct(medianPeak)}</div><div className="sub">of typical monthly streamflow · {nOper} operating sites</div></div>
        <div className="tile"><div className="label">Direct % of flow: highest site, peak month</div><div className="value">{pct(peaks[peaks.length - 1] ?? 0)}</div><div className="sub">{pts.slice().sort((a, b) => b.peakPct - a.peakPct)[0]?.name}{pts.slice().sort((a, b) => b.peakPct - a.peakPct)[0]?.id === 'microsoft_goodyear' && ' (upper bound)'}</div></div>
        <div className="tile"><div className="label">Operating sites in a watershed that reaches stress ≥ 0.5</div><div className="value">{stressed} of {nOper}</div><div className="sub">in at least one typical month</div></div>
        <div className="tile"><div className="label">Lowest flow falls in Jul–Oct</div><div className="value">{fs.summerMin} of {fs.n}</div><div className="sub">operating sites · flow swings {fmtNum(fs.medianRatio, 1)}× (median) up to {fmtNum(fs.maxRatio)}× across months</div></div>
        <div className="tile"><div className="label">IT power, today → planned</div><div className="value">{fmtNum(ds.sites.reduce((a, s) => a + s.p.mw_current, 0) / 1000, 1)} → {fmtNum(ds.sites.reduce((a, s) => a + s.p.mw_planned, 0) / 1000, 1)} GW</div><div className="sub">Epoch AI timelines</div></div>
      </div>}

      {only('fig1-scenarios') && <Figure id="fig1-scenarios" title={`Figure 1. Direct water use by cooling scenario, million gallons per day (${ds.sites.length} sites)`} source={SRC_METHODS}>
        <ScenarioBars rows={rows} mwCurrent={ds.sites.reduce((a, s) => a + s.p.mw_current, 0)} mwPlanned={ds.sites.reduce((a, s) => a + s.p.mw_planned, 0)} />
      </Figure>}

      {only('fig2-evap-share') && <Figure id="fig2-evap-share" title="Figure 2. Evaporative sites: share of IT power vs share of direct water use (each site’s own cooling, current power)" source={SRC_METHODS}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, padding: '6px 0' }}>
          <div><div className="small muted" style={{ marginBottom: 4 }}>Share of IT power</div><Segmented parts={[{ name: 'Evaporative sites', share: es.powerShare, color: C1 }, { name: 'Dry, hybrid, not published', share: 1 - es.powerShare, color: GRAY }]} legend={false} /></div>
          <div><div className="small muted" style={{ marginBottom: 4 }}>Share of direct water use</div><Segmented parts={[{ name: 'Evaporative sites', share: es.waterShare, color: C1 }, { name: 'Dry, hybrid, not published', share: 1 - es.waterShare, color: GRAY }]} legend={false} /></div>
        </div>
        <div className="row small" style={{ gap: 12 }}><span><span className="swatch square" style={{ background: C1 }} />Evaporative sites ({ds.sites.filter(s => s.p.cooling_label === 'Evaporative').length})</span><span><span className="swatch square" style={{ background: GRAY }} />All other sites</span></div>
      </Figure>}

      {only('fig3-size-vs-share') && <Figure id="fig3-size-vs-share" title={`Figure 3. Site size vs peak-month direct water use, % of typical flow (${nOper} operating sites, default view)`} source={SRC_METHODS}>
        <PeakScatter pts={pts} labelIds={new Set(pts.slice().sort((a, b) => b.peakPct - a.peakPct).slice(0, 3).map(p => p.id).concat(pts.slice().sort((a, b) => b.mw - a.mw).slice(0, 1).map(p => p.id)))} />
        <div className="hint">Dark ring = the operator’s own figure (verified). Both axes logarithmic, so the {nOper - pts.length} sites whose operators say cooling uses no water can’t be drawn. Dry sites’ direct % of flow uses EPRI’s published dry rate and is an upper bound for sealed closed-loop systems.</div>
      </Figure>}

      {only('fig4-min-flow-month') && <Figure id="fig4-min-flow-month" title={`Figure 4. Month of lowest typical streamflow at each operating site’s watershed (${fs.n} sites)`} source="USGS NWAA monthly streamflow at HUC8 outlets, medians of water years 2010–2020.">
        <MonthHist counts={hist} />
      </Figure>}

      {only('fig5-seasonal') && R.seas && seasonalRows.length > 0 && (
        <Figure id="fig5-seasonal" title="Figure 5 (exploratory). If water use followed the seasons: flat annual rate vs climate-driven monthly rate, evaporative and hybrid sites (top 12)" source="Seasonal shape: Li et al. 2023 (wet-bulb cubic) on ERA5 monthly wet-bulb normals (Open-Meteo), water years 2010–2020; annual totals unchanged."
          >
          <PairedBars rows={seasonalRows} aName="Flat annual rate" bName="Seasonal model" height={360} />
          <div className="hint">Median of the {seasonalAll.length} evaporative and hybrid operating sites: peak-month direct % of flow rises {fmtNum((medianRise - 1) * 100)}% with the seasonal model. {seasonalRows[0]?.name}: peak month {MONTHS[seasonalRows[0]?.am ?? 0]} → {MONTHS[seasonalRows[0]?.bm ?? 0]}, {pct(seasonalRows[0]?.a ?? 0)} → {pct(seasonalRows[0]?.b ?? 0)}. Robustness: with the curve’s winter floor raised from 0.01 to 1.0 L/kWh the median rise is {fmtNum((medianRiseHighFloor - 1) * 100)}%.</div>
          <div className="hint" style={{ marginTop: 6 }}><b>Exploratory, not used anywhere else in the tool.</b> The evaporative curve (Li et al. 2023, arXiv:2304.03271v1) was fitted to one cooling tower and is applied here to monthly averages. The hybrid sites’ shape uses a 24 °C hot-hour cutoff and a 0.1 baseline weight that have no published source, and it puts some water in October–March at Amazon New Carlisle, where Amazon reports none.</div>
        </Figure>
      )}

      {only('fig6-buildout') && <Figure id="fig6-buildout" title="Figure 6. Build-out 2022–2030: direct water use under three cooling designs, million gallons per day" source="Epoch AI timelines (IT power at year-end; planned values are announcements). Rates as in Figure 1.">
        <BuildoutLines rows={bo} keys={[{ k: 'evap', name: 'All evaporative', color: C2 }, { k: 'evidenced', name: 'Each site’s own cooling', color: C1 }, { k: 'dry', name: 'All dry', color: C3 }]} />
        <div className="small muted">Indirect water at power plants, same build-out (separate scale):</div>
        <BuildoutLines rows={bo} keys={[{ k: 'indirect', name: 'Indirect water (each site’s regional grid, excluding reservoir evaporation)', color: GRAY }]} height={160} />
      </Figure>}

      {!fig && <div className="figure">
        <div className="head"><h3>All sites (table view)</h3><button className="small" onClick={csv}>Export CSV</button></div>
        <div style={{ maxHeight: 420, overflow: 'auto' }}>
          <table className="data"><thead><tr><th>Site</th><th>Cooling</th><th>Tier</th><th>Basis</th><th className="num">MW</th><th className="num">Water (Mgal/d)</th><th className="num">Peak direct % of flow</th><th>Month</th><th>Watershed</th></tr></thead>
            <tbody>{ds.sites.slice().sort((a, b) => peak(R.def.get(b.p.id)!.pct).value - peak(R.def.get(a.p.id)!.pct).value).map(s => { const r = R.def.get(s.p.id)!; const pk = peak(r.pct); return (
              <tr key={s.p.id}><td>{s.p.name}{isUpperBound(s, 'default') && ' (upper bound)'}</td><td>{s.p.cooling_label}</td><td>{s.p.evidence_tier}</td><td>{r.basis === 'reported' ? 'reported' : r.mw > 0 ? 'estimated' : 'planned'}</td><td className="num">{fmtNum(r.mw)}</td><td className="num">{mgd(r.directGalYr)}</td><td className="num">{pk.value > 0 ? pct(pk.value) : '–'}</td><td>{pk.value > 0 ? MONTHS[pk.month] : ''}</td><td>{ds.wsByHuc8.get(s.p.huc8)?.outlet_name}</td></tr>); })}</tbody></table>
        </div>
      </div>}
    </div></div>
  );
}
