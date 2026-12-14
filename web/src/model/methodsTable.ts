import type { Dataset, SiteProps } from '../data/types';
import { EPOCH, HIFLD_GRIDS, HIFLD_UTILITIES, USGS, WATERSHED_NAMES, WATERSHEDS, WATER_IMPACT, rateSource } from '../content/links';
import { cityState, ownerName } from '../util/place';
import { waterFor, peak, isUpperBound, MONTHS, DEFAULT_SCENARIO } from './water';

/** One site's calculation, in the order it is done, for the sites on the map (operating sites, current power). Every water value comes from waterFor(), the map's own model. */
export interface MethodsRow {
  id: string; site: string; place: string; operator: string;
  mw: number; cooling: string; level: string; basis: 'Reported' | 'Stated' | 'Estimated';
  rate: number; rateFrom: { name: string; url: string }; upperBound: boolean;
  directMgd: number; watershed: string; outlet: string; huc8: string; peakPct: number | null; peakMonth: number; // 0 = Jan; -1 = none
  grid: string; gridCode: string; gridFactor: number; indirectMgd: number;
}
/** Evidence levels, named once for the list at the top of the page, the table and the CSV. Level 1 follows the map's two badges. */
export const LEVEL_LABEL = { reported: '1. Verified, reported', stated: '1. Verified, stated', operatorRate: '2. Operator’s rate', publishedRate: '3. Published rate', usAverage: '4. US average' } as const;
const levelLabel = (p: SiteProps) => p.verified_kind === 'reported' ? LEVEL_LABEL.reported : p.verified_kind === 'statement' ? LEVEL_LABEL.stated : p.evidence_tier === 2 ? LEVEL_LABEL.operatorRate : p.evidence_tier === 3 ? LEVEL_LABEL.publishedRate : LEVEL_LABEL.usAverage;

export function methodsRows(ds: Dataset): MethodsRow[] {
  return ds.sites.filter(s => s.p.mw_current > 0).map(s => {
    const p = s.p, r = waterFor(s, DEFAULT_SCENARIO, ds), pk = peak(r.pct), ws = ds.wsByHuc8.get(p.huc8);
    return {
      id: p.id, site: p.name, place: cityState(p) ?? '', operator: ownerName(p.owner),
      mw: r.mw, cooling: p.cooling_label, level: levelLabel(p),
      basis: r.basis === 'reported' ? (p.verified_kind === 'statement' ? 'Stated' : 'Reported') : 'Estimated',
      rate: r.wue, rateFrom: rateSource(p), upperBound: isUpperBound(s, 'default'),
      directMgd: r.directGalYr / 365e6, watershed: p.huc8_name, outlet: ws?.outlet_name ?? '', huc8: p.huc8, peakPct: pk.value > 0 ? pk.value : null, peakMonth: pk.value > 0 ? pk.month : -1,
      grid: p.ba_name, gridCode: p.ba, gridFactor: p.ba_factor_l_per_kwh, indirectMgd: r.indirectGalYr / 365e6,
    };
  });
}
export const methodsTotals = (rows: MethodsRow[]) =>
  rows.reduce((t, r) => ({ mw: t.mw + r.mw, directMgd: t.directMgd + r.directMgd, indirectMgd: t.indirectMgd + r.indirectMgd }), { mw: 0, directMgd: 0, indirectMgd: 0 });

