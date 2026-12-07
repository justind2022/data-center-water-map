import type { Climate, Dataset, GridCell, Site, WatershedProps } from '../data/types';
import type { AppState, Drop } from '../state/url';
import { shapeFor } from './seasonal';
import { dropWater, peak, waterFor, type Scenario, type WaterResult } from './water';

export const DROP_RATE = (ds: Dataset, cool: Drop['cool']) =>
  cool === 'dry' ? ds.constants.wue_low_l_per_kwh : cool === 'avg' ? ds.constants.wue_typical_l_per_kwh : ds.constants.wue_high_l_per_kwh;

export function scenarioOf(s: AppState): Scenario { return { cooling: s.cooling, power: s.power, year: s.year, seasonal: s.seasonal }; }

export function allResults(ds: Dataset, sc: Scenario): Map<string, WaterResult> {
  return new Map(ds.sites.map(s => [s.p.id, waterFor(s, sc, ds)]));
}

export function isShown(site: Site, r: WaterResult, s: AppState): boolean {
  const operating = r.mw > 0;
  if (s.status === 'operating' && !operating) return false;
  if (s.status === 'planned' && operating) return false;
  if (s.label !== 'all' && site.p.cooling_label !== s.label) return false;
  if (s.tier && site.p.evidence_tier !== s.tier) return false;
  return true;
}

export interface Totals { direct: number; indirect: number; mw: number; n: number; nOperating: number; nAbove: number }
export function totals(sites: Site[], results: Map<string, WaterResult>, thresh: number): Totals {
  const t: Totals = { direct: 0, indirect: 0, mw: 0, n: 0, nOperating: 0, nAbove: 0 };
  for (const s of sites) {
    const r = results.get(s.p.id)!;
    t.direct += r.directGalYr; t.indirect += r.indirectGalYr; t.mw += r.mw; t.n++;
    if (r.mw > 0) t.nOperating++;
    if (peak(r.pct).value >= thresh) t.nAbove++;
  }
  return t;
}

/** Nearest climate grid cell (1-degree cells centred on x.5). */
export function nearestCell(clim: Climate | null, lat: number, lon: number): GridCell | null {
  if (!clim) return null;
  let best: GridCell | null = null, bd = Infinity;
  for (const c of clim.grid) {
    const d = (c.lat - lat) ** 2 + (c.lon - lon) ** 2;
    if (d < bd) { bd = d; best = c; }
  }
  return bd <= 2.5 ? best : null; // within ~1.5 cells
}

export function dropShape(ds: Dataset, d: Drop, seasonal: boolean): number[] | null {
  if (!seasonal || d.cool !== 'evap') return null;
  const cell = nearestCell(ds.climate, d.lat, d.lon);
  return cell ? shapeFor('evap', { twb: cell.twb }) : null;
}

export function dropResult(ds: Dataset, d: Drop, ws: WatershedProps | undefined, seasonal: boolean): WaterResult {
  return dropWater(d.mw, DROP_RATE(ds, d.cool), ds.constants.utilization, ws, ds.constants, dropShape(ds, d, seasonal));
}

/** Peak-month share of typical flow (%) for the drop spec placed in every watershed. */
export function sitingPeaks(ds: Dataset, mw: number, cool: Drop['cool'], seasonal: boolean, centroids: Map<string, [number, number]>): Map<string, number> {
  const out = new Map<string, number>();
  const wue = DROP_RATE(ds, cool);
  for (const f of ds.watersheds.features) {
    const p = f.properties;
    if (!p.median_flow_gal.some(v => v)) continue;
    let shape: number[] | null = null;
    if (seasonal && cool === 'evap') {
      const c = centroids.get(p.huc8); const cell = c ? nearestCell(ds.climate, c[1], c[0]) : null;
      shape = cell ? shapeFor('evap', { twb: cell.twb }) : null;
    }
    const r = dropWater(mw, wue, ds.constants.utilization, p, ds.constants, shape);
    out.set(p.huc8, peak(r.pct).value);
  }
  return out;
}

// ---------- findings helpers
export function evapShare(ds: Dataset, results: Map<string, WaterResult>) {
  let pw = 0, pwE = 0, w = 0, wE = 0;
  for (const s of ds.sites) {
    const r = results.get(s.p.id)!; pw += r.mw; w += r.directGalYr;
    if (s.p.cooling_label === 'Evaporative') { pwE += r.mw; wE += r.directGalYr; }
  }
  return { powerShare: pwE / pw, waterShare: wE / w };
}
export function minFlowMonthHist(ds: Dataset, results: Map<string, WaterResult>): number[] {
  const h = Array(12).fill(0);
  for (const s of ds.sites) {
    if ((results.get(s.p.id)?.mw ?? 0) <= 0) continue;
    const ws = ds.wsByHuc8.get(s.p.huc8); if (!ws || !ws.median_flow_gal.every(v => v)) continue;
    let mi = 0; ws.median_flow_gal.forEach((v, i) => { if ((v as number) < (ws.median_flow_gal[mi] as number)) mi = i; });
    h[mi]++;
  }
  return h;
}
export function scatterData(ds: Dataset, results: Map<string, WaterResult>) {
  return ds.sites.filter(s => (results.get(s.p.id)?.mw ?? 0) > 0).map(s => {
    const r = results.get(s.p.id)!; const pk = peak(r.pct);
    return { id: s.p.id, name: s.p.name, mw: r.mw, peakPct: pk.value, peakMonth: pk.month, label: s.p.cooling_label, verified: s.p.verified, tier: s.p.evidence_tier };
  }).filter(d => d.peakPct > 0);
}
export function buildout(ds: Dataset) {
  return ds.yearly.years.map(year => {
    const base: Scenario = { cooling: 'evidenced', power: 'year', year, seasonal: false };
    const sum = (sc: Scenario, k: 'directGalYr' | 'indirectGalYr') => ds.sites.reduce((a, s) => a + waterFor(s, sc, ds)[k], 0) / 365 / 1e6;
    return { year, evidenced: sum(base, 'directGalYr'), dry: sum({ ...base, cooling: 'dry' }, 'directGalYr'), evap: sum({ ...base, cooling: 'evap' }, 'directGalYr'), indirect: sum(base, 'indirectGalYr'), mw: ds.yearly.total_mw[ds.yearly.years.indexOf(year)] };
  });
}
export function flowSeasonality(ds: Dataset, results: Map<string, WaterResult>) {
  const ratios: number[] = []; let summerMin = 0, n = 0;
  for (const s of ds.sites) {
    if ((results.get(s.p.id)?.mw ?? 0) <= 0) continue;
    const f = ds.wsByHuc8.get(s.p.huc8)?.median_flow_gal; if (!f || !f.every(v => v)) continue;
    const vals = f as number[]; const mx = Math.max(...vals), mn = Math.min(...vals); ratios.push(mx / mn);
    const mi = vals.indexOf(mn); if (mi >= 6 && mi <= 9) summerMin++; n++;
  }
  ratios.sort((a, b) => a - b);
  return { n, summerMin, medianRatio: ratios[Math.floor(ratios.length / 2)] ?? 0, maxRatio: ratios[ratios.length - 1] ?? 0 };
}
