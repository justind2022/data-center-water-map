// Copies the processed data files the app loads into public/data/ (gitignored; rebuilt on dev/build).
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '../../data/processed');
const dst = resolve(here, '../public/data');
mkdirSync(dst, { recursive: true });
const files = ['watersheds.geojson', 'data_centers.geojson', 'constants.json', 'yearly_power.json', 'climate.json', 'ba_fuel_mix.json', 'state_borders.geojson'];
for (const f of files) {
  const p = resolve(src, f);
  const out = f.replace(/\.geojson$/, '.json'); // Pages compresses .json reliably
  if (existsSync(p)) { copyFileSync(p, resolve(dst, out)); console.log('synced', f, '->', out); }
  else console.warn('missing (optional until generated):', f);
}
