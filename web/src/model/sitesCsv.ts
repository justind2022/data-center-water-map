import type { Dataset, SiteProps } from '../data/types';
import { EPOCH, HIFLD_GRIDS, HIFLD_UTILITIES, USGS, WATERSHED_NAMES, WATERSHEDS, WATER_IMPACT, rateSource } from '../content/links';
import { cityState, ownerName } from '../util/place';
import { waterFor, peak, isUpperBound, MONTHS, DEFAULT_SCENARIO } from './water';

/** Evidence levels, named once for the Methods page and the CSV. Level 1 follows the map's two badges. */
export const LEVEL_LABEL = { reported: '1. Verified, reported', stated: '1. Verified, stated', operatorRate: '2. Operator’s rate', publishedRate: '3. Published rate', usAverage: '4. US average' } as const;
const levelLabel = (p: SiteProps) => p.verified_kind === 'reported' ? LEVEL_LABEL.reported : p.verified_kind === 'statement' ? LEVEL_LABEL.stated : p.evidence_tier === 2 ? LEVEL_LABEL.operatorRate : p.evidence_tier === 3 ? LEVEL_LABEL.publishedRate : LEVEL_LABEL.usAverage;

/** One site's inputs and results, for the sites on the map (operating, current power). Every water value comes from waterFor(), the map's own model. */
export function siteRows(ds: Dataset) {
  return ds.sites.filter(s => s.p.mw_current > 0).map(s => {
    const p = s.p, r = waterFor(s, DEFAULT_SCENARIO, ds), pk = peak(r.pct);
    return { p, mw: r.mw, level: levelLabel(p), rate: r.wue, rateFrom: rateSource(p), upperBound: isUpperBound(s, 'default'),
      basis: r.basis !== 'reported' ? 'Estimated' : p.verified_kind === 'statement' ? 'Stated' : 'Reported',
      directMgd: r.directGalYr / 365e6, indirectMgd: r.indirectGalYr / 365e6, peakPct: pk.value > 0 ? pk.value : null, peakMonth: pk.value > 0 ? MONTHS[pk.month] : '',
      outlet: ds.wsByHuc8.get(p.huc8)?.outlet_name ?? '' };
  }).sort((a, b) => b.directMgd - a.directMgd || a.p.name.localeCompare(b.p.name));
}
type Row = ReturnType<typeof siteRows>[number];

/** The calculation in words, with the model's own constants, for the CSV. */
export const STEPS = {
  direct: 'Calculated: IT power (MW) × 1,000 × 8,760 hours × 0.5 utilization × water rate ÷ 3.785. For verified sites, the operator’s own figure instead',
  share: 'Calculated: on-site gallons ÷ median monthly flow at the watershed’s outlet, in the month when that share is highest',
  indirect: 'Calculated: IT power (MW) × 1,000 × 8,760 hours × 0.5 utilization × 1.4 PUE × grid factor ÷ 3.785',
};
/** Each column: name, where it comes from (the CSV's second row), value, and whether it has a total. */
const COLUMNS: [string, string, (r: Row) => string | number, 'sum'?][] = [
  ['site', `Source: Epoch AI, ${EPOCH}`, r => r.p.name],
  ['place', 'Source: address in Epoch AI', r => cityState(r.p) ?? ''],
  ['operator', `Source: Epoch AI, ${EPOCH}`, r => ownerName(r.p.owner)],
  ['status', 'Source: operating as of December 2026, from Epoch AI', () => 'Operating'],
  ['it_power_mw', `Source: Epoch AI, ${EPOCH}`, r => r.mw, 'sum'],
  ['cooling_type', 'Note: evidence in each site’s panel on the map', r => r.p.cooling_label],
  ['evidence_level', 'Note: 1 is the strongest evidence: 1 = the operator’s own figure (reported or stated), 2 = a rate from the operator’s reports, 3 = a published rate for this kind of cooling', r => r.level],
  ['basis', 'Note: reported or stated by the operator, or our estimate', r => r.basis],
  ['water_rate_l_per_kwh', 'Note: source in the next two columns. At level 1 the rate is worked back from the operator’s figure, using the power running at the time', r => r.rate],
  ['water_rate_source', 'Note: where the rate comes from', r => r.rateFrom.name],
  ['water_rate_source_url', 'Note: link to that source', r => r.rateFrom.url],
  ['on_site_water_mgd', STEPS.direct, r => +r.directMgd.toFixed(6), 'sum'],
  ['watershed', `Source: USGS watershed names (HUC8), ${WATERSHED_NAMES}`, r => r.p.huc8_name],
  ['watershed_huc8', `Source: USGS boundaries, ${WATERSHEDS}`, r => r.p.huc8],
  ['watershed_outlet', `Source: name of the small watershed (HUC12) at the outlet, where flow is measured; USGS streamflow, ${USGS}`, r => r.outlet],
  ['peak_on_site_pct_of_typical_flow', STEPS.share, r => (r.peakPct == null ? '' : +r.peakPct.toFixed(6))],
  ['peak_month', STEPS.share, r => r.peakMonth],
  ['grid_region', `Source: HIFLD grids, ${HIFLD_GRIDS}; HIFLD utilities, ${HIFLD_UTILITIES}`, r => r.p.ba_name],
  ['grid_factor_l_per_kwh', `Source: Siddik 2024, ${WATER_IMPACT}`, r => r.p.ba_factor_l_per_kwh],
  ['off_site_water_mgd', STEPS.indirect, r => +r.indirectMgd.toFixed(6), 'sum'],
  ['note', 'Note: anything to know about this row', r => (r.upperBound ? 'on-site water is an upper bound' : '')],
];

/** Two header rows (names, then where each column comes from), one row per site, then the total. */
export function sitesCsv(ds: Dataset): string {
  const rows = siteRows(ds);
  const total = COLUMNS.map(([, , value, sum], i) => (i === 0 ? 'TOTAL' : sum ? +rows.reduce((a, r) => a + (value(r) as number), 0).toFixed(4) : ''));
  const lines = [COLUMNS.map(c => c[0]), COLUMNS.map(c => c[1]), ...rows.map(r => COLUMNS.map(c => c[2](r))), total];
  return '﻿' + lines.map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n'); // BOM so Excel reads the accents
}
