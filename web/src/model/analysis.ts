import type { Climate, Dataset, GridCell, Monthly, Site, WatershedProps } from '../data/types';
import type { AppState, Drop } from '../state/url';
import { shapeFor } from './seasonal';
import { SHARE_THRESHOLDS } from './colors';
import { dropWater, peak, waterFor, DEFAULT_SCENARIO, type Scenario, type WaterResult } from './water';

export const DROP_RATE = (ds: Dataset, cool: Drop['cool']) =>
  cool === 'dry' ? ds.constants.wue_low_l_per_kwh : cool === 'avg' ? ds.constants.wue_typical_l_per_kwh : ds.constants.wue_high_l_per_kwh;

/** The map always shows today's operating sites at current power; planned growth lives on the Findings page. */
export function scenarioOf(s: AppState): Scenario { return { cooling: s.cooling, power: 'current', year: 2026, seasonal: false }; } // seasonal model: Findings Figure 5 only (exploratory)

export function allResults(ds: Dataset, sc: Scenario): Map<string, WaterResult> {
  return new Map(ds.sites.map(s => [s.p.id, waterFor(s, sc, ds)]));
}

/** Map filter: operating sites only (planned sites rest on announcements), then cooling label and verified-only. */
export function isShown(site: Site, r: WaterResult, s: AppState): boolean {
  if (r.mw <= 0) return false;
  if (s.label !== 'all' && site.p.cooling_label !== s.label) return false;
  if (s.verified && !site.p.verified) return false;
  return true;
}

/** Operating sites by peak-month direct water use, % of typical flow, in separate ranges (each site counted once). Planned sites are left out. */
export function shareCounts(sites: Site[], results: Map<string, WaterResult>): { label: string; min: number; max: number; n: number }[] {
  const peaks = sites.filter(s => s.p.mw_current > 0).map(s => peak(results.get(s.p.id)!.pct).value);
  const [hi, mid, lo] = SHARE_THRESHOLDS;
  return [
    { label: `${hi}% or more`, min: hi, max: Infinity }, { label: `${mid}% to ${hi}%`, min: mid, max: hi },
    { label: `${lo}% to ${mid}%`, min: lo, max: mid }, { label: `Under ${lo}%`, min: 0, max: lo },
  ].map(b => ({ ...b, n: peaks.filter(v => v >= b.min && v < b.max).length }));
}

/** Water used at power plants ÷ water used on site, all sites together, in the default view. */
export function indirectTimesDirect(ds: Dataset): number {
  const r = [...allResults(ds, DEFAULT_SCENARIO).values()];
  return r.reduce((a, x) => a + x.indirectGalYr, 0) / r.reduce((a, x) => a + x.directGalYr, 0);
}

/** Totals for a set of sites: the overview panel's numbers. nAbove counts sites at or above thresh (used by the unused SummaryBar). */
export interface Totals { direct: number; indirect: number; mw: number; n: number; nOperating: number; nAbove: number }
export function totals(sites: Site[], results: Map<string, WaterResult>, thresh = 0): Totals {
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

/**
 * Real data centers' combined share of each watershed's typical flow, by month (%): the sum of the shown sites'
 * on-site water in a HUC8 divided by that HUC8's median monthly flow. Same arithmetic as each site's own share.
 */
export interface WatershedImpact { pct: (number | null)[]; n: number }
export function dcShareByHuc8(ds: Dataset, sites: Site[], results: Map<string, WaterResult>): Map<string, WatershedImpact> {
  const out = new Map<string, WatershedImpact>();
  for (const s of sites) {
    const r = results.get(s.p.id)!; const ws = ds.wsByHuc8.get(s.p.huc8);
    if (!ws || r.mw <= 0) continue; // a site that uses no cooling water still counts, at 0%
    const cur = out.get(s.p.huc8) ?? { pct: Array(12).fill(0), n: 0 };
    r.monthlyGal.forEach((g, m) => { const flow = ws.median_flow_gal[m]; cur.pct[m] = flow && cur.pct[m] != null ? (cur.pct[m] as number) + 100 * g / flow : null; });
    cur.n++; out.set(s.p.huc8, cur);
  }
  return out;
}

/** Monthly share of typical flow (%) a hypothetical site with the drop spec would take in every watershed with flow data. */
export function sitingShares(ds: Dataset, mw: number, cool: Drop['cool'], seasonal: boolean, centroids: Map<string, [number, number]>): Map<string, Monthly> {
  const out = new Map<string, Monthly>();
  const wue = DROP_RATE(ds, cool);
  for (const f of ds.watersheds.features) {
    const p = f.properties;
    if (!p.median_flow_gal.some(v => v)) continue;
    let shape: number[] | null = null;
    if (seasonal && cool === 'evap') {
      const c = centroids.get(p.huc8); const cell = c ? nearestCell(ds.climate, c[1], c[0]) : null;
      shape = cell ? shapeFor('evap', { twb: cell.twb }) : null;
    }
    out.set(p.huc8, dropWater(mw, wue, ds.constants.utilization, p, ds.constants, shape).pct);
  }
  return out;
}

/** Peak-month share of typical flow (%) for the drop spec placed in every watershed. */
export function sitingPeaks(ds: Dataset, mw: number, cool: Drop['cool'], seasonal: boolean, centroids: Map<string, [number, number]>): Map<string, number> {
  return new Map([...sitingShares(ds, mw, cool, seasonal, centroids)].map(([h, pct]) => [h, peak(pct).value]));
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
