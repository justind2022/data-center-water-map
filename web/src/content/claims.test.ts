import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import CLAIMS from './claims.json';
import SOURCES from './sources.json';
import { buildDataset } from '../data/load';
import { DEFAULTS } from '../state/url';
import { allResults, indirectTimesDirect, isShown, scenarioOf, shareCounts, totals } from '../model/analysis';
import { fmtNum, mgd, pct, people } from '../util/format';
import { peak } from '../model/water';

const rows = CLAIMS.groups.flatMap(g => g.rows as { id: string; claim: string; kind: string; how?: string; where: string; sources: { url: string; citation: string }[] }[]);
const P = resolve(__dirname, '../../../data/processed');
const rd = (f: string) => JSON.parse(readFileSync(resolve(P, f), 'utf8'));

describe('public claims table', () => {
  it('every cited source is in the sources list, with the same citation', () => {
    const list = new Map(SOURCES.entries.map(e => [e.url, e.citation]));
    for (const r of rows) for (const s of r.sources) expect(list.get(s.url), `${r.id} ${s.url}`).toBe(s.citation);
  });
  it('shows only sourced or calculated rows: each sourced row has a source, each calculated row a calculation', () => {
    expect(rows.length).toBeGreaterThan(50); expect(new Set(rows.map(r => r.id)).size).toBe(rows.length);
    for (const r of rows) { expect(['sourced', 'calculated']).toContain(r.kind); if (r.kind === 'sourced') expect(r.sources.length, r.id).toBeGreaterThan(0); else expect(r.how, r.id).toBeTruthy(); }
  });
  it('cites only what a reader would open to check the row: never a paper and its own dataset, and never nothing', () => {
    for (const r of rows as (typeof rows[number] & { sources: { id: string }[] })[]) {
      const ids = r.sources.map(s => s.id); expect(ids.includes('siddik-2024') && ids.includes('siddik-2024-data'), r.id).toBe(false);
      expect(ids.length, r.id).toBeGreaterThan(0); expect(`${r.how}`, r.id).not.toMatch(/rows|own sources/); // links, not directions to them
    }
    expect(SOURCES.entries.some(e => e.id === 'usgs-2018-water-use')).toBe(false); // the EPA's own source, not ours
  });
  it('has no internal notes, file names or code names', () => {
    const text = JSON.stringify(rows.map(r => [r.claim, r.how, r.where]));
    for (const bad of [/MISMATCH|NOT LABELED|TEAM TEXT|UNSOURCED|DESIGN CHOICE/, /\.csv|\.tsx?|\.json|\.geojson/, /[a-z]+_[a-z]+/, /Recomputed|Recounted|Corrected/]) expect(text).not.toMatch(bad);
  });
  it('states the same totals the map shows', () => {
    const ds = buildDataset({ sitesFc: rd('data_centers.geojson'), watersheds: rd('watersheds.geojson'), constants: rd('constants.json'), yearly: rd('yearly_power.json'), gridMix: rd('ba_fuel_mix.json'), climate: null });
    const run = (cooling: 'default' | 'dry' | 'avg' | 'evap') => { const R = allResults(ds, scenarioOf({ ...DEFAULTS, cooling })); const S = ds.sites.filter(s => isShown(s, R.get(s.p.id)!, DEFAULTS)); return { R, S, t: totals(S, R) }; };
    const has = (text: string) => expect(rows.some(r => r.claim.includes(text)), text).toBe(true);
    const { R, S, t } = run('default');
    has(`${S.length} operating sites`); has(`Water use, direct + indirect: ${mgd(t.direct + t.indirect)} million`); has(`Direct, at the site: ${mgd(t.direct)} million`); has(`Indirect, at power plants: ${mgd(t.indirect)} million`);
    has(`Direct: about what ${people(t.direct)}`); has(`Indirect: about what ${people(t.indirect)}`); has(`about ${fmtNum(indirectTimesDirect(ds), 1)} times as much`);
    const n = shareCounts(S, R).map(c => c.n); has(`${n[0]} at 1% or more, ${n[1]} at 0.1% to 1%, ${n[2]} at 0.01% to 0.1%, ${n[3]} under 0.01%`);
    has(`Highest: ${pct(Math.max(...S.map(s => peak(R.get(s.p.id)!.pct).value)))} at Microsoft Goodyear`);
    for (const [c, name] of [['dry', 'All dry'], ['avg', 'All US average'], ['evap', 'All evaporative']] as const) { const x = run(c).t; has(`${name}: ${mgd(x.direct)} direct, ${mgd(x.direct + x.indirect)} total`); }
  });
  it('matches the audit it is generated from, when the audit is on this machine', () => {
    const audit = resolve(__dirname, '../../../docs/claims_audit.csv'); if (!existsSync(audit)) return;
    const text = readFileSync(audit, 'utf8').replace(/""/g, '"'); for (const r of rows) expect(text, r.id).toContain(r.claim);
  });
});
