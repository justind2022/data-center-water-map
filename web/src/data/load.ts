import type { Climate, Constants, Dataset, GridMix, Site, SiteProps, WatershedCollection, YearlyPower } from './types';
import { fixName } from './names';

async function getJson<T>(name: string): Promise<T> {
  const r = await fetch(`${import.meta.env.BASE_URL}data/${name}`);
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r.json();
}

export function buildDataset(raw: {
  sitesFc: { features: { geometry: { coordinates: [number, number] }; properties: SiteProps }[] };
  watersheds: WatershedCollection; constants: Constants; yearly: YearlyPower; climate: Climate | null; gridMix: GridMix; stateBorders?: GeoJSON.FeatureCollection | null;
}): Dataset {
  const sites: Site[] = raw.sitesFc.features.map(f => ({ p: { ...f.properties, name: fixName(f.properties.name), owner: f.properties.owner && fixName(f.properties.owner), ba_name: fixName(f.properties.ba_name) }, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));
  const siteById = new Map(sites.map(s => [s.p.id, s]));
  const watersheds: WatershedCollection = { ...raw.watersheds, features: raw.watersheds.features.map(f => ({ ...f, properties: { ...f.properties, outlet_name: fixName(f.properties.outlet_name), ba_name: fixName(f.properties.ba_name) } })) };
  const gridMix: GridMix = { ...raw.gridMix, grids: Object.fromEntries(Object.entries(raw.gridMix.grids).map(([k, g]) => [k, { ...g, name: fixName(g.name) }])) };
  const wsByHuc8 = new Map(watersheds.features.map(f => [f.properties.huc8, f.properties]));
  return { sites, siteById, watersheds, wsByHuc8, constants: raw.constants, yearly: raw.yearly, climate: raw.climate, gridMix, stateBorders: raw.stateBorders ?? null };
}

export async function loadDataset(): Promise<Dataset> {
  const [sitesFc, watersheds, constants, yearly, climate, gridMix, stateBorders] = await Promise.all([
    getJson<{ features: { geometry: { coordinates: [number, number] }; properties: SiteProps }[] }>('data_centers.json'),
    getJson<WatershedCollection>('watersheds.json'),
    getJson<Constants>('constants.json'),
    getJson<YearlyPower>('yearly_power.json'),
    getJson<Climate>('climate.json').catch(() => null),
    getJson<GridMix>('ba_fuel_mix.json'),
    getJson<GeoJSON.FeatureCollection>('state_borders.json').catch(() => null),
  ]);
  return buildDataset({ sitesFc, watersheds, constants, yearly, climate, gridMix, stateBorders });
}
