import type { Climate, Constants, Dataset, GridMix, Site, SiteProps, WatershedCollection, YearlyPower } from './types';

async function getJson<T>(name: string): Promise<T> {
  const r = await fetch(`${import.meta.env.BASE_URL}data/${name}`);
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r.json();
}

export function buildDataset(raw: {
  sitesFc: { features: { geometry: { coordinates: [number, number] }; properties: SiteProps }[] };
  watersheds: WatershedCollection; constants: Constants; yearly: YearlyPower; climate: Climate | null; gridMix: GridMix;
}): Dataset {
  const sites: Site[] = raw.sitesFc.features.map(f => ({ p: f.properties, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));
  const siteById = new Map(sites.map(s => [s.p.id, s]));
  const wsByHuc8 = new Map(raw.watersheds.features.map(f => [f.properties.huc8, f.properties]));
  return { sites, siteById, watersheds: raw.watersheds, wsByHuc8, constants: raw.constants, yearly: raw.yearly, climate: raw.climate, gridMix: raw.gridMix };
}

export async function loadDataset(): Promise<Dataset> {
  const [sitesFc, watersheds, constants, yearly, climate, gridMix] = await Promise.all([
    getJson<{ features: { geometry: { coordinates: [number, number] }; properties: SiteProps }[] }>('data_centers.json'),
    getJson<WatershedCollection>('watersheds.json'),
    getJson<Constants>('constants.json'),
    getJson<YearlyPower>('yearly_power.json'),
    getJson<Climate>('climate.json').catch(() => null),
    getJson<GridMix>('ba_fuel_mix.json'),
  ]);
  return buildDataset({ sitesFc, watersheds, constants, yearly, climate, gridMix });
}
