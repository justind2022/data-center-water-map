// Builds web/src/content/claims.json: "Where every number on the map comes from" on the Methods and sources page.
// Input: docs/claims_audit.csv (the team's internal audit, not in the repo). Only rows about the map whose status is SOURCED
// or DERIVED are published, using the public_claim and public_calculation columns; internal notes never leave the audit.
// Citations come from src/content/sources.json, so run `npm run sources` first. Run from web/: npm run claims
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const AUDIT = join(ROOT, 'docs', 'claims_audit.csv');
const OUT = join(ROOT, 'web', 'src', 'content', 'claims.json');
if (!existsSync(AUDIT)) { console.error(`${AUDIT} not found. claims.json was left as it is.`); process.exit(1); }
const { entries } = JSON.parse(readFileSync(join(ROOT, 'web', 'src', 'content', 'sources.json'), 'utf8'));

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
const ORDER = ['Overview panel', 'Controls', 'Legend', 'Cooling types', 'Hover boxes', 'Background map', 'Site panel: numbers', 'Site panel: evidence and sources', 'Your own site'];

/** "Shehabi, A., Smith, S. J., & … (2024). Title." -> "Shehabi et al. (2024). Title" */
function shortCitation(c) {
  const m = c.match(/^(.*?) \((\d{4}|n\.d\.)[^)]*\)\.\s*(.*)$/); if (!m) return c;
  const [, who, year, rest] = m; const names = [...who.matchAll(/(?:^|, (?:& )?)([A-Z][^,.&]+), [A-Z]\./g)].map(x => x[1]);
  const author = !names.length ? who.replace(/\.$/, '') : names.length === 1 ? names[0] : names.length === 2 && !/et al/.test(who) ? `${names[0]} & ${names[1]}` : `${names[0]} et al.`;
  return `${author} (${year}). ${rest.split(/(?<![A-Z])\. |\? /)[0].replace(/ \[.*$/, '').replace(/ \(accessed.*$/, '').replace(/\.$/, '')}`;
}
const errors = [];
const rows = [];
for (const r of parseCsv(readFileSync(AUDIT, 'utf8').replace(/^﻿/, ''))) {
  const at = place(r.location); if (!at || !['SOURCED', 'DERIVED'].includes(r.status) || !r.public_claim) continue;
  const sources = r.source.split(' | ').filter(Boolean).map(s => {
    const url = s.match(/(https?:\/\/\S+)$/)?.[1]; const e = entries.find(x => x.url === url);
    if (!e) { errors.push(`${r.id}: ${url} is not in the sources list`); return null; }
    const pages = s.slice(e.citation.replace(/\.$/, '').length).match(/^, (.+?)\. https?:/)?.[1];
    return { short: shortCitation(e.citation) + (pages ? `, ${pages}` : ''), citation: e.citation, url };
  }).filter(Boolean);
  if (r.status === 'SOURCED' && !sources.length) errors.push(`${r.id}: sourced, but no source`);
  if (r.status === 'DERIVED' && !r.public_calculation) errors.push(`${r.id}: calculated, but no calculation given`);
  if (!ORDER.includes(at[0])) errors.push(`${r.id}: unknown group ${at[0]}`);
  rows.push({ id: r.id, group: at[0], where: at[1], claim: r.public_claim, kind: r.status === 'SOURCED' ? 'sourced' : 'calculated', ...(r.status === 'DERIVED' ? { how: r.public_calculation } : {}), sources });
}
if (errors.length) { for (const e of errors) console.error(e); process.exit(1); }
const groups = ORDER.map(name => ({ name, rows: rows.filter(r => r.group === name).map(r => ({ ...r, group: undefined })) })).filter(g => g.rows.length);
writeFileSync(OUT, JSON.stringify({ generated_by: 'web/scripts/build-claims.mjs', groups }, null, 1) + '\n');
console.log(`wrote ${rows.length} claims (${rows.filter(r => r.kind === 'sourced').length} sourced, ${rows.filter(r => r.kind === 'calculated').length} calculated)`);
for (const g of groups) console.log(`  ${g.name}: ${g.rows.length}`);
