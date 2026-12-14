import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDataset } from '../data/load';
import { waterFor, dropWater, peak, type Scenario, DEFAULT_SCENARIO } from './water';

const P = resolve(__dirname, '../../../data/processed');
const rd = (f: string) => JSON.parse(readFileSync(resolve(P, f), 'utf8'));
const ds = buildDataset({ sitesFc: rd('data_centers.geojson'), watersheds: rd('watersheds.geojson'),
  constants: rd('constants.json'), yearly: rd('yearly_power.json'), gridMix: rd('ba_fuel_mix.json'), climate: null });

const totalMgd = (sc: Scenario) => ds.sites.reduce((a, s) => a + waterFor(s, sc, ds).directGalYr, 0) / 365 / 1e6;
const indirectMgd = (sc: Scenario) => ds.sites.reduce((a, s) => a + waterFor(s, sc, ds).indirectGalYr, 0) / 365 / 1e6;
const sc = (o: Partial<Scenario>): Scenario => ({ ...DEFAULT_SCENARIO, ...o });

describe('methods-doc results table (million gal/day)', () => {
  it('default view: operator’s figure at 25 verified sites + estimates = 20.1', () => expect(totalMgd(sc({}))).toBeCloseTo(20.1, 1));
  it('verified sites alone = 7.5 (7.4 reported at 10 sites, 0.2 stated at 15)', () => {
    const v = ds.sites.filter(s => s.p.verified);
    expect(v.length).toBe(25);
    expect(v.filter(s => s.p.verified_kind === 'statement').length).toBe(15);
    expect(v.filter(s => s.p.verified_kind === 'statement').every(s => s.p.statement_quote && s.p.statement_url)).toBe(true);
    expect(v.reduce((a, s) => a + waterFor(s, sc({}), ds).directGalYr, 0) / 365 / 1e6).toBeCloseTo(7.54, 1);
  });
  it('each site’s own cooling, modeled: 24.2 current / 48.2 planned', () => {
    expect(totalMgd(sc({ cooling: 'evidenced' }))).toBeCloseTo(24.2, 1);
    expect(totalMgd(sc({ cooling: 'evidenced', power: 'planned' }))).toBeCloseTo(48.2, 1);
  });
  it('all dry: 8.5 / 21.9', () => {
    expect(totalMgd(sc({ cooling: 'dry' }))).toBeCloseTo(8.5, 0);
    expect(totalMgd(sc({ cooling: 'dry', power: 'planned' }))).toBeCloseTo(21.9, 0);
  });
  it('all US average: 15.3 / 39.4', () => {
    expect(totalMgd(sc({ cooling: 'avg' }))).toBeCloseTo(15.3, 0);
    expect(totalMgd(sc({ cooling: 'avg', power: 'planned' }))).toBeCloseTo(39.4, 0);
  });
  it('all evaporative: 118.9 / 306.6', () => {
    expect(totalMgd(sc({ cooling: 'evap' }))).toBeCloseTo(118.9, 0);
    expect(totalMgd(sc({ cooling: 'evap', power: 'planned' }))).toBeCloseTo(306.6, 0);
  });
  it('indirect water, regional grids without reservoirs: 68.3 current / 183.7 planned', () => {
    expect(indirectMgd(sc({}))).toBeCloseTo(68.3, 1);
    expect(indirectMgd(sc({ power: 'planned' }))).toBeCloseTo(183.7, 1);
  });
  it('indirect water follows power, not cooling, in every scenario', () => {
    for (const power of ['current', 'planned'] as const) for (const cooling of ['default', 'evidenced', 'dry', 'avg', 'evap'] as const)
      expect(indirectMgd(sc({ cooling, power }))).toBeCloseTo(indirectMgd(sc({ power })), 9);
    for (const s of ds.sites) {
      const r = waterFor(s, sc({ power: 'year', year: 2028 }), ds);
      expect(r.indirectGalYr).toBeCloseTo(r.mw * 1000 * 8760 * ds.constants.utilization * ds.constants.pue * s.p.ba_factor_l_per_kwh / ds.constants.liters_per_gallon, 3);
    }
  });
  it('indirect water never enters share of flow or stress', () => {
    const s = ds.siteById.get('google_pryor_north')!; const thirsty = { ...s, p: { ...s.p, ba_factor_l_per_kwh: s.p.ba_factor_l_per_kwh * 100 } };
    const a = waterFor(s, sc({}), ds), b = waterFor(thirsty, sc({}), ds);
    expect(b.indirectGalYr).toBeCloseTo(a.indirectGalYr * 100, 0);
    expect(b.pct).toEqual(a.pct); expect(b.newSui).toEqual(a.newSui);
  });
  it('every watershed has a grid region, so every dropped site gets an indirect figure', () => {
    for (const f of ds.watersheds.features) { expect(f.properties.ba_factor_l_per_kwh).toBeGreaterThan(0); expect(f.properties.ba_name).toBeTruthy(); }
  });
  it('indirect water matches the processed file for every site (pipeline and app use one formula)', () => {
    for (const s of ds.sites) {
      expect(waterFor(s, sc({}), ds).indirectGalYr).toBeCloseTo(s.p.indirect_gal_yr_current, -1);
      expect(waterFor(s, sc({ power: 'planned' }), ds).indirectGalYr).toBeCloseTo(s.p.indirect_gal_yr_planned, -1);
    }
  });
  it('IT power totals 13,395 current / 34,539 planned', () => {
    expect(Math.round(ds.sites.reduce((a, s) => a + s.p.mw_current, 0))).toBe(13395);
    expect(Math.round(ds.sites.reduce((a, s) => a + s.p.mw_planned, 0))).toBe(34539);
  });
});

