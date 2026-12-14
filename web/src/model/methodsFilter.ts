import CLAIMS from '../content/claims.json';
import SOURCES from '../content/sources.json';
import type { MethodsState } from '../state/methods';
import type { MethodsRow } from './methodsTable';

export interface Show { target: string; site?: string; layer?: string; cooling?: string }
export interface Claim { id: string; section: string; where: string; claim: string; kind: 'sourced' | 'calculated'; how?: string; sources: { id: string; short: string; citation: string; url: string }[]; sites: 'all' | string[]; show?: Show }
export interface Source { id: string; group: string; short: string; citation: string; url: string; more?: string[]; used_for: string; sites: string[]; cooling: string[] }

export const ALL_CLAIMS: Claim[] = CLAIMS.groups.flatMap(g => (g.rows as unknown as Omit<Claim, 'section'>[]).map(r => ({ ...r, section: g.name })));
export const ALL_SOURCES = SOURCES.entries as Source[];
export const SOURCE_BY_ID = new Map(ALL_SOURCES.map(s => [s.id, s]));
export const SOURCE_BY_URL = new Map(ALL_SOURCES.map(s => [s.url, s]));

/** Every word typed must appear somewhere in the text; accents and case don't matter. */
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘]/g, "'");
export const matches = (query: string, ...text: (string | undefined)[]) => { const t = plain(text.filter(Boolean).join(' ')); return plain(query).split(/\s+/).filter(Boolean).every(w => t.includes(w)); };

export const filterSites = (rows: MethodsRow[], m: MethodsState) => rows.filter(r =>
  matches(m.sQ, r.site, r.operator, r.place) && (!m.sOperator || r.operator === m.sOperator) && (!m.sCooling || r.cooling === m.sCooling)
  && (!m.sLevel || r.level === m.sLevel) && (!m.sBasis || r.basis === m.sBasis) && (!m.sSite || r.id === m.sSite)
  && (!m.sSource || !!SOURCE_BY_ID.get(m.sSource)?.sites.includes(r.id)));

/** For one site: what its own panel says, meaning claims about it and claims every site panel makes. */
export const filterClaims = (m: MethodsState, claims = ALL_CLAIMS) => claims.filter(c =>
  matches(m.cQ, c.claim, c.how, c.section, c.where, ...c.sources.map(s => s.short)) && (!m.cSection || c.section === m.cSection) && (!m.cKind || c.kind === m.cKind)
  && (!m.cSource || c.sources.some(s => s.id === m.cSource)) && (!m.cSite || c.sites === 'all' || c.sites.includes(m.cSite)));

export const filterSources = (m: MethodsState, sources = ALL_SOURCES) => sources.filter(s =>
  matches(m.rQ, s.citation, s.used_for) && (!m.rGroup || s.group === m.rGroup) && (!m.rSite || s.sites.includes(m.rSite)) && (!m.rCooling || s.cooling.includes(m.rCooling)));

export const claimsUsing = (id: string) => ALL_CLAIMS.filter(c => c.sources.some(s => s.id === id)).length;
