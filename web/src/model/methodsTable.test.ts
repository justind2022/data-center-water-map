import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDataset } from '../data/load';
import { DEFAULTS } from '../state/url';
import { allResults, isShown, scenarioOf, totals } from './analysis';
import { methodsCsv, methodsRows, methodsTotals, sortRows } from './methodsTable';

const P = resolve(__dirname, '../../../data/processed');
const rd = (f: string) => JSON.parse(readFileSync(resolve(P, f), 'utf8'));
const ds = buildDataset({ sitesFc: rd('data_centers.geojson'), watersheds: rd('watersheds.geojson'),
  constants: rd('constants.json'), yearly: rd('yearly_power.json'), gridMix: rd('ba_fuel_mix.json'), climate: null });
const rows = methodsRows(ds);

describe('Methods table', () => {
  it('totals equal the overview panel’s totals, direct and indirect', () => {
    const results = allResults(ds, scenarioOf(DEFAULTS));
    const overview = totals(ds.sites.filter(s => isShown(s, results.get(s.p.id)!, DEFAULTS)), results); // exactly what the overview sums
    const t = methodsTotals(rows);
    expect(t.directMgd).toBeCloseTo(overview.direct / 365e6, 9);
    expect(t.indirectMgd).toBeCloseTo(overview.indirect / 365e6, 9);
    expect(t.directMgd).toBeCloseTo(20.1, 1); expect(t.indirectMgd).toBeCloseTo(68.3, 1);
  });
  it('has one row per site on the map, each matching the processed file’s shown water', () => {
    expect(rows.length).toBe(61); expect(new Set(rows.map(r => r.id)).size).toBe(61);
    expect(rows.every(r => r.mw > 0)).toBe(true); // planned sites aren't on the map, so they aren't here
    for (const r of rows) expect(r.directMgd).toBeCloseTo(ds.siteById.get(r.id)!.p.shown_gal_yr / 365e6, 5);
  });
  it('every row has a linked rate source; estimated rows multiply across', () => {
    const c = ds.constants;
    for (const r of rows) {
      expect(r.rateFrom.url).toMatch(/^https:\/\//);
      if (r.basis === 'Estimated') expect(r.mw * 1000 * 8760 * c.utilization * r.rate / c.liters_per_gallon / 365e6).toBeCloseTo(r.directMgd, 9);
      expect(r.mw * 1000 * 8760 * c.utilization * c.pue * r.gridFactor / c.liters_per_gallon / 365e6).toBeCloseTo(r.indirectMgd, 9);
    }
  });
  it('sorts with blanks last, and the CSV has every site plus the total', () => {
    for (const dir of [1, -1] as const) { const s = sortRows(rows, 'peakPct', dir); const firstBlank = s.findIndex(r => r.peakPct === null); expect(s.slice(firstBlank).every(r => r.peakPct === null)).toBe(true); }
    expect(sortRows(rows, 'peakPct', -1)[0].site).toBe('Microsoft Goodyear');
    const lines = methodsCsv(rows).split('\r\n'); expect(lines.length).toBe(63); expect(lines[62]).toContain('"TOTAL"');
    const cols = lines[0].split(',').length; for (const l of lines) expect(l.match(/"(?:[^"]|"")*"/g)!.length).toBe(cols);
  });
});
