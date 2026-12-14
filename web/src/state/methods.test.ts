import { describe, it, expect } from 'vitest';
import { NO_FILTERS, SECTIONS, parseMethods, writeMethods, type MethodsState } from './methods';
import { DEFAULTS, parse, serialize } from './url';

const url = (m: Partial<MethodsState>) => { const q = new URLSearchParams(); const hash = writeMethods(q, { ...NO_FILTERS, ...m }); return { q: q.toString(), hash }; };
const back = (u: { q: string; hash: string }) => parseMethods(new URLSearchParams(u.q), u.hash);

describe('Methods and sources links', () => {
  it('every filter survives being written to a link and read back', () => {
    const m: MethodsState = { hash: 'claims', cQ: '50% & more', cSection: 'Legend', cKind: 'sourced', cSource: 'lbnl-2024', cSite: 'colossus_1', rQ: 'élan', rGroup: 'Datasets' };
    expect(Object.values(m).every(Boolean)).toBe(true);
    expect(back(url(m))).toEqual(m);
  });
  it('an unfiltered page has a clean link, and each section its own', () => {
    expect(url({})).toEqual({ q: '', hash: '' });
    for (const [id] of SECTIONS) expect(serialize({ ...DEFAULTS, view: 'methods', m: { ...NO_FILTERS, hash: id } }, '/')).toBe(`?view=methods#${id}`);
  });
  it('works through the whole page address, next to the map’s own settings', () => {
    const s = { ...DEFAULTS, view: 'methods' as const, label: 'Dry' as const, m: { ...NO_FILTERS, cKind: 'sourced', cSource: 'epa-2026', hash: 'claims' } };
    const [search, hash] = serialize(s, '/').split('#'); const r = parse(search, `#${hash}`);
    expect(r.m).toEqual(s.m); expect(r.view).toBe('methods'); expect(r.label).toBe('Dry');
  });
  it('the map’s link never carries Methods filters', () => {
    expect(serialize({ ...DEFAULTS, m: { ...NO_FILTERS, cQ: 'Google', hash: 'claims' } }, '/')).not.toMatch(/Google|#/);
  });
});
