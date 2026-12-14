// Builds web/src/content/sources.json, the reference list on the Methods and sources page.
//
// Two halves that check each other:
//   1. It collects every URL the project cites: docs/methods.md ("## Sources", minus "Considered, tested and not used"
//      and "Context"), every source column of data/reference/*.csv, and the app code (web/src/**/*.ts, *.tsx).
//   2. scripts/citations.json holds the full citation (author, year, title, publisher) for each one, written by hand.
// The published list is only what the map uses. A citation marked "off_map" (planned sites, hidden or unwritten pages, cross-checks and validation) is kept
// in citations.json with the reason, but left out of the list; the run fails if the map starts using one.
// A collected URL with no citation, or a citation nothing uses, is reported and fails the run, so the list can't drift.
// Run from web/: npm run sources   (docs/methods.md is optional: without it, citations marked by it are kept as they are)
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shortCitation } from './short-citation.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT = join(ROOT, 'web', 'src', 'content', 'sources.json');
const GROUPS = ['Datasets', 'Water use rates and constants', 'Grid and power data', 'Site-specific sources', 'Validation'];

/** Not sources: map tile addresses (Esri is cited by hand), local addresses, our own repo and site. */
const IGNORE = /\/tile\/\{z|^https?:\/\/localhost|github\.com\/justind2022|justind2022\.github\.io/;
/** Cited in docs/methods.md but no longer usable or used, with the reason. */
const DROPPED = { 'https://neocloudgroup.com/registry/ctp-chester-va-coreweave': 'page removed (HTTP 410); nothing in the app uses it' };
/** Sources the app relies on without a link in code, CSVs or methods.md. Each needs a reason. */
const ALSO_USED = {
  'https://www.arcgis.com/home/item.html?id=ed712cb1db3e4bae9e85329040fb9a49': 'background map (tiles)',
  'https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_20m.zip': 'state borders (scripts/state_borders.py)',
  'https://open-meteo.com/en/docs/historical-weather-api': 'seasonal model (scripts/climate_normals.py)',
  'https://doi.org/10.1002/qj.3803': 'seasonal model (ERA5)',
  'https://arxiv.org/abs/2304.03271': 'seasonal model curve',
  'https://arxiv.org/abs/2603.02705': 'PUE comparison in the limitations',
  'https://www.eia.gov/electricity/930-content/EIA930_Reference_Tables.xlsx': 'grid names (scripts/process_data.py)',
  'https://cdn.openai.com/pdf/inference-energy-and-water-use.pdf': 'hydropower reservoir convention',
  'https://sustainability.aboutamazon.com/products-services/aws-cloud': 'AWS defines its rate as water withdrawn (limitations)',
};

const URL_RE = /https?:\/\/[^\s)>\]'"`}|]+[^\s)>\].,;'"`}|]/g;
const unescape = u => u.replace(/\\([_*[\]])/g, '$1');
const norm = u => unescape(u).replace(/^https?:\/\/(www\.)?/, '').replace(/[/.;,]+$/, '').toLowerCase();

// 1. collect
const cited = new Map(); // normalized url -> { url, from:Set }
const cite = (url, from) => { const u = unescape(url); if (IGNORE.test(u)) return; const k = norm(u); if (!cited.has(k)) cited.set(k, { url: u, from: new Set() }); cited.get(k).from.add(from); };

const methods = join(ROOT, 'docs', 'methods.md');
if (existsSync(methods)) {
  const md = readFileSync(methods, 'utf8'); let on = true;
  for (const line of md.slice(md.indexOf('\n## Sources')).split('\n')) {
    const h = line.match(/^\*\*(.+)\*\*\s*$/); if (h) on = !/^(Considered, tested|Context)/.test(h[1]);
    if (on) for (const u of line.match(URL_RE) ?? []) cite(u, 'docs/methods.md');
  }
}
/** Simple CSV parser: quoted fields with commas and line breaks. */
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
for (const file of readdirSync(refDir).filter(f => f.endsWith('.csv')).sort())
  for (const r of parseCsv(readFileSync(join(refDir, file), 'utf8')))
    for (const [col, val] of Object.entries(r)) if (/source|url/.test(col)) for (const u of val.match(URL_RE) ?? []) cite(u, `data/reference/${file}`);
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
for (const file of walk(join(ROOT, 'web', 'src')).filter(f => /\.tsx?$/.test(f) && !/\.test\./.test(f)))
  for (const u of readFileSync(file, 'utf8').match(URL_RE) ?? []) cite(u, relative(ROOT, file));
