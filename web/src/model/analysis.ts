import type { Dataset, Monthly, Site, WatershedProps } from '../data/types';
import type { AppState, Drop } from '../state/url';
import { SHARE_THRESHOLDS } from './colors';
import { dropWater, peak, waterFor, DEFAULT_SCENARIO, type Scenario, type WaterResult } from './water';

export const DROP_RATE = (ds: Dataset, cool: Drop['cool']) =>
  cool === 'dry' ? ds.constants.wue_low_l_per_kwh : cool === 'avg' ? ds.constants.wue_typical_l_per_kwh : ds.constants.wue_high_l_per_kwh;

/** The map always shows today's operating sites at current power; planned power is only used to check the methods doc's totals. */
export function scenarioOf(s: AppState): Scenario { return { cooling: s.cooling, power: 'current' }; }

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

/** Totals for a set of sites: the overview panel's numbers. */
export interface Totals { direct: number; indirect: number; mw: number; n: number; nOperating: number }
export function totals(sites: Site[], results: Map<string, WaterResult>): Totals {
  const t: Totals = { direct: 0, indirect: 0, mw: 0, n: 0, nOperating: 0 };
  for (const s of sites) {
    const r = results.get(s.p.id)!;
    t.direct += r.directGalYr; t.indirect += r.indirectGalYr; t.mw += r.mw; t.n++;
    if (r.mw > 0) t.nOperating++;
  }
  return t;
}

export function dropResult(ds: Dataset, d: Drop, ws: WatershedProps | undefined): WaterResult {
  return dropWater(d.mw, DROP_RATE(ds, d.cool), ds.constants.utilization, ws, ds.constants);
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
export function sitingShares(ds: Dataset, mw: number, cool: Drop['cool']): Map<string, Monthly> {
  const out = new Map<string, Monthly>();
  const wue = DROP_RATE(ds, cool);
  for (const f of ds.watersheds.features) {
    const p = f.properties;
    if (!p.median_flow_gal.some(v => v)) continue;
    out.set(p.huc8, dropWater(mw, wue, ds.constants.utilization, p, ds.constants).pct);
  }
  return out;
}
