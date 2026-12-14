import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDataset } from '../data/load';
import { HL } from '../content/highlights';
import { NO_FILTERS, type MethodsState } from '../state/methods';
import { ALL_CLAIMS, ALL_SOURCES, SOURCE_BY_ID, SOURCE_BY_URL, claimsUsing, filterClaims, filterSites, filterSources } from './methodsFilter';
import { COLUMN_ORIGIN, methodsCsv, methodsRows, methodsTotals } from './methodsTable';

const P = resolve(__dirname, '../../../data/processed'); const SRC = resolve(__dirname, '..');
const rd = (f: string) => JSON.parse(readFileSync(resolve(P, f), 'utf8'));
const src = (f: string) => readFileSync(resolve(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''); // without comments
const ds = buildDataset({ sitesFc: rd('data_centers.geojson'), watersheds: rd('watersheds.geojson'), constants: rd('constants.json'), yearly: rd('yearly_power.json'), gridMix: rd('ba_fuel_mix.json'), climate: null });
const rows = methodsRows(ds);
const f = (p: Partial<MethodsState>): MethodsState => ({ ...NO_FILTERS, ...p });
const uniq = (v: string[]) => [...new Set(v)];

describe('site table filters', () => {
  it('shows every site with no filter', () => { expect(filterSites(rows, f({})).length).toBe(61); });
  it.each([['sOperator', 'operator'], ['sCooling', 'cooling'], ['sLevel', 'level'], ['sBasis', 'basis']] as const)('%s: each option keeps exactly its own sites, and the options add up to all', (key, col) => {
    let n = 0;
    for (const v of uniq(rows.map(r => r[col]))) { const s = filterSites(rows, f({ [key]: v })); expect(s.length).toBeGreaterThan(0); expect(s.every(r => r[col] === v)).toBe(true); expect(s.length).toBe(rows.filter(r => r[col] === v).length); n += s.length; }
    expect(n).toBe(rows.length);
  });
  it('filters combine, and search covers site, operator and place in any order or case', () => {
    expect(filterSites(rows, f({ sOperator: 'Google', sCooling: 'Dry' })).every(r => r.operator === 'Google' && r.cooling === 'Dry')).toBe(true);
    expect(filterSites(rows, f({ sQ: 'ALBANY google' })).map(r => r.site)).toEqual(['Google New Albany']);
    expect(filterSites(rows, f({ sQ: 'goodyear' })).map(r => r.id)).toContain('microsoft_goodyear');
    expect(filterSites(rows, f({ sQ: 'zzzz' }))).toEqual([]);
  });
  it('filtered totals equal the sum of the rows shown, also in the CSV', () => {
    for (const p of [{ sOperator: 'Google' }, { sBasis: 'Stated' }, { sQ: 'tx' }, { sSource: 'epri-2025' }]) {
      const s = filterSites(rows, f(p)), t = methodsTotals(s); expect(s.length).toBeGreaterThan(0); expect(s.length).toBeLessThan(61);
      let mw = 0, d = 0, i = 0; for (const r of s) { mw += r.mw; d += r.directMgd; i += r.indirectMgd; }
      expect(t.mw).toBeCloseTo(mw, 6); expect(t.directMgd).toBeCloseTo(d, 9); expect(t.indirectMgd).toBeCloseTo(i, 9);
      const csv = methodsCsv(s, true).split('\r\n'); expect(csv.length).toBe(s.length + 3); expect(csv[csv.length - 1]).toContain('TOTAL, FILTERED'); expect(csv[csv.length - 1]).toContain(`"${+d.toFixed(6)}"`);
    }
  });
});

describe('claims and sources filters', () => {
  it('section and status options each add up to every claim', () => {
    const sum = (key: 'cSection' | 'cKind', vals: string[]) => vals.reduce((a, v) => a + filterClaims(f({ [key]: v })).length, 0);
    expect(sum('cSection', uniq(ALL_CLAIMS.map(c => c.section)))).toBe(ALL_CLAIMS.length); expect(sum('cKind', ['sourced', 'calculated'])).toBe(ALL_CLAIMS.length);
    expect(filterClaims(f({ cQ: 'reservoir zzzz' }))).toEqual([]);
  });
  it('“Used in N claims · N sites” matches what each link shows', () => {
    for (const s of ALL_SOURCES) { expect(filterClaims(f({ cSource: s.id })).length, s.id).toBe(claimsUsing(s.id)); expect(filterSites(rows, f({ sSource: s.id })).length, s.id).toBe(s.sites.length); }
  });
  it('source groups add up to every source', () => { expect(uniq(ALL_SOURCES.map(s => s.group)).reduce((a, g) => a + filterSources(f({ rGroup: g })).length, 0)).toBe(ALL_SOURCES.length); });
  it('each site’s sources include its power, flow, grid and water-rate source', () => {
    for (const r of rows) {
      const ids = filterSources(f({ rSite: r.id })).map(s => s.id);
      for (const id of ['epoch-data', 'usgs-water-budget', 'siddik-2024-data']) expect(ids, r.id).toContain(id);
      expect(ids, `${r.id} ${r.rateFrom.url}`).toContain(SOURCE_BY_URL.get(r.rateFrom.url)!.id);
      const p = ds.siteById.get(r.id)!.p; for (const u of p.cooling_sources ?? []) expect(ALL_SOURCES.some(s => ids.includes(s.id) && [s.url, ...(s.more ?? [])].includes(u)), `${r.id} ${u}`).toBe(true);
    }
  });
  it('each site has claims of its own, and only claims about it', () => {
    for (const r of rows) for (const c of filterClaims(f({ cSite: r.id }))) expect(c.sites === 'all' || c.sites.includes(r.id)).toBe(true);
    expect(filterClaims(f({ cSite: 'microsoft_goodyear' })).map(c => c.id)).toContain('C078'); expect(filterClaims(f({ cSite: 'colossus_1' })).map(c => c.id)).not.toContain('C078');
  });
});

describe('links between the page and the map', () => {
  it('every claim’s source is in the sources list', () => { for (const c of ALL_CLAIMS) for (const s of c.sources) { expect(SOURCE_BY_ID.get(s.id)?.url, `${c.id} ${s.id}`).toBe(s.url); } });
  it('every source named in the page text is in the list', () => { const ids = [...src('components/MethodsNotes.tsx').matchAll(/<Cite id="([^"]+)"/g)].map(x => x[1]); expect(ids.length).toBeGreaterThan(20); for (const id of ids) expect(SOURCE_BY_ID.has(id), id).toBe(true); });
  it('every “Show on map” target exists: a known place, attached to an element, and a site on the map', () => {
    const map = ['components/Panels.tsx', 'components/Controls.tsx', 'components/Legend.tsx', 'components/MapView.tsx'].map(src).join('\n');
    for (const [name, value] of Object.entries(HL)) expect(map.includes(`HL.${name}`), `${value} is not attached to anything`).toBe(true);
    for (const c of ALL_CLAIMS) if (c.show) {
      expect(Object.values(HL) as string[], c.id).toContain(c.show.target); expect(!!c.show.site, c.id).toBe(c.show.target.startsWith('site-'));
      if (c.show.site) expect(rows.some(r => r.id === c.show!.site), c.id).toBe(true);
      if (c.show.layer) expect(['sui', 'impact', 'grid']).toContain(c.show.layer); if (c.show.cooling) expect(['dry', 'avg', 'evap']).toContain(c.show.cooling);
    }
    expect(ALL_CLAIMS.filter(c => !c.show).map(c => c.id)).toEqual([]); // every claim has a place on the map
  });
  it('in the site table only the site name goes to the map', () => {
    const lines = src('components/SiteTable.tsx').split('\n').filter(l => l.includes('show({')); expect(lines.length).toBe(1); expect(lines[0]).toContain("key: 'site'");
  });
  it('a cooling type opens exactly the sources its site panel cites for it', () => {
    for (const r of rows) {
      const want = ds.siteById.get(r.id)!.p.cooling_sources ?? ['https://epoch.ai/data/ai-data-centers']; const got = filterSources(f({ rCooling: r.id }));
      expect(got.length, r.id).toBe(want.length); for (const u of want) expect(got.some(s => [s.url, ...(s.more ?? [])].includes(u)), `${r.id} ${u}`).toBe(true);
      expect(got.every(s => s.sites.includes(r.id)), r.id).toBe(true);
    }
  });
  it('every rate and column source in the site table has an entry in Sources', () => {
    for (const u of [...rows.map(r => r.rateFrom.url), ...Object.values(COLUMN_ORIGIN).flatMap(o => ('links' in o ? o.links.map(l => l.url) : []))]) expect(SOURCE_BY_URL.has(u), u).toBe(true);
  });
  it('the map’s ⓘ notes cite no shared constant, formula or source directly: they link to Methods', () => {
    for (const file of ['Panels', 'Controls', 'Legend', 'CoolingTypes']) {
      const text = src(`components/${file}.tsx`);
      expect(text, file).not.toMatch(/LBNL|EPRI|Siddik|USGS|\bEPA\b|WaterSense|\bPUE\b|\bSUI\b|2010–2020|2022 data|gallons per person|utilization|<How/);
      expect(text, file).toContain('<FormulaLink />');
    }
  });
});
