// Builds web/src/content/claims.json: "Where every number on the map comes from" on the Methods and sources page.
// Input: docs/claims_audit.csv (the team's internal audit, not in the repo). Only rows about the map whose status is SOURCED
// or DERIVED are published, using the public_claim and public_calculation columns; internal notes never leave the audit.
// Citations come from src/content/sources.json, so run `npm run sources` first. Run from web/: npm run claims
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shortCitation } from './short-citation.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const AUDIT = join(ROOT, 'docs', 'claims_audit.csv');
const OUT = join(ROOT, 'web', 'src', 'content', 'claims.json');
if (!existsSync(AUDIT)) { console.error(`${AUDIT} not found. claims.json was left as it is.`); process.exit(1); }
const { entries } = JSON.parse(readFileSync(join(ROOT, 'web', 'src', 'content', 'sources.json'), 'utf8'));

const sites = JSON.parse(readFileSync(join(ROOT, 'data', 'processed', 'data_centers.geojson'), 'utf8')).features.map(f => f.properties).filter(p => p.mw_current > 0);
/** Which sites a claim is about: "all", site ids, or one of these rules (same conditions the site panel uses). */
const RULES = {
  'likely-high': p => p.cooling_label === 'Dry' && p.evidence_tier === 3,
  'google-reported': p => p.verified_kind === 'reported' && p.reported_source.includes('google'),
  statement: p => p.verified_kind === 'statement',
  context: p => p.reported_is_context,
  'google-pooled': p => p.cooling_class === 'evaporative_google_pooled',
  'operator-rate': p => p.evidence_tier === 2 && p.cooling_class !== 'evaporative_google_pooled',
  'epoch-only': p => !p.cooling_evidence,
};
const siteList = v => !v ? [] : v === 'all' ? 'all' : v.startsWith('rule:') ? sites.filter(RULES[v.slice(5)]).map(p => p.id) : v.split(' ');

const parseCsv = (text) => {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.length > 1);
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
};

/** Audit location -> [group, where in it]. Null = not about the map. */
function place(location) {
  const [page, ...rest] = location.split(' > ');
  const where = r => { const t = r.filter(Boolean).join(' › '); return t.charAt(0).toUpperCase() + t.slice(1); };
  if (page === 'Map page') {
    const [part, ...more] = rest;
    if (part === 'Map credits' || part === 'Map') return ['Background map', part];
    return [part.startsWith('Cooling type') ? 'Cooling types' : part.startsWith('Hover') ? 'Hover boxes' : part, where(more)];
  }
  if (page === 'Site panel') return rest[0] === 'Evidence' ? ['Site panel: evidence and sources', where(rest.slice(1))] : ['Site panel: numbers', where(rest)];
  return page === 'Dropped-site panel' ? ['Your own site', where(rest)] : null;
}
/** Site opened for claims that are the same in every site panel: the largest direct water user. */
const EXAMPLE_SITE = 'google_pryor_north';
const ORDER = ['Overview panel', 'Controls', 'Legend', 'Cooling types', 'Hover boxes', 'Background map', 'Site panel: numbers', 'Site panel: evidence and sources', 'Your own site'];

const errors = [];
const rows = [];
for (const r of parseCsv(readFileSync(AUDIT, 'utf8').replace(/^﻿/, ''))) {
  const at = place(r.location); if (!at || !['SOURCED', 'DERIVED'].includes(r.status) || !r.public_claim) continue;
  const sources = r.source.split(' | ').filter(Boolean).map(s => {
    const url = s.match(/(https?:\/\/\S+)$/)?.[1]; const e = entries.find(x => x.url === url);
    if (!e) { errors.push(`${r.id}: ${url} is not in the sources list`); return null; }
    const pages = s.slice(e.citation.replace(/\.$/, '').length).match(/^, (.+?)\. https?:/)?.[1];
    return { id: e.id, short: shortCitation(e.citation) + (pages ? `, ${pages}` : ''), citation: e.citation, url };
  }).filter(Boolean);
  if (r.status === 'SOURCED' && !sources.length) errors.push(`${r.id}: sourced, but no source`);
  if (r.status === 'DERIVED' && !r.public_calculation) errors.push(`${r.id}: calculated, but no calculation given`);
  if (!ORDER.includes(at[0])) errors.push(`${r.id}: unknown group ${at[0]}`);
  const about = siteList(r.public_sites); if (about !== 'all') for (const id of about) if (!sites.some(p => p.id === id)) errors.push(`${r.id}: ${id} is not a site on the map`);
  if (about !== 'all' && r.public_sites && !about.length) errors.push(`${r.id}: "${r.public_sites}" matches no site`);
  // "Show on map": where the claim is, and for a site panel an example site (its own site if it has one)
  const [target, ...opts] = r.public_show.split(';'); const show = target ? { target, ...Object.fromEntries(opts.map(o => o.split('='))), ...(target.startsWith('site-') ? { site: about === 'all' ? EXAMPLE_SITE : about[0] } : {}) } : undefined;
  rows.push({ id: r.id, group: at[0], where: at[1], claim: r.public_claim, kind: r.status === 'SOURCED' ? 'sourced' : 'calculated', ...(r.status === 'DERIVED' ? { how: r.public_calculation } : {}), sources, sites: about, ...(show ? { show } : {}) });
}
if (errors.length) { for (const e of errors) console.error(e); process.exit(1); }
const groups = ORDER.map(name => ({ name, rows: rows.filter(r => r.group === name).map(r => ({ ...r, group: undefined })) })).filter(g => g.rows.length);
writeFileSync(OUT, JSON.stringify({ generated_by: 'web/scripts/build-claims.mjs', groups }, null, 1) + '\n');
console.log(`wrote ${rows.length} claims (${rows.filter(r => r.kind === 'sourced').length} sourced, ${rows.filter(r => r.kind === 'calculated').length} calculated)`);
for (const g of groups) console.log(`  ${g.name}: ${g.rows.length}`);
