/** Methods and sources page: its sections, filters and their URL. Pure, so tests can import it. */
export const SECTIONS = [
  ['summary', 'Summary'], ['calculation', 'The calculation'], ['sites', 'Every data center'], ['claims', 'Every number on the map'],
  ['sources', 'Sources'], ['limitations', 'Limitations'], ['verification', 'Verification'],
] as const;
export type Section = (typeof SECTIONS)[number][0];

/** '' = no filter. Site table: s…, claims: c…, sources: r…. hash: a section, or "source-<id>" for one source. */
export interface MethodsState {
  hash: string;
  sQ: string; sOperator: string; sCooling: string; sLevel: string; sBasis: string; sSource: string; sSite: string;
  cQ: string; cSection: string; cKind: string; cSource: string; cSite: string;
  rQ: string; rGroup: string; rSite: string; rCooling: string;
}
export const NO_FILTERS: MethodsState = {
  hash: '', sQ: '', sOperator: '', sCooling: '', sLevel: '', sBasis: '', sSource: '', sSite: '',
  cQ: '', cSection: '', cKind: '', cSource: '', cSite: '', rQ: '', rGroup: '', rSite: '', rCooling: '',
};
export const CLEAR_SITES = { sQ: '', sOperator: '', sCooling: '', sLevel: '', sBasis: '', sSource: '', sSite: '' };
export const CLEAR_CLAIMS = { cQ: '', cSection: '', cKind: '', cSource: '', cSite: '' };
export const CLEAR_SOURCES = { rQ: '', rGroup: '', rSite: '', rCooling: '' };
/** Everything about one site: its row, its claims and its sources. */
export const forSite = (id: string): Partial<MethodsState> => ({ ...CLEAR_SITES, ...CLEAR_CLAIMS, ...CLEAR_SOURCES, sSite: id, cSite: id, rSite: id });

const PARAM: Record<Exclude<keyof MethodsState, 'hash'>, string> = {
  sQ: 'sites', sOperator: 'operator', sCooling: 'site_cooling', sLevel: 'level', sBasis: 'basis', sSource: 'sites_source', sSite: 'site_row',
  cQ: 'claims', cSection: 'section', cKind: 'status', cSource: 'claims_source', cSite: 'claims_site',
  rQ: 'sources', rGroup: 'group', rSite: 'sources_site', rCooling: 'cooling_evidence',
};
/** ?for=<site> is short for that site's row, claims and sources together. */
export function parseMethods(q: URLSearchParams, hash: string): MethodsState {
  const m = { ...NO_FILTERS, hash: decodeURIComponent(hash.replace(/^#/, '')) };
  const site = q.get('for'); if (site) Object.assign(m, forSite(site));
  for (const [k, name] of Object.entries(PARAM) as [keyof typeof PARAM, string][]) if (q.has(name)) m[k] = q.get(name)!;
  return m;
}
export function writeMethods(q: URLSearchParams, m: MethodsState): string {
  const one = m.sSite && m.sSite === m.cSite && m.sSite === m.rSite;
  if (one) q.set('for', m.sSite);
  for (const [k, name] of Object.entries(PARAM) as [keyof typeof PARAM, string][]) if (m[k] && !(one && /Site$/.test(k))) q.set(name, m[k]);
  return m.hash ? `#${m.hash}` : '';
}