export type SortKey = 'site' | 'operator' | 'mw' | 'cooling' | 'level' | 'basis' | 'rate' | 'directMgd' | 'watershed' | 'peakPct' | 'grid' | 'gridFactor' | 'indirectMgd';
/** The numbered steps of "The calculation", as plain text for the column tooltips and the CSV. */
export const STEPS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'IT kWh = IT power (MW) × 1,000 × 8,760 hours × 0.5 utilization',
  2: 'Direct gallons = IT kWh (step 1) × water rate ÷ 3.785. For verified sites, the operator’s own figure instead',
  3: '% of typical flow = direct gallons (step 2) ÷ median monthly flow at the watershed’s outlet, in the month when that share is highest',
  4: 'Indirect gallons = IT kWh (step 1) × 1.4 PUE × grid factor ÷ 3.785',
  5: 'Stress with the site = typical stress + direct gallons (step 2) ÷ median monthly flow, up to 1',
};
/** Where each column comes from: a linked source, a calculation step, or a note. Shown under the column's name and in the CSV. */
export type ColumnOrigin = { links: { name: string; url: string }[] } | { step: 2 | 3 | 4 } | { note: string };
export const COLUMN_ORIGIN: Record<SortKey, ColumnOrigin> = {
  site: { links: [{ name: 'Epoch AI', url: EPOCH }] },
  operator: { links: [{ name: 'Epoch AI', url: EPOCH }] },
  mw: { links: [{ name: 'Epoch AI', url: EPOCH }] },
  cooling: { note: 'evidence in each site’s panel' },
  level: { note: 'defined above' },
  basis: { note: 'defined above' },
  rate: { note: 'source in each row' },
  directMgd: { step: 2 },
  watershed: { links: [{ name: 'USGS boundaries', url: WATERSHEDS }, { name: 'USGS streamflow', url: USGS }] },
  peakPct: { step: 3 },
  grid: { links: [{ name: 'HIFLD grids', url: HIFLD_GRIDS }, { name: 'HIFLD utilities', url: HIFLD_UTILITIES }] },
  gridFactor: { links: [{ name: 'Siddik 2024', url: WATER_IMPACT }] },
  indirectMgd: { step: 4 },
};
/** One column's origin in words, for the CSV's second header row. */
const originText = (key: SortKey): string => {
  const o = COLUMN_ORIGIN[key];
  return 'links' in o ? o.links.map(l => `Source: ${l.name}, ${l.url}`).join('; ') : 'step' in o ? `Calculated, step ${o.step}: ${STEPS[o.step]}` : `Note: ${o.note}`;
};

/** Blanks always last, ties by site name. */
export function sortRows(rows: MethodsRow[], key: SortKey, dir: 1 | -1): MethodsRow[] {
  const blank = (v: unknown) => v == null || v === '';
  return rows.slice().sort((a, b) => {
    const x = a[key], y = b[key];
    if (blank(x) || blank(y)) return blank(x) && blank(y) ? a.site.localeCompare(b.site) : blank(x) ? 1 : -1;
    const c = typeof x === 'number' ? x - (y as number) : String(x).localeCompare(String(y));
    return c ? c * dir : a.site.localeCompare(b.site);
  });
}

export function methodsCsv(rows: MethodsRow[], filtered = false): string {
  const head = ['site', 'place', 'operator', 'it_power_mw', 'cooling', 'evidence_level', 'evidence_name', 'basis', 'water_rate_l_per_kwh', 'water_rate_source', 'water_rate_source_url',
    'direct_onsite_mgd', 'watershed', 'watershed_outlet', 'huc8', 'peak_onsite_pct_of_typical_flow', 'peak_month', 'grid', 'grid_code', 'grid_factor_l_per_kwh', 'indirect_offsite_mgd', 'note'];
  // second header row: where each column comes from
  const origin = [originText('site'), 'Source: address in Epoch AI', originText('operator'), originText('mw'), 'Note: evidence in each site’s panel on the map', 'Note: 1 is the strongest evidence; see Evidence levels on the Methods and sources page', 'Note: name of the evidence level',
    'Note: reported or stated by the operator, or our estimate', 'Note: source in the next two columns', 'Note: where the rate comes from', 'Note: link to that source', originText('directMgd'), `Source: USGS watershed names (HUC8), ${WATERSHED_NAMES}`, 'Source: USGS boundaries, name of the small watershed (HUC12) at the outlet, where flow is measured', originText('watershed'), originText('peakPct'), originText('peakPct'),
    originText('grid'), originText('grid'), originText('gridFactor'), originText('indirectMgd'), 'Note: anything to know about this row'];
  const t = methodsTotals(rows);
  const body: (string | number)[][] = rows.map(r => [r.site, r.place, r.operator, r.mw, r.cooling, r.level[0], r.level.slice(3), r.basis, r.rate, r.rateFrom.name, r.rateFrom.url,
    +r.directMgd.toFixed(6), r.watershed, r.outlet, r.huc8, r.peakPct == null ? '' : +r.peakPct.toFixed(6), r.peakMonth >= 0 ? MONTHS[r.peakMonth] : '', r.grid, r.gridCode, r.gridFactor, +r.indirectMgd.toFixed(6), r.upperBound ? 'direct water is an upper bound' : '']);
  body.push([filtered ? 'TOTAL, FILTERED' : 'TOTAL', '', '', +t.mw.toFixed(1), '', '', '', '', '', '', '', +t.directMgd.toFixed(6), '', '', '', '', '', '', '', '', +t.indirectMgd.toFixed(6), '']);
  return '﻿' + [head, origin, ...body].map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n'); // BOM so Excel reads the accents
}
