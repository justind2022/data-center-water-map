import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildDataset } from '../data/load';
import { DEFAULTS } from '../state/url';
import { allResults, scenarioOf } from '../model/analysis';
import CITATIONS from '../../scripts/citations.json';
import SOURCES from '../content/sources.json';
import CLAIMS from '../content/claims.json';
import Evidence from './Evidence';

const P = resolve(__dirname, '../../../data/processed');
const rd = (f: string) => JSON.parse(readFileSync(resolve(P, f), 'utf8'));
const ds = buildDataset({ sitesFc: rd('data_centers.geojson'), watersheds: rd('watersheds.geojson'), constants: rd('constants.json'), yearly: rd('yearly_power.json'), gridMix: rd('ba_fuel_mix.json'), climate: null });
const norm = (u: string) => u.replace(/&amp;/g, '&').replace(/^http:/, 'https:').replace(/\/$/, '').toLowerCase();
// A link counts as listed if it is a published source's link, second link, or another form of its address
const listedIds = new Set(SOURCES.entries.map(e => e.id));
const listed = new Map((CITATIONS as { id: string; url: string; more?: string[]; aliases?: string[] }[]).filter(c => listedIds.has(c.id)).flatMap(c => [c.url, ...(c.more ?? []), ...(c.aliases ?? [])].map(u => [norm(u), c.id] as const)));

/** First column of a CSV row; a name with a comma comes in quotes. */
const siteOf = (row: string) => (row.startsWith('"') ? row.slice(1, row.indexOf('"', 1)) : row.split(',')[0]);
/** Site ids come from names the same way the pipeline makes them, so spelling and case differences don't matter. */
const idOf = (row: string) => siteOf(row).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

describe('site panels of the sites on the map', () => {
  it('every link in a site’s evidence and sources is in the Sources list, in its own cooling and in every simulation', () => {
    const onMap = ds.sites.filter(s => s.p.mw_current > 0); expect(onMap.length).toBe(61);
    const seen = new Set<string>();
    for (const cooling of ['default', 'dry', 'avg', 'evap'] as const) {
      const state = { ...DEFAULTS, cooling }; const results = allResults(ds, scenarioOf(state));
      for (const site of onMap) {
        const html = renderToStaticMarkup(createElement(Evidence, { site, r: results.get(site.p.id)!, ds, state }));
        for (const [, href] of html.matchAll(/href="(https?:[^"]+)"/g)) { seen.add(href); expect(listed.has(norm(href)), `${site.p.name} (${cooling}): ${href}`).toBe(true); }
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(30);
  });
  it('the grid claim cites the source of the grid region of every site on the map', () => {
    const grid = CLAIMS.groups.flatMap(g => g.rows).find(r => r.claim === 'Which grid supplies the site')!;
    const cited = new Set(grid.sources.map(s => s.id));
    const onMap = new Set(ds.sites.filter(s => s.p.mw_current > 0).map(s => s.p.id));
    const rows = readFileSync(resolve(__dirname, '../../../data/reference/site_balancing_authority.csv'), 'utf8').split('\n').slice(1).filter(r => onMap.has(idOf(r)));
    expect(rows.length, [...onMap].filter(n => !rows.some(r => idOf(r) === n)).join()).toBe(61);
    for (const row of rows) for (const u of row.match(/https?:\/\/[^\s,;]+/g) ?? []) expect(cited.has(listed.get(norm(u)) ?? ''), `${siteOf(row)}: ${u}`).toBe(true);
  });
});
