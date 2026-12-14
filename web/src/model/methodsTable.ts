import type { Dataset } from '../data/types';
import { rateSource } from '../content/links';
import { cityState, ownerName } from '../util/place';
import { waterFor, peak, isUpperBound, MONTHS, DEFAULT_SCENARIO } from './water';

/** One site's calculation, in the order it is done, for the sites on the map (operating sites, current power). Every water value comes from waterFor(), the map's own model. */
export interface MethodsRow {
  id: string; site: string; place: string; operator: string;
  mw: number; cooling: string; level: 1 | 2 | 3 | 4; basis: 'Reported' | 'Stated' | 'Estimated';
  rate: number; rateFrom: { name: string; url: string }; upperBound: boolean;
  directMgd: number; watershed: string; huc8: string; peakPct: number | null; peakMonth: number; // 0 = Jan; -1 = none
  grid: string; gridCode: string; gridFactor: number; indirectMgd: number;
}
export const LEVEL_NAME: Record<number, string> = { 1: 'Operator’s figure', 2: 'Operator’s rate', 3: 'Published rate', 4: 'US average' };

export function methodsRows(ds: Dataset): MethodsRow[] {
  return ds.sites.filter(s => s.p.mw_current > 0).map(s => {
    const p = s.p, r = waterFor(s, DEFAULT_SCENARIO, ds), pk = peak(r.pct), ws = ds.wsByHuc8.get(p.huc8);
    return {
      id: p.id, site: p.name, place: cityState(p) ?? '', operator: ownerName(p.owner),
      mw: r.mw, cooling: p.cooling_label, level: p.evidence_tier,
      basis: r.basis === 'reported' ? (p.verified_kind === 'statement' ? 'Stated' : 'Reported') : 'Estimated',
      rate: r.wue, rateFrom: rateSource(p), upperBound: isUpperBound(s, 'default'),
      directMgd: r.directGalYr / 365e6, watershed: ws?.outlet_name ?? '', huc8: p.huc8, peakPct: pk.value > 0 ? pk.value : null, peakMonth: pk.value > 0 ? pk.month : -1,
      grid: p.ba_name, gridCode: p.ba, gridFactor: p.ba_factor_l_per_kwh, indirectMgd: r.indirectGalYr / 365e6,
    };
  });
}
export const methodsTotals = (rows: MethodsRow[]) =>
  rows.reduce((t, r) => ({ mw: t.mw + r.mw, directMgd: t.directMgd + r.directMgd, indirectMgd: t.indirectMgd + r.indirectMgd }), { mw: 0, directMgd: 0, indirectMgd: 0 });

export type SortKey = 'site' | 'operator' | 'mw' | 'cooling' | 'level' | 'basis' | 'rate' | 'directMgd' | 'watershed' | 'peakPct' | 'grid' | 'gridFactor' | 'indirectMgd';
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

export function methodsCsv(rows: MethodsRow[]): string {
  const head = ['site', 'place', 'operator', 'it_power_mw', 'cooling', 'evidence_level', 'evidence_name', 'basis', 'water_rate_l_per_kwh', 'water_rate_source', 'water_rate_source_url',
    'direct_onsite_mgd', 'watershed', 'huc8', 'peak_pct_of_typical_flow', 'peak_month', 'grid', 'grid_code', 'grid_factor_l_per_kwh', 'indirect_offsite_mgd', 'note'];
  const t = methodsTotals(rows);
  const body: (string | number)[][] = rows.map(r => [r.site, r.place, r.operator, r.mw, r.cooling, r.level, LEVEL_NAME[r.level], r.basis, r.rate, r.rateFrom.name, r.rateFrom.url,
    +r.directMgd.toFixed(6), r.watershed, r.huc8, r.peakPct == null ? '' : +r.peakPct.toFixed(6), r.peakMonth >= 0 ? MONTHS[r.peakMonth] : '', r.grid, r.gridCode, r.gridFactor, +r.indirectMgd.toFixed(6), r.upperBound ? 'direct water is an upper bound' : '']);
  body.push(['TOTAL', '', '', +t.mw.toFixed(1), '', '', '', '', '', '', '', +t.directMgd.toFixed(6), '', '', '', '', '', '', '', +t.indirectMgd.toFixed(6), '']);
  return '﻿' + [head, ...body].map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n'); // BOM so Excel reads the accents
}
