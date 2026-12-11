import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDataset } from '../data/load';
import { waterFor, dropWater, type Scenario, DEFAULT_SCENARIO } from './water';
import { GRID_BREAKS, GRID_RAMP, gridClass, gridColor } from './colors';

const P = resolve(__dirname, '../../../data');
const rd = (f: string) => JSON.parse(readFileSync(resolve(P, 'processed', f), 'utf8'));
const ds = buildDataset({ sitesFc: rd('data_centers.geojson'), watersheds: rd('watersheds.geojson'), constants: rd('constants.json'),
  yearly: rd('yearly_power.json'), climate: null, gridMix: rd('ba_fuel_mix.json') });
/** Reference CSVs: values are quoted only in ba_name and source, so read the plain columns by position from each end. */
const csv = (f: string) => readFileSync(resolve(P, 'reference', f), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map(v => v.replace(/,$/, '').replace(/^"|"$/g, '')));
const factor = new Map(csv('ba_water_factors.csv').map(r => [r[0], Number(r[2])]));
const huc8Ba = new Map(csv('huc8_balancing_authority.csv').map(r => [r[0], r[1]]));

describe('grid fuel mix', () => {
  const { fuel_groups, grids } = ds.gridMix; const hydro = fuel_groups.indexOf('hydro');
  it('covers every grid with a factor; each bar sums to 100%; hydro uses no water; nothing negative', () => {
    expect(new Set(Object.keys(grids))).toEqual(new Set(factor.keys()));
    for (const [ba, g] of Object.entries(grids)) {
      expect(g.l_per_kwh).toBe(factor.get(ba));
      for (const bar of [g.power, g.water]) {
        expect(bar).toHaveLength(6);
        expect(bar.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
        expect(Math.min(...bar)).toBeGreaterThanOrEqual(0);
      }
      expect(g.water[hydro]).toBe(0);
    }
  });
  it('the app file matches data/reference/ba_fuel_mix.csv', () => {
    const rows = csv('ba_fuel_mix.csv'); expect(rows).toHaveLength(factor.size * 6);
    for (const r of rows) { const i = fuel_groups.indexOf(r[2] as never); expect(grids[r[0]].power[i]).toBe(Number(r[3])); expect(grids[r[0]].water[i]).toBe(Number(r[4])); }
  });
  it('every site has its exact-location grid; every watershed, so every dropped site, has its lookup grid and mix', () => {
    for (const s of ds.sites) expect(grids[s.p.ba].l_per_kwh).toBeCloseTo(s.p.ba_factor_l_per_kwh, 9);
    for (const f of ds.watersheds.features) {
      const p = f.properties; expect(p.ba).toBe(huc8Ba.get(p.huc8)); expect(grids[p.ba]).toBeDefined(); expect(grids[p.ba].l_per_kwh).toBe(p.ba_factor_l_per_kwh);
    }
    const nc = ds.siteById.get('anthropic_amazon_new_carlisle')!; // site and watershed differ here
    expect(nc.p.ba).toBe('PJM'); expect(ds.wsByHuc8.get(nc.p.huc8)!.ba).toBe('MISO');
  });
});

describe('grid water factor layer', () => {
  it('a watershed is colored by its own grid’s factor', () => {
    const abilene = ds.wsByHuc8.get('12060102')!; expect(abilene.ba).toBe('ERCO'); // 0.73: second class
    expect(gridColor(abilene.ba_factor_l_per_kwh)).toBe(GRID_RAMP[1]);
    for (const f of ds.watersheds.features) expect(gridColor(f.properties.ba_factor_l_per_kwh)).toBe(gridColor(factor.get(huc8Ba.get(f.properties.huc8)!)!));
  });
  it('classes split at the breaks, which fall in gaps between the grids on the map', () => {
    expect([0, 0.39, 0.4, 0.79, 0.8, 1.2, 1.79, 1.8].map(gridClass)).toEqual([0, 0, 1, 1, 2, 3, 3, 4]);
    expect(GRID_RAMP).toHaveLength(GRID_BREAKS.length + 1);
    const used = [...new Set(huc8Ba.values())].map(ba => factor.get(ba)!).sort((a, b) => a - b);
    const gaps = [[0.3733, 0.4675], [0.7918, 0.8359], [1.1366, 1.2984], [1.5699, 2.0133]]; // edges of the Jenks classes
    GRID_BREAKS.forEach((b, i) => { expect([Math.max(...used.filter(v => v < b)), Math.min(...used.filter(v => v >= b))]).toEqual(gaps[i]); });
  });
});

describe('grid features ignore scenarios and stay out of the watershed math', () => {
  it('no scenario changes the mix or factor; changing the mix or factor changes no share of flow or stress', () => {
    const before = JSON.stringify(ds.gridMix), props = JSON.stringify(ds.watersheds.features.map(f => f.properties));
    const all: Scenario[] = (['default', 'evidenced', 'dry', 'avg', 'evap'] as const).flatMap(cooling => (['current', 'planned', 'year'] as const).map(power => ({ ...DEFAULT_SCENARIO, cooling, power, year: 2028 })));
    const other = { ...ds, gridMix: { ...ds.gridMix, grids: {} } };
    for (const sc of all) for (const s of ds.sites) {
      const a = waterFor(s, sc, ds), b = waterFor({ ...s, p: { ...s.p, ba: 'X', ba_factor_l_per_kwh: 99 } }, sc, other);
      expect(b.pct).toEqual(a.pct); expect(b.newSui).toEqual(a.newSui); expect(b.directGalYr).toBe(a.directGalYr);
    }
    const ws = ds.wsByHuc8.get('12060102')!;
    const d = dropWater(500, 2.8, 0.5, ws, ds.constants, null), e = dropWater(500, 2.8, 0.5, { ...ws, ba_factor_l_per_kwh: 99 }, ds.constants, null);
    expect(e.pct).toEqual(d.pct); expect(e.newSui).toEqual(d.newSui);
    expect(JSON.stringify(ds.gridMix)).toBe(before); expect(JSON.stringify(ds.watersheds.features.map(f => f.properties))).toBe(props);
  });
});
