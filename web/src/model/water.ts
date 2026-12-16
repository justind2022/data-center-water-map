/**
 * All water arithmetic in one place. Formulas are the methods doc's, verbatim:
 *   kWh = MW x 1000 x hours x utilization
 *   direct gal = kWh x WUE (L/kWh) / 3.785
 *   indirect gal = kWh x PUE (1.4, LBNL 2024 p. 47) x grid factor (L per kWh of total electricity) / 3.785
 *     grid factor = the site's balancing authority (a dropped site: its HUC8's), Siddik et al. 2024, 2022 data,
 *     excluding hydropower reservoir evaporation. Indirect water never enters share of flow or stress.
 *   share of typical flow (month m) = 100 x direct gal_m / median flow gal_m
 *   new SUI_m = min(1, SUI_m + direct gal_m / median flow gal_m)
 */
import type { Constants, Dataset, Monthly, Site, WatershedProps } from '../data/types';

export const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const HOURS_PER_YEAR = 8760;
/** Lowest rate from metered, operator-reported water at a dry-cooled site (Google Storey County, NV, 2025: 0.048 L/kWh). Used only for the sensitivity line on Tier-3 dry sites. */
export const DRY_LOW_MEASURED_L_PER_KWH = 0.05;

export type Cooling = 'default' | 'evidenced' | 'dry' | 'avg' | 'evap';
export type PowerMode = 'current' | 'planned';
export interface Scenario { cooling: Cooling; power: PowerMode }
export const DEFAULT_SCENARIO: Scenario = { cooling: 'default', power: 'current' };

export const COOLING_LABELS: Record<Cooling, string> = {
  default: 'Best estimate (operator’s figure where available)',
  evidenced: 'Best estimate, modeled for every site',
  dry: 'What if every site were dry-cooled (0.2 L/kWh)',
  avg: 'What if every site used the US average (0.36 L/kWh)',
  evap: 'What if every site were evaporative (2.8 L/kWh)',
};
/** One-line explanation shown under the cooling dropdown. */
export const COOLING_HINTS: Record<Cooling, string> = {
  default: 'The operator’s own figure, reported or stated, at verified sites; everywhere else, estimated from each site’s power and cooling type.',
  evidenced: 'Every site estimated the same way (power × its cooling type’s water rate), so sites compare like for like.',
  dry: 'Every site cooled with closed-loop or dry coolers, which use little water. The low end.',
  avg: 'Every site at the average rate of US data centers in 2023 (LBNL).',
  evap: 'Every site cooled with evaporative cooling towers, which use the most water. The worst case.',
};

/** Cooling a site is drawn with: its own label, or the one design an "all X" scenario assumes for every site. */
export function shownCooling(site: Site, cooling: Cooling): string {
  return cooling === 'dry' ? 'Dry' : cooling === 'evap' ? 'Evaporative' : cooling === 'avg' ? 'US average' : site.p.cooling_label;
}

/** Goodyear's rate rests on Microsoft's regional withdrawal, so its number is an upper bound wherever its own cooling is shown. */
export const isUpperBound = (site: Site, cooling: Cooling) => site.p.id === 'microsoft_goodyear' && (cooling === 'default' || cooling === 'evidenced');

/** Water that sets a dot's size: this view's water, or for a site not yet built, its water at planned power at this view's rate. */
export function dotWaterGalYr(site: Site, r: WaterResult, c: Constants): number {
  return r.mw > 0 ? r.directGalYr : directGalPerYear(site.p.mw_planned, r.wue, c.utilization, c);
}

export function kwhPerYear(mw: number, util: number): number { return mw * 1000 * HOURS_PER_YEAR * util; }
export function directGalPerYear(mw: number, wue: number, util: number, c: Constants): number {
  return kwhPerYear(mw, util) * wue / c.liters_per_gallon;
}
export function indirectGalPerYear(mw: number, util: number, gridLPerKwh: number, c: Constants): number {
  return kwhPerYear(mw, util) * c.pue * gridLPerKwh / c.liters_per_gallon;
}

/** Fraction of annual water used in each month (sums to 1): hours in month / hours in year. */
const MONTH_FRACTIONS = DAYS.map(d => d / DAYS.reduce((a, b) => a + b, 0));

export function rateFor(site: Site, cooling: Cooling, c: Constants): number {
  switch (cooling) {
    case 'dry': return c.wue_low_l_per_kwh;
    case 'avg': return c.wue_typical_l_per_kwh;
    case 'evap': return c.wue_high_l_per_kwh;
    default: return site.p.wue_l_per_kwh;
  }
}

export function powerFor(site: Site, sc: Scenario): number {
  return sc.power === 'planned' ? site.p.mw_planned : site.p.mw_current;
}

export interface WaterResult {
  mw: number; wue: number; basis: 'reported' | 'estimated' | 'none';
  directGalYr: number; indirectGalYr: number;
  monthlyGal: number[];            // direct, by month
  pct: Monthly;                    // % of typical monthly flow
  newSui: Monthly;                 // SUI after adding this use
}

export function waterFor(site: Site, sc: Scenario, ds: Dataset): WaterResult {
  const c = ds.constants;
  const mw = powerFor(site, sc);
  const useReported = sc.cooling === 'default' && sc.power === 'current' && site.p.verified;
  const wue = useReported ? site.p.wue_l_per_kwh : rateFor(site, sc.cooling, c);
  const directGalYr = useReported ? site.p.shown_gal_yr : directGalPerYear(mw, wue, c.utilization, c);
  const indirectGalYr = indirectGalPerYear(mw, c.utilization, site.p.ba_factor_l_per_kwh, c);
  const ws = ds.wsByHuc8.get(site.p.huc8);
  const res = distribute(directGalYr, ws);
  return { mw, wue, basis: mw > 0 || useReported ? (useReported ? 'reported' : 'estimated') : 'none',
    directGalYr, indirectGalYr, ...res };
}

export function distribute(directGalYr: number, ws: WatershedProps | undefined) {
  const monthlyGal = MONTH_FRACTIONS.map(f => directGalYr * f);
  const pct: Monthly = [], newSui: Monthly = [];
  for (let m = 0; m < 12; m++) {
    const flow = ws?.median_flow_gal[m]; const sui = ws?.sui[m];
    pct.push(flow ? 100 * monthlyGal[m] / flow : null);
    newSui.push(flow && sui != null ? Math.min(1, sui + monthlyGal[m] / flow) : null);
  }
  return { monthlyGal, pct, newSui };
}

/** Hypothetical site anywhere: same arithmetic with user-chosen power and rate. */
export function dropWater(mw: number, wue: number, util: number, ws: WatershedProps | undefined, c: Constants): WaterResult {
  const directGalYr = directGalPerYear(mw, wue, util, c);
  const indirectGalYr = ws ? indirectGalPerYear(mw, util, ws.ba_factor_l_per_kwh, c) : NaN; // outside the mapped watersheds: no grid region
  return { mw, wue, basis: 'estimated', directGalYr, indirectGalYr, ...distribute(directGalYr, ws) };
}

export const peak = (arr: Monthly) => {
  let best = -1, idx = -1;
  arr.forEach((v, i) => { if (v != null && v > best) { best = v; idx = i; } });
  return { value: best, month: idx };
};
