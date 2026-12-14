// Builds web/src/content/sources.json, the reference list on the Project info page.
// Inputs (nothing is hand-typed here except ABOUT_ONLY below):
//   1. the "## Sources" section of docs/methods.md, by its bold subheadings
//   2. every URL in the source columns of data/reference/*.csv not already covered by (1)
//   3. ABOUT_ONLY: sources the About page cited before this list existed that docs/methods.md doesn't list yet
// Run from web/: node scripts/build-sources.mjs   (or npm run sources)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'web', 'src', 'content', 'sources.json');
export const GROUPS = ['Datasets', 'Water use rates and constants', 'Grid and power data', 'Site-specific sources', 'Validation'];

// methods.md subheading -> group. Subheadings not listed are left out (reported when the script runs).
const SECTION_GROUP = {
  'Datasets used': 'Datasets',
  'Geocoding': 'Datasets',
  'Constants': 'Water use rates and constants',
  'Operator-reported water (rates and checks)': 'Water use rates and constants',
  'Site-specific cooling and water evidence': 'Site-specific sources',
  'Grid regions (sites in overlapping control areas; full list in site_balancing_authority.csv)': 'Site-specific sources',
  'Validation': 'Validation',
};
// Entries in those sections that belong to the grid group instead (matched on citation text).
const GRID = [/^Siddik.*Water IMPACT/, /^(HIFLD|Homeland Infrastructure)/, /^Siddik.*Water Resources Research/, /^Masanet/, /^U\.S\. Energy Information Administration/];

// Cited on the About page before this list existed, but not (yet) in docs/methods.md. URLs only where About gave one.
const ABOUT_ONLY = [
  { group: 'Water use rates and constants', citation: 'Li, P., Yang, J., Islam, M. A., & Ren, S. (2023). Making AI less “thirsty”: Uncovering and addressing the secret water footprint of AI models. arXiv:2304.03271.', url: null },
  { group: 'Water use rates and constants', citation: 'Han, Y., Li, P., Wierman, A., & Ren, S. (2026). Small bottle, big pipe: Quantifying and addressing the impact of data centers on public water systems. arXiv:2603.02705.', url: 'https://arxiv.org/abs/2603.02705' },
  { group: 'Datasets', citation: 'Open-Meteo historical weather API (ERA5 / ERA5-Land reanalysis; Hersbach et al. 2020). Used for the seasonal model’s wet-bulb temperatures.', url: null },
  { group: 'Grid and power data', citation: 'U.S. Energy Information Administration. EIA-930 Reference Tables (balancing authority names).', url: null },
  { group: 'Datasets', citation: 'U.S. Census Bureau. (2025). Cartographic boundary files, 2024: States, 1:20,000,000 [Data set]. Used only to draw state borders.', url: 'https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_20m.zip' },
  { group: 'Datasets', citation: 'Basemap tiles © Esri, HERE, Garmin, © OpenStreetMap contributors (Esri World Light Gray Canvas).', url: null },
];

const URL_RE = /https?:\/\/[^\s)>\]]+[^\s)>\].,;]/g;
const norm = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/[/.;,]+$/, '').toLowerCase();
const clean = s => s
  .replace(/\[([^\]]*)\]\((https?:[^)]+)\)/g, '$1')     // [text](url) -> text
  .replace(/<https?:[^>]+>/g, '')                        // <url> -> (dropped; kept as the link)
  .replace(/https?:\/\/\S+/g, '')                        // bare url
  .replace(/\\([[\]_*])/g, '$1').replace(/\*/g, '')      // markdown escapes and emphasis
  .replace(/\bfrom\s*(?=[.;]|$)/g, '').replace(/\s*\b[A-Z][a-z]+:\s*(?=[.;]|$)/g, '') // labels left dangling by a removed link
  .replace(/\s+([.,;)])/g, '$1').replace(/\(\s*\)/g, '').replace(/[\s.;,]+$/, '.').replace(/\s{2,}/g, ' ').trim();

const entries = [];
const seen = new Set();
const add = (e) => {
  const urls = e.urls ?? (e.url ? [e.url] : []);
  if (urls.length && urls.every(u => seen.has(norm(u)))) return false;
  urls.forEach(u => seen.add(norm(u)));
  entries.push({ group: e.group, citation: e.citation, url: urls[0] ?? null, ...(urls.length > 1 ? { more: urls.slice(1) } : {}), from: e.from });
  return true;
};

// 1. docs/methods.md
const md = readFileSync(join(ROOT, 'docs', 'methods.md'), 'utf8');
const sources = md.slice(md.indexOf('\n## Sources'));
let section = null; const skipped = new Map();
for (const line of sources.split('\n')) {
  const h = line.match(/^\*\*(.+)\*\*\s*$/);
  if (h) { section = h[1].replace(/\\_/g, '_'); continue; }
  const item = line.match(/^[-*] (.+)$/);
  if (!item || !section) continue;
  const raw = item[1].replace(/\\_/g, '_');
  const group = SECTION_GROUP[section];
  if (!group) { skipped.set(section, (skipped.get(section) ?? 0) + 1); continue; }
  const citation = (section.startsWith('Grid regions') ? 'Grid region (balancing authority) for ' : '') + clean(raw);
  add({ group: GRID.some(r => r.test(citation)) ? 'Grid and power data' : group, citation, urls: [...raw.matchAll(URL_RE)].map(m => m[0]), from: 'docs/methods.md' });
}

// 2. data/reference/*.csv (simple CSV parser: quoted fields with commas)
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
const refDir = join(ROOT, 'data', 'reference');
const fromCsv = [];
for (const file of readdirSync(refDir).filter(f => f.endsWith('.csv')).sort()) {
  for (const r of parseCsv(readFileSync(join(refDir, file), 'utf8'))) {
    for (const [col, val] of Object.entries(r)) {
      if (!/source/.test(col)) continue;
      for (const u of val.match(URL_RE) ?? []) {
        if (seen.has(norm(u))) continue;
        const who = (r.site ?? r.name ?? '').replace(/\bCoreweave\b/g, 'CoreWeave');
        const what = file === 'site_balancing_authority.csv' ? `Grid region (balancing authority) for ${who}` : col === 'rate_source_url' ? `Water use rate for ${who}` : file === 'cooling_overrides.csv' ? `Cooling evidence for ${who}` : file === 'operator_statements.csv' ? `Water use statement for ${who}` : col === 'pre_ai_source_url' ? r.pre_ai_source.replace(/,? p\. \d+/, '') : `Source for ${who}`;
        const host = new URL(u).hostname.replace(/^www\./, '');
        if (add({ group: 'Site-specific sources', citation: `${what}: ${host}.`, url: u, from: `data/reference/${file}` })) fromCsv.push(u);
      }
    }
  }
}

// 3. About-only
for (const e of ABOUT_ONLY) add({ ...e, from: 'About page (not yet in docs/methods.md)' });

entries.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group));
writeFileSync(OUT, JSON.stringify({ generated_by: 'web/scripts/build-sources.mjs', groups: GROUPS, entries }, null, 1) + '\n');

console.log(`wrote ${entries.length} sources to ${OUT}`);
for (const g of GROUPS) console.log(`  ${g}: ${entries.filter(e => e.group === g).length}`);
console.log(`  added from CSVs only: ${fromCsv.length}`);
for (const [s, n] of skipped) console.log(`  left out (methods.md "${s}"): ${n}`);
const missing = entries.filter(e => !e.url);
console.log(`missing URL (${missing.length}):`); for (const e of missing) console.log(`  [${e.group}] ${e.citation}`);
