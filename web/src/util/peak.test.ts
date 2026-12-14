import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDataset } from '../data/load';
import { waterFor, DEFAULT_SCENARIO } from '../model/water';
import { peakText } from './peak';

const P = resolve(__dirname, '../../../data/processed');
const rd = (f: string) => JSON.parse(readFileSync(resolve(P, f), 'utf8'));
const ds = buildDataset({ sitesFc: rd('data_centers.geojson'), watersheds: rd('watersheds.geojson'),
  constants: rd('constants.json'), yearly: rd('yearly_power.json'), gridMix: rd('ba_fuel_mix.json'), climate: null });

describe('peak share and month as shown', () => {
  it('zero water shows a dash and no month, never "0% Jan"', () => {
    expect(peakText(Array(12).fill(0))).toEqual({ share: '–', month: '' });
    const zero = ds.sites.filter(s => s.p.mw_current > 0 && waterFor(s, DEFAULT_SCENARIO, ds).directGalYr === 0);
    expect(zero.map(s => s.p.id)).toContain('colossus_2');
    expect(zero.length).toBe(9);
    for (const s of zero) expect(peakText(waterFor(s, DEFAULT_SCENARIO, ds).pct)).toEqual({ share: '–', month: '' });
  });
  it('sites that use water keep their share and month; no streamflow data shows n/a', () => {
    expect(peakText(waterFor(ds.siteById.get('colossus_1')!, DEFAULT_SCENARIO, ds).pct)).toEqual({ share: '0.83%', month: 'Sep' });
    expect(peakText(Array(12).fill(null))).toEqual({ share: 'n/a', month: '' });
  });
});

describe('wording for shares of 100% or more', async () => {
  const { oneIn, timesFlow } = await import('./format');
  it('below 100% reads "1 in N"; from 100% it reads "N times"', () => {
    expect(oneIn(0.8)).toBe('130');
    expect(timesFlow(799.9)).toBe('8.0'); expect(timesFlow(100)).toBe('1.0');
  });
});
