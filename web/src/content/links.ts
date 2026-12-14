import type { SiteProps } from '../data/types';

/** Links for rates and constants, in one place. Full citations: scripts/citations.json (the Sources list). */
export const GOOGLE = 'https://sustainability.google/reports/google-2026-environmental-report/';
export const META = 'https://sustainability.atmeta.com/asset/2026-sustainability-report/';
export const AWS_OHIO = 'https://sustainability.aboutamazon.com/aws-sustainability-fact-sheets/aws-fact-sheet-ohio.pdf';
export const AWS_NA = 'https://sustainability.aboutamazon.com/aws-sustainability-fact-sheets/aws-fact-sheet-indiana.pdf';
export const EPRI = 'https://restservice.epri.com/publicdownload/000000003002033251/0/Product';
export const LBNL = 'https://doi.org/10.71468/P1WC7Q';
export const EPOCH = 'https://epoch.ai/data/ai-data-centers';
export const USGS = 'https://doi.org/10.5066/P1CFYEHO';
export const SIDDIK = 'https://doi.org/10.1029/2024WR038350';
export const WATER_IMPACT = 'https://www.hydroshare.org/resource/2f54448714554f83b9655da108f0fd3f/';
export const WATERSHEDS = 'https://www.sciencebase.gov/catalog/item/67082a0fd34e969edc5a1cca';
export const HIFLD_GRIDS = 'https://services.arcgis.com/jDGuO8tYggdCCnUJ/arcgis/rest/services/HIFLD_control_areas_geojson/FeatureServer/0';
export const HIFLD_UTILITIES = 'https://services3.arcgis.com/OYP7N6mAJJCyH6hd/arcgis/rest/services/Electric_Retail_Service_Territories_HIFLD/FeatureServer/0';
export const EPA = 'https://www.epa.gov/watersense/statistics-and-facts';
export const NIST = 'https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8';
export const SUI = 'https://water.usgs.gov/nwaa-data/data/integrated-water-availability/iwa-assessment-outputs-conus-2025/sui/sui_iwa-assessment-outputs-conus-2025_README.html';
export const WATERSHED_NAMES = 'https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/4';
export const MS_FACTS = 'https://cdn-dynmedia-1.microsoft.com/is/content/microsoftcorp/microsoft/msc/documents/presentations/CSR/2026-Microsoft-Environmental-Data-Fact-Sheet-PDF.pdf';
export const MS_ARIZONA = 'https://local.microsoft.com/wp-content/uploads/2025/10/Microsoft-datacenters-in-Arizona.pdf';
export const GOODYEAR_CITY = 'https://www.aztechcouncil.org/microsoft-agrees-to-make-data-centers-air-cooled-amid-water-infrastructure-challenges-in-goodyear/';

/** Where a site's water rate comes from (for a verified site: the figure or statement its rate is worked back from). */
export function rateSource(p: SiteProps): { name: string; url: string } {
  if (p.verified_kind === 'reported') return { name: p.reported_source!.includes('spacex') ? 'SpaceX' : 'Google 2026', url: p.reported_source! };
  if (p.verified_kind === 'statement') return { name: 'Statement', url: p.statement_url! };
  if (p.name === 'Microsoft Goodyear') return { name: 'Microsoft', url: MS_FACTS };
  if (p.cooling_class === 'evaporative_google_pooled') return { name: 'Google 2026', url: GOOGLE };
  if (p.evidence_tier === 2) return p.rate_basis?.startsWith('Meta') ? { name: 'Meta 2026', url: META } : { name: 'AWS 2026', url: p.rate_basis?.includes('Ohio') ? AWS_OHIO : AWS_NA };
  return p.evidence_tier === 3 ? { name: 'EPRI 2025', url: EPRI } : { name: 'LBNL 2024', url: LBNL };
}