describe('worked example: 100 MW at 50% utilization', () => {
  const c = ds.constants;
  it('direct 23 / 42 / 324 million gal/yr; indirect follows the grid', () => {
    expect(dropWater(100, c.wue_low_l_per_kwh, c.utilization, undefined, c, null).directGalYr / 1e6).toBeCloseTo(23.1, 0);
    expect(dropWater(100, c.wue_typical_l_per_kwh, c.utilization, undefined, c, null).directGalYr / 1e6).toBeCloseTo(41.7, 0);
    expect(dropWater(100, c.wue_high_l_per_kwh, c.utilization, undefined, c, null).directGalYr / 1e6).toBeCloseTo(324, 0);
    const ws = ds.wsByHuc8.get('12060102')!; // Abilene: ERCOT
    expect(ws.ba).toBe('ERCO');
    expect(dropWater(100, c.wue_high_l_per_kwh, c.utilization, ws, c, null).indirectGalYr / 1e6).toBeCloseTo(438 * c.pue * ws.ba_factor_l_per_kwh / c.liters_per_gallon, 3);
    expect(dropWater(100, c.wue_high_l_per_kwh, c.utilization, undefined, c, null).indirectGalYr).toBeNaN();
  });
});

describe('per-site shares reproduce the processed file and the methods doc', () => {
  it('estimated pct equals pct_flow_current for every operating site', () => {
    for (const s of ds.sites) {
      if (!s.p.pct_flow_current) continue;
      const r = waterFor(s, sc({ cooling: 'evidenced' }), ds);
      s.p.pct_flow_current.forEach((v, m) => { if (v != null) expect(r.pct[m]).toBeCloseTo(v, 3); });
    }
  });
  it('peak shares: Goodyear 1.6% Jun (the largest), Helios 0.57% Aug, Colossus 2 zero', () => {
    const r1 = peak(waterFor(ds.siteById.get('coreweave_helios')!, sc({}), ds).pct);
    const r2 = peak(waterFor(ds.siteById.get('microsoft_goodyear')!, sc({}), ds).pct);
    const all = ds.sites.filter(s => s.p.mw_current > 0).map(s => peak(waterFor(s, sc({}), ds).pct).value);
    expect(Math.max(...all)).toBe(r2.value);
    expect(waterFor(ds.siteById.get('colossus_2')!, sc({}), ds).directGalYr).toBe(0);
    expect(r1.value).toBeCloseTo(0.57, 2); expect(r1.month).toBe(7);
    expect(r2.value).toBeCloseTo(1.6, 1); expect(r2.month).toBe(5);
  });
  it('year slider totals match yearly_power.json', () => {
    ds.yearly.years.forEach((y, k) => {
      const tot = ds.sites.reduce((a, s) => a + waterFor(s, sc({ power: 'year', year: y }), ds).mw, 0);
      expect(Math.round(tot)).toBe(ds.yearly.total_mw[k]);
    });
  });
});

describe('map dots: size by water, color by scenario', async () => {
  const { waterRadius } = await import('./colors');
  const { shownCooling, dotWaterGalYr } = await import('./water');
  it('circle area is proportional to water (10 px at 1 million gal/day, 3 px floor)', () => {
    expect(waterRadius(365e6)).toBeCloseTo(10, 6);
    expect(waterRadius(4 * 365e6)).toBeCloseTo(20, 6);
    expect(waterRadius(0)).toBe(3);
  });
  it('Google Pryor draws bigger than Colossus 2 in the default view (more water, less power)', () => {
    const size = (id: string) => { const s = ds.siteById.get(id)!; return waterRadius(dotWaterGalYr(s, waterFor(s, sc({}), ds), ds.constants)); };
    expect(ds.siteById.get('colossus_2')!.p.mw_current).toBeGreaterThan(ds.siteById.get('google_pryor_north')!.p.mw_current);
    expect(size('google_pryor_north')).toBeGreaterThan(size('colossus_2'));
  });
  it('planned sites are sized by their water at planned power', () => {
    const s = ds.sites.find(x => x.p.mw_current === 0)!; const r = waterFor(s, sc({}), ds);
    const expected = s.p.mw_planned * 1000 * 8760 * ds.constants.utilization * r.wue / ds.constants.liters_per_gallon;
    expect(dotWaterGalYr(s, r, ds.constants)).toBeCloseTo(expected, 0);
  });
  it('an all-X scenario colors every site X; own-cooling views keep each label', () => {
    for (const s of ds.sites) {
      expect(shownCooling(s, 'evap')).toBe('Evaporative');
      expect(shownCooling(s, 'dry')).toBe('Dry');
      expect(shownCooling(s, 'avg')).toBe('US average');
      expect(shownCooling(s, 'default')).toBe(s.p.cooling_label);
    }
  });
});