for (const [u, why] of Object.entries(ALSO_USED)) cite(u, why);
for (const u of Object.keys(DROPPED)) cited.delete(norm(u));

// Where a citation may appear and still be off the map: hidden or unwritten pages, planned sites' rows, the methods document.
const processed = JSON.parse(readFileSync(join(ROOT, 'data', 'processed', 'data_centers.geojson'), 'utf8')).features.map(f => f.properties);
const planned = new Set(processed.filter(p => !p.mw_current).map(p => p.name));
const usedByMap = new Set();
for (const file of readdirSync(refDir).filter(f => f.endsWith('.csv') && f !== 'site_evidence.csv'))
  for (const r of parseCsv(readFileSync(join(refDir, file), 'utf8')))
    if (!planned.has(r.name ?? r.site)) for (const [col, val] of Object.entries(r)) if (/source|url/.test(col) && !col.startsWith('corroboration')) for (const u of val.match(URL_RE) ?? []) usedByMap.add(norm(u));
for (const [k, v] of cited) if ([...v.from].some(f => f.startsWith('web/src/') && !f.endsWith('Cases.tsx'))) usedByMap.add(k);

// 2. match with the hand-written citations
const citations = JSON.parse(readFileSync(join(HERE, 'citations.json'), 'utf8'));
const byUrl = new Map(citations.flatMap(c => [c.url, ...(c.more ?? []), ...(c.aliases ?? [])].map(u => [norm(u), c])));
const uncited = [...cited].filter(([k]) => !byUrl.has(k)).map(([, v]) => v);
const usedBy = new Map(citations.map(c => [c, new Set()]));
for (const [k, v] of cited) if (byUrl.has(k)) for (const f of v.from) usedBy.get(byUrl.get(k)).add(f);
const unused = existsSync(methods) ? citations.filter(c => !usedBy.get(c).size) : [];
const badGroup = citations.filter(c => !GROUPS.includes(c.group));

const offMap = citations.filter(c => c.off_map);
const wronglyOff = offMap.filter(c => [c.url, ...(c.more ?? []), ...(c.aliases ?? [])].some(u => usedByMap.has(norm(u))));
// Every citation has a short, permanent id (citations.json), used in links like ?view=methods#source-lbnl-2024.
const badId = citations.filter((c, i) => !/^[a-z0-9-]+$/.test(c.id ?? '') || citations.findIndex(x => x.id === c.id) !== i);
/** Sources each site on the map uses: the shared calculation inputs, plus its own evidence. */
const SHARED = ['https://epoch.ai/data/ai-data-centers', 'https://doi.org/10.71468/P1WC7Q', 'https://doi.org/10.5066/P1CFYEHO', 'https://www.sciencebase.gov/catalog/item/67082a0fd34e969edc5a1cca', 'https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/4',
  'https://doi.org/10.1029/2024WR038350', 'https://www.hydroshare.org/resource/2f54448714554f83b9655da108f0fd3f/', 'https://www.epa.gov/watersense/statistics-and-facts',
  'https://water.usgs.gov/nwaa-data/data/integrated-water-availability/iwa-assessment-outputs-conus-2025/sui/sui_iwa-assessment-outputs-conus-2025_README.html'];
