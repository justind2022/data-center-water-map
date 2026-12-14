import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDataset } from '../data/load';
import { directOnlyNote } from '../content/labels';
import { allResults, indirectTimesDirect, shareCounts } from './analysis';
import { DEFAULT_SCENARIO, isUpperBound } from './water';

const P = resolve(__dirname, '../../../data/processed');
const rd = (f: string) => JSON.parse(readFileSync(resolve(P, f), 'utf8'));
const fc = rd('data_centers.geojson');
const ds = buildDataset({ sitesFc: fc, watersheds: rd('watersheds.geojson'),
  constants: rd('constants.json'), yearly: rd('yearly_power.json'), gridMix: rd('ba_fuel_mix.json'), climate: null });

describe('overview counts of direct water use as a % of typical flow', () => {
  it('61 operating sites split 1 / 12 / 19 / 29 across the ranges, matching the processed file', () => {
    const counts = shareCounts(ds.sites, allResults(ds, DEFAULT_SCENARIO));
    expect(counts.map(c => [c.label, c.n])).toEqual([['1% or more', 1], ['0.1% to 1%', 12], ['0.01% to 0.1%', 19], ['Under 0.01%', 29]]);
    expect(counts.reduce((a, c) => a + c.n, 0)).toBe(61); // every site once
    type P = { mw_current: number; pct_flow_shown: (number | null)[] | null };
    const operating = fc.features.map((f: { properties: P }) => f.properties).filter((p: P) => p.mw_current > 0) as P[];
    expect(operating.length).toBe(61);
    for (const c of counts) expect(operating.filter(p => { const top = Math.max(...(p.pct_flow_shown ?? []).map(v => v ?? -1)); return top >= c.min && top < c.max; }).length).toBe(c.n);
  });
  it('planned sites never count, even at planned power', () => {
    const planned = allResults(ds, { ...DEFAULT_SCENARIO, cooling: 'evap', power: 'planned' });
    expect(shareCounts(ds.sites.filter(s => s.p.mw_current === 0), planned).every(c => c.n === 0)).toBe(true);
  });
  it('Goodyear is an upper bound in its own cooling only', () => {
    const g = ds.siteById.get('microsoft_goodyear')!;
    expect(isUpperBound(g, 'default')).toBe(true); expect(isUpperBound(g, 'dry')).toBe(false);
    expect(ds.sites.filter(s => isUpperBound(s, 'default'))).toEqual([g]);
  });
  it('the note’s multiple is today’s indirect ÷ direct total', () => {
    const sum = (k: string) => fc.features.reduce((a: number, f: { properties: Record<string, number> }) => a + f.properties[k], 0);
    const x = sum('indirect_gal_yr_current') / sum('shown_gal_yr');
    expect(indirectTimesDirect(ds)).toBeCloseTo(x, 3);
    expect(directOnlyNote(indirectTimesDirect(ds))).toContain(`about ${x.toFixed(1)} times as much`);
  });
});
