import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDataset } from '../data/load';
import { SOURCE_BY_URL } from './methodsFilter';
import { DEFAULTS } from '../state/url';
import { allResults, isShown, scenarioOf, totals } from './analysis';
import { LEVEL_LABEL, STEPS, siteRows, sitesCsv } from './sitesCsv';

const P = resolve(__dirname, '../../../data/processed');
const rd = (f: string) => JSON.parse(readFileSync(resolve(P, f), 'utf8'));
const ds = buildDataset({ sitesFc: rd('data_centers.geojson'), watersheds: rd('watersheds.geojson'), constants: rd('constants.json'), yearly: rd('yearly_power.json'), gridMix: rd('ba_fuel_mix.json'), climate: null });
const rows = siteRows(ds); const c = ds.constants;
// the file as someone would open it
const [head, origin, ...body] = sitesCsv(ds).replace('﻿', '').split('\r\n').map(l => l.match(/"(?:[^"]|"")*"/g)!.map(v => v.slice(1, -1).replace(/""/g, '"')));
const sites = body.slice(0, -1), total = body[body.length - 1]; const col = (name: string) => { const i = head.indexOf(name); expect(i, name).toBeGreaterThanOrEqual(0); return i; };
const sum = (name: string) => sites.reduce((a, r) => a + +r[col(name)], 0);

describe('all-sites CSV', () => {
  it('sums to the overview panel’s totals', () => {
    const results = allResults(ds, scenarioOf(DEFAULTS));
    const o = totals(ds.sites.filter(s => isShown(s, results.get(s.p.id)!, DEFAULTS)), results); // exactly what the overview sums
    for (const [name, want] of [['on_site_water_mgd', o.direct / 365e6], ['off_site_water_mgd', o.indirect / 365e6]] as const) { expect(sum(name)).toBeCloseTo(want, 3); expect(+total[col(name)]).toBeCloseTo(want, 3); }
    expect(+total[col('it_power_mw')]).toBeCloseTo(sum('it_power_mw'), 3);
  });
  it('has every site on the map once, and every row the same columns', () => {
    const operating = ds.sites.filter(s => s.p.mw_current > 0).map(s => s.p.name).sort();
    expect(sites.map(r => r[0]).sort()).toEqual(operating); expect(sites.length).toBe(61); expect(total[0]).toBe('TOTAL');
    for (const r of [origin, ...body]) expect(r.length).toBe(head.length);
  });
  it('has the inputs and results asked for, filled in for every site', () => {
    for (const name of ['site', 'operator', 'status', 'it_power_mw', 'cooling_type', 'evidence_level', 'water_rate_l_per_kwh', 'on_site_water_mgd', 'watershed', 'grid_region', 'grid_factor_l_per_kwh', 'off_site_water_mgd'])
      for (const r of sites) expect(r[col(name)], `${r[0]} ${name}`).not.toBe('');
    for (const r of sites) { const used = +r[col('on_site_water_mgd')] > 0; expect(r[col('peak_on_site_pct_of_typical_flow')] !== '', r[0]).toBe(used); expect(r[col('peak_month')] !== '', r[0]).toBe(used); }
  });
  it('every column says where it comes from, and every link is in the sources list', () => {
    for (const o of origin) { expect(o).toMatch(/^(Source|Calculated|Note): /); for (const u of o.match(/https?:\/\/[^\s;]+/g) ?? []) expect(SOURCE_BY_URL.has(u), u).toBe(true); }
    for (const r of rows) expect(SOURCE_BY_URL.has(r.rateFrom.url), `${r.p.id} ${r.rateFrom.url}`).toBe(true);
  });
  it('estimated rows multiply across, with the constants the notes state', () => {
    for (const r of rows) {
      const kwhYr = r.mw * 1000 * 8760 * c.utilization;
      if (r.basis === 'Estimated') expect(kwhYr * r.rate / c.liters_per_gallon / 365e6).toBeCloseTo(r.directMgd, 9);
      expect(kwhYr * c.pue * r.p.ba_factor_l_per_kwh / c.liters_per_gallon / 365e6).toBeCloseTo(r.indirectMgd, 9);
      expect(r.directMgd).toBeCloseTo(r.p.shown_gal_yr / 365e6, 5);
    }
    for (const s of [STEPS.direct, STEPS.indirect]) { expect(s).toContain(`${c.utilization} utilization`); expect(s).toContain(c.liters_per_gallon.toFixed(3)); } expect(STEPS.indirect).toContain(`${c.pue} PUE`);
  });
  it('evidence levels split like the map’s badges', () => {
    const n = (l: string) => rows.filter(r => r.level === l).length;
    expect([n(LEVEL_LABEL.reported), n(LEVEL_LABEL.stated), n(LEVEL_LABEL.operatorRate), n(LEVEL_LABEL.publishedRate)]).toEqual([10, 14, 19, 18]);
    for (const r of rows) { expect(r.level[0]).toBe(String(r.p.evidence_tier)); expect(r.level === LEVEL_LABEL.stated).toBe(r.basis === 'Stated'); expect(r.level === LEVEL_LABEL.reported).toBe(r.basis === 'Reported'); }
  });
});