const EPRI = 'https://restservice.epri.com/publicdownload/000000003002033251/0/Product';
const gridSource = new Map(parseCsv(readFileSync(join(refDir, 'site_balancing_authority.csv'), 'utf8')).map(r => [r.site, r.source_url.match(URL_RE) ?? []]));
const csvUrls = (file, skip) => { const m = new Map(); for (const r of parseCsv(readFileSync(join(refDir, file), 'utf8'))) m.set(r.name, Object.entries(r).filter(([c]) => /source|url/.test(c) && !skip.test(c)).flatMap(([, v]) => v.match(URL_RE) ?? [])); return m; };
const coolingUrls = csvUrls('cooling_overrides.csv', /^$/), reportedUrls = csvUrls('measured_water_2025.csv', /^corroboration/), statedUrls = csvUrls('operator_statements.csv', /^corroboration/);
const sitesUsing = new Map(citations.map(c => [c, new Set()]));
for (const p of processed.filter(x => x.mw_current > 0)) {
  const urls = [...SHARED, ...(p.geocode_method.startsWith('census') ? ['https://geocoding.geo.census.gov/geocoder/'] : ['https://nominatim.openstreetmap.org/']), ...(gridSource.get(p.name) ?? []),
    ...(coolingUrls.get(p.name) ?? []), ...(reportedUrls.get(p.name) ?? []), ...(statedUrls.get(p.name) ?? []),
    ...(p.evidence_tier === 2 ? [p.rate_source] : p.evidence_tier === 3 ? [EPRI] : [])];
  for (const u of urls) { const c = byUrl.get(norm(u)); if (!c) { console.error(`${p.name}: no citation for ${u}`); process.exitCode = 1; } else if (!c.off_map) sitesUsing.get(c).add(p.id); }
}
/** Sources behind each site's cooling type: our own finding if there is one, else Epoch AI's review (same rule as the site panel). */
const coolingFor = new Map(citations.map(c => [c, new Set()]));
for (const p of processed.filter(x => x.mw_current > 0)) for (const u of p.cooling_sources?.length ? p.cooling_sources : ['https://epoch.ai/data/ai-data-centers']) {
  const c = byUrl.get(norm(u)); if (c && !c.off_map) coolingFor.get(c).add(p.id); else { console.error(`${p.name}: no citation for cooling source ${u}`); process.exitCode = 1; }
}
const entries = citations.filter(c => !c.off_map)
  .map(c => ({ id: c.id, group: c.group, short: shortCitation(c.citation), citation: c.citation, url: c.url, ...(c.more ? { more: c.more } : {}), used_for: c.used_for, sites: [...sitesUsing.get(c)].sort(), cooling: [...coolingFor.get(c)].sort(), from: [...usedBy.get(c)].sort().join('; ') }))
  .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.citation.localeCompare(b.citation, 'en'));
writeFileSync(OUT, JSON.stringify({ generated_by: 'web/scripts/build-sources.mjs', groups: GROUPS.filter(g => entries.some(e => e.group === g)), entries }, null, 1) + '\n');

console.log(`wrote ${entries.length} sources (${cited.size} URLs cited)`);
for (const g of GROUPS) console.log(`  ${g}: ${entries.filter(e => e.group === g).length}`);
for (const [u, why] of Object.entries(DROPPED)) console.log(`dropped: ${u} (${why})`);
const undated = entries.filter(e => /\(n\.d\.\)/.test(e.citation)); console.log(`no publication date on the page (${undated.length}):`); for (const e of undated) console.log(`  ${e.citation}`);
console.log(`kept out of the list (${offMap.length}):`); for (const c of offMap) console.log(`  ${c.off_map}: ${c.citation.slice(0, 80)}`);
for (const c of wronglyOff) console.error(`MARKED OFF THE MAP, BUT THE MAP USES IT: ${c.citation}`);
for (const v of uncited) console.error(`NO CITATION: ${v.url} (cited in ${[...v.from].join(', ')})`);
for (const c of unused) console.error(`CITATION NOT USED ANYWHERE: ${c.citation}`);
for (const c of badId) console.error(`MISSING OR REPEATED ID: ${c.citation}`);
for (const c of badGroup) console.error(`UNKNOWN GROUP "${c.group}": ${c.citation}`);
if (uncited.length || unused.length || badGroup.length || wronglyOff.length || badId.length) process.exit(1);
