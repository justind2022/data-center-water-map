import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildDataset } from '../data/load';
import { HL } from '../content/highlights';
import { NO_FILTERS, SECTIONS, type MethodsState } from '../state/methods';
import { ALL_CLAIMS, ALL_SOURCES, SOURCE_BY_ID, aroundTitle, claimsUsing, filterClaims, filterSources } from './methodsFilter';

const P = resolve(__dirname, '../../../data/processed'); const SRC = resolve(__dirname, '..');
const rd = (f: string) => JSON.parse(readFileSync(resolve(P, f), 'utf8'));
const src = (f: string) => readFileSync(resolve(SRC, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''); // without comments
const ds = buildDataset({ sitesFc: rd('data_centers.geojson'), watersheds: rd('watersheds.geojson'), constants: rd('constants.json'), yearly: rd('yearly_power.json'), gridMix: rd('ba_fuel_mix.json'), climate: null });
const f = (p: Partial<MethodsState>): MethodsState => ({ ...NO_FILTERS, ...p });
const uniq = (v: string[]) => [...new Set(v)];

describe('claims and sources filters', () => {
  it('section and status options each add up to every claim', () => {
    const sum = (key: 'cSection' | 'cKind', vals: string[]) => vals.reduce((a, v) => a + filterClaims(f({ [key]: v })).length, 0);
    expect(sum('cSection', uniq(ALL_CLAIMS.map(c => c.section)))).toBe(ALL_CLAIMS.length); expect(sum('cKind', ['sourced', 'calculated'])).toBe(ALL_CLAIMS.length);
    expect(filterClaims(f({ cQ: 'reservoir zzzz' }))).toEqual([]);
  });
  it('“Used in N claims” matches what its link shows', () => { for (const s of ALL_SOURCES) expect(filterClaims(f({ cSource: s.id })).length, s.id).toBe(claimsUsing(s.id)); });
  it('source groups add up to every source', () => { expect(uniq(ALL_SOURCES.map(s => s.group)).reduce((a, g) => a + filterSources(f({ rGroup: g })).length, 0)).toBe(ALL_SOURCES.length); });
  it('one site’s claims are those about it plus those every site panel makes, never another site’s', () => {
    const every = ALL_CLAIMS.filter(c => c.sites === 'all').length; expect(every).toBeGreaterThan(10);
    for (const s of ds.sites.filter(x => x.p.mw_current > 0)) {
      const got = filterClaims(f({ cSite: s.p.id })), own = got.filter(c => c.sites !== 'all'); expect(got.length).toBe(every + own.length); expect(got.length).toBeLessThan(ALL_CLAIMS.length);
      expect(own.map(c => c.id)).toEqual(ALL_CLAIMS.filter(c => c.sites !== 'all' && c.sites.includes(s.p.id)).map(c => c.id));
    }
    const ids = (id: string) => filterClaims(f({ cSite: id })).map(c => c.id); expect(ids('microsoft_goodyear')).toContain('C078'); expect(ids('colossus_1')).not.toContain('C078');
  });
  it('each source’s title is found in its citation, so it can be the link', () => {
    for (const s of ALL_SOURCES) { const [a, t, b] = aroundTitle(s); expect(a + t + b).toBe(s.citation); expect(t.length, s.id).toBeGreaterThan(2); expect(a, s.id).toMatch(/\)\. $/); expect(s.more_names?.length, s.id).toBe(s.more?.length); }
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
      if (c.show.site) expect(ds.siteById.get(c.show.site)!.p.mw_current, c.id).toBeGreaterThan(0);
      if (c.show.layer) expect(['sui', 'impact', 'grid']).toContain(c.show.layer); if (c.show.cooling) expect(['dry', 'avg', 'evap']).toContain(c.show.cooling);
    }
    expect(ALL_CLAIMS.filter(c => !c.show).map(c => c.id)).toEqual([]); // every claim has a place on the map
  });
  it('nothing links to the removed site table', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter(x => /\.tsx?$/.test(x) && !x.includes('.test.')); expect(files.length).toBeGreaterThan(20);
    for (const x of files) expect(src(x), x).not.toMatch(/hash: ['"]sites['"]|#sites\b|SiteTable|forSite|[?&]for=/);
    expect(SECTIONS.map(s => s[0])).toEqual(['summary', 'calculation', 'claims', 'sources', 'limitations', 'verification']);
  });
  it('every link to a section goes to one that exists, and the side panels go to their own claims', () => {
    const ids = [...SECTIONS.map(s => s[0] as string), 'source-'];
    for (const x of ['state/nav.tsx', 'components/Methods.tsx', 'components/MethodsNotes.tsx', 'components/Claims.tsx']) for (const [, h] of src(x).matchAll(/hash: '([^']+)'/g)) expect(ids, `${x} ${h}`).toContain(h);
    const nav = src('state/nav.tsx'), panels = src('components/Panels.tsx'); expect(nav).toMatch(/cSite: site \} : \{ cSection: 'Overview panel' \}\), hash: 'claims'/);
    expect(panels).toContain('<PanelMethodsLink site={p.id} />'); expect(panels).toContain('<PanelMethodsLink />'); expect(filterClaims(f({ cSection: 'Overview panel' })).length).toBeGreaterThan(5);
  });
  it('the map’s ⓘ notes cite no shared constant, formula or source directly: they link to Methods', () => {
    for (const file of ['Panels', 'Controls', 'Legend', 'CoolingTypes']) {
      const text = src(`components/${file}.tsx`);
      expect(text, file).not.toMatch(/LBNL|EPRI|Siddik|USGS|\bEPA\b|WaterSense|\bPUE\b|\bSUI\b|2010–2020|2022 data|gallons per person|utilization|<How/);
      expect(text, file).toContain('<FormulaLink />');
    }
  });
});
