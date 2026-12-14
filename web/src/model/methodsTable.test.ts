import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDataset } from '../data/load';
import SOURCES from '../content/sources.json';
import { DEFAULTS } from '../state/url';
import { allResults, isShown, scenarioOf, totals } from './analysis';
import { COLUMN_ORIGIN, LEVEL_LABEL, STEPS, methodsCsv, methodsRows, methodsTotals, sortRows } from './methodsTable';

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
  it('sorts with blanks last, and the CSV has two header rows, every site and the total', () => {
    for (const dir of [1, -1] as const) { const s = sortRows(rows, 'peakPct', dir); const firstBlank = s.findIndex(r => r.peakPct === null); expect(s.slice(firstBlank).every(r => r.peakPct === null)).toBe(true); }
    expect(sortRows(rows, 'peakPct', -1)[0].site).toBe('Microsoft Goodyear');
    const lines = methodsCsv(rows).split('\r\n'); expect(lines.length).toBe(64); expect(lines[63]).toContain('"TOTAL"');
    const cols = lines[0].split(',').length; for (const l of lines) expect(l.match(/"(?:[^"]|"")*"/g)!.length).toBe(cols);
  });
  it('every column says where it comes from: a source in the sources list, a calculation step, or a note', () => {
    const list = new Set(SOURCES.entries.map(e => e.url));
    for (const [key, o] of Object.entries(COLUMN_ORIGIN)) {
      if ('links' in o) for (const l of o.links) expect(list.has(l.url), `${key}: ${l.url}`).toBe(true);
      else if ('step' in o) expect(STEPS[o.step]).toBeTruthy(); else expect(o.note).toBeTruthy();
    }
    expect([COLUMN_ORIGIN.directMgd, COLUMN_ORIGIN.peakPct, COLUMN_ORIGIN.indirectMgd]).toEqual([{ step: 2 }, { step: 3 }, { step: 4 }]);
    const origin = methodsCsv(rows).split('\r\n')[1].match(/"(?:[^"]|"")*"/g)!;
    for (const cell of origin) expect(cell).toMatch(/^"(Source|Calculated|Note)/);
  });
  it('the steps use the model’s own constants', () => {
    const c = ds.constants;
    expect(STEPS[1]).toContain(`${c.utilization} utilization`); expect(STEPS[2]).toContain(c.liters_per_gallon.toFixed(3));
    expect(STEPS[4]).toContain(`${c.pue} PUE`); expect(STEPS[4]).toContain(c.liters_per_gallon.toFixed(3));
  });
  it('evidence levels use the page’s names, split like the map’s badges', () => {
    const n = (l: string) => rows.filter(r => r.level === l).length;
    expect([n(LEVEL_LABEL.reported), n(LEVEL_LABEL.stated), n(LEVEL_LABEL.operatorRate), n(LEVEL_LABEL.publishedRate)]).toEqual([10, 14, 19, 18]);
    for (const r of rows) { const p = ds.siteById.get(r.id)!.p; expect(r.level[0]).toBe(String(p.evidence_tier)); expect(r.level === LEVEL_LABEL.stated).toBe(r.basis === 'Stated'); expect(r.level === LEVEL_LABEL.reported).toBe(r.basis === 'Reported'); }
  });
});
