import { describe, it, expect } from 'vitest';
import { CLEAR_CLAIMS, CLEAR_SITES, NO_FILTERS, SECTIONS, forSite, parseMethods, writeMethods, type MethodsState } from './methods';
import { DEFAULTS, parse, serialize } from './url';

const url = (m: Partial<MethodsState>) => { const q = new URLSearchParams(); const hash = writeMethods(q, { ...NO_FILTERS, ...m }); return { q: q.toString(), hash }; };
const back = (u: { q: string; hash: string }) => parseMethods(new URLSearchParams(u.q), u.hash);

describe('Methods and sources links', () => {
  it('every filter survives being written to a link and read back', () => {
    const m: MethodsState = { hash: 'claims', sQ: 'new albany', sOperator: 'Google', sCooling: 'Dry', sLevel: '1. Verified, stated', sBasis: 'Stated', sSource: 'epri-2025', sSite: 'colossus_1', cQ: '50% & more', cSection: 'Legend', cKind: 'sourced', cSource: 'lbnl-2024', cSite: 'colossus_2', rQ: 'élan', rGroup: 'Datasets', rSite: 'meta_aiken', rCooling: 'meta_sarpy' };
    expect(Object.values(m).every(Boolean)).toBe(true);
    expect(back(url(m))).toEqual(m);
  });
  it('an unfiltered page has a clean link, and each section its own', () => {
    expect(url({})).toEqual({ q: '', hash: '' });
    for (const [id] of SECTIONS) expect(serialize({ ...DEFAULTS, view: 'methods', m: { ...NO_FILTERS, hash: id } }, '/')).toBe(`?view=methods#${id}`);
  });
  it('one site’s row, claims and sources share the short form ?for=', () => {
    const u = url({ ...forSite('microsoft_goodyear'), hash: 'sites' });
    expect(u).toEqual({ q: 'for=microsoft_goodyear', hash: '#sites' });
    expect(back(u)).toEqual({ ...NO_FILTERS, ...CLEAR_SITES, ...CLEAR_CLAIMS, hash: 'sites', sSite: 'microsoft_goodyear', cSite: 'microsoft_goodyear', rSite: 'microsoft_goodyear' });
  });
  it('works through the whole page address, next to the map’s own settings', () => {
    const s = { ...DEFAULTS, view: 'methods' as const, label: 'Dry' as const, m: { ...NO_FILTERS, sCooling: 'Hybrid', cSource: 'epa-2026', hash: 'claims' } };
    const [search, hash] = serialize(s, '/').split('#'); const r = parse(search, `#${hash}`);
    expect(r.m).toEqual(s.m); expect(r.view).toBe('methods'); expect(r.label).toBe('Dry');
  });
  it('the map’s link never carries Methods filters', () => {
    expect(serialize({ ...DEFAULTS, m: { ...NO_FILTERS, sOperator: 'Google', hash: 'sites' } }, '/')).not.toMatch(/Google|#/);
  });
});
