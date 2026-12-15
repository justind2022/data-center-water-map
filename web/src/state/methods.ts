/** Methods and sources page: its sections, filters and their URL. Pure, so tests can import it. */
import { SHOW_LIMITATIONS } from '../config';

const ALL_SECTIONS = [
  ['summary', 'Our approach'], ['calculation', 'Formulas'], ['claims', 'Where each number comes from'],
  ['sources', 'Sources'], ['bibliography', 'Annotated bibliography'], ['limitations', 'Limitations'],
] as const;
export type Section = (typeof ALL_SECTIONS)[number][0];
/** The page's sections in order (each has an id that links can jump to). Limitations only while SHOW_LIMITATIONS is on. */
export const SECTIONS = ALL_SECTIONS.filter(([id]) => id !== 'limitations' || SHOW_LIMITATIONS);

/** '' = no filter. Claims: c…, sources: r…. hash: a section, or "source-<id>" for one source. */
export interface MethodsState { hash: string; cQ: string; cSection: string; cKind: string; cSource: string; cSite: string; rQ: string; rGroup: string }
export const CLEAR_CLAIMS = { cQ: '', cSection: '', cKind: '', cSource: '', cSite: '' };
export const CLEAR_SOURCES = { rQ: '', rGroup: '' };
export const NO_FILTERS: MethodsState = { hash: '', ...CLEAR_CLAIMS, ...CLEAR_SOURCES };

const PARAM: Record<Exclude<keyof MethodsState, 'hash'>, string> = { cQ: 'claims', cSection: 'section', cKind: 'status', cSource: 'claims_source', cSite: 'claims_site', rQ: 'sources', rGroup: 'group' };
const PARAMS = Object.entries(PARAM) as [keyof typeof PARAM, string][];
export function parseMethods(q: URLSearchParams, hash: string): MethodsState {
  const m = { ...NO_FILTERS, hash: decodeURIComponent(hash.replace(/^#/, '')) };
  for (const [k, name] of PARAMS) if (q.has(name)) m[k] = q.get(name)!;
  return m;
}
export function writeMethods(q: URLSearchParams, m: MethodsState): string {
  for (const [k, name] of PARAMS) if (m[k]) q.set(name, m[k]);
  return m.hash ? `#${m.hash}` : '';
}
