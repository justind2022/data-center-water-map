import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDataset } from '../data/load';
import { waterFor, DEFAULT_SCENARIO, peak } from './water';
import { dropResult } from './analysis';

const P = resolve(__dirname, '../../../data/processed');
const rd = (f: string) => JSON.parse(readFileSync(resolve(P, f), 'utf8'));
const ds = buildDataset({ sitesFc: rd('data_centers.geojson'), watersheds: rd('watersheds.geojson'), constants: rd('constants.json'), gridMix: rd('ba_fuel_mix.json') });

describe('default view shows reported shares for verified sites', () => {
  it('pct equals pct_flow_reported', () => {
    for (const s of ds.sites.filter(x => x.p.verified)) {
      const r = waterFor(s, DEFAULT_SCENARIO, ds);
      s.p.pct_flow_reported!.forEach((v, m) => { if (v != null) expect(r.pct[m]).toBeCloseTo(v, 3); });
    }
  });
});

describe('review fixes', () => {
  it('a drop in a watershed with no flow data yields n/a, not a sentinel', async () => {
    const { pct, sui } = await import('../util/format');
    const f = ds.watersheds.features.find(x => !x.properties.median_flow_gal.some(v => v))!;
    const r = dropResult(ds, { id: 'x', lat: 0, lon: 0, mw: 500, cool: 'evap' }, f.properties);
    expect(peak(r.pct).value).toBe(-1);
    expect(pct(peak(r.pct).value)).toBe('n/a');
    expect(sui(peak(r.newSui).value)).toBe('n/a');
  });
  it('stress colour bins are equal sixths', async () => {
    const { stressColor, STRESS_RAMP } = await import('./colors');
    expect(stressColor(0)).toBe(STRESS_RAMP[0]);
    expect(stressColor(0.05)).toBe(STRESS_RAMP[1]);
    expect(stressColor(0.3)).toBe(STRESS_RAMP[2]);
    expect(stressColor(0.5)).toBe(STRESS_RAMP[3]);
    expect(stressColor(0.84)).toBe(STRESS_RAMP[6]);
    expect(stressColor(1)).toBe(STRESS_RAMP[6]);
  });
  it('Colossus 1 report year is 2026 (SpaceX page), Google sites 2025', () => {
    expect(ds.siteById.get('colossus_1')!.p.reported_year).toBe(2026);
    expect(ds.siteById.get('google_new_albany')!.p.reported_year).toBe(2025);
  });
});

describe('data center share of flow by watershed', async () => {
  const { dcShareByHuc8 } = await import('./analysis');
  it('a watershed with one site matches that site’s own share; sites in one watershed add up', () => {
    const operating = ds.sites.filter(s => s.p.mw_current > 0);
    const res = new Map(operating.map(s => [s.p.id, waterFor(s, DEFAULT_SCENARIO, ds)]));
    const imp = dcShareByHuc8(ds, operating, res);
    const byHuc = new Map<string, typeof operating>();
    operating.forEach(s => byHuc.set(s.p.huc8, [...(byHuc.get(s.p.huc8) ?? []), s]));
    for (const [h, ss] of byHuc) for (let m = 0; m < 12; m++) {
      const sum = ss.reduce((a, s) => a + (res.get(s.p.id)!.pct[m] ?? 0), 0);
      expect(imp.get(h)!.pct[m]).toBeCloseTo(sum, 9);
    }
    expect(byHuc.size).toBe(imp.size);
  });
});

describe('placing preview matches the drop panel', async () => {
  const { sitingShares } = await import('./analysis');
  it('the share shown for a watershed in a month equals the dropped site’s share that month', () => {
    const f = ds.watersheds.features.find(x => x.properties.huc8 === '12060102')!;
    const shares = sitingShares(ds, 500, 'evap');
    const r = dropResult(ds, { id: 'x', lat: 32.45, lon: -99.73, mw: 500, cool: 'evap' }, f.properties);
    for (let m = 0; m < 12; m++) expect(shares.get('12060102')![m]).toBeCloseTo(r.pct[m]!, 9);
  });
});
