export type Monthly = (number | null)[]; // 12 values, January first

export interface SiteProps {
  id: string; name: string; owner: string | null; users: string | null; address: string | null;
  status: 'operating' | 'planned';
  mw_current: number; mw_planned: number; planned_by: string | null;
  huc8: string; huc8_name: string; geocode_method: string;
  epoch_cooling: string; cooling_class: string; wue_l_per_kwh: number;
  rate_basis: string | null; rate_source: string | null;
  direct_gal_yr_current: number; direct_gal_yr_planned: number;
  indirect_gal_yr_current: number; indirect_gal_yr_planned: number; // at power plants, excluding reservoir evaporation
  indirect_with_reservoir_gal_yr_current: number; indirect_with_reservoir_gal_yr_planned: number; // reference only
  ba: string; ba_name: string; ba_factor_l_per_kwh: number; // grid (balancing authority) at the site's exact location
  ba_basis: 'HIFLD control area' | 'retail utility' | 'company-utility-press';
  pct_flow_current: Monthly | null; pct_flow_planned: Monthly | null;
  cooling_label: 'Evaporative' | 'Dry' | 'Hybrid' | 'Not published';
  evidence_tier: 1 | 2 | 3 | 4;
  wue_class_l_per_kwh: number; verified: boolean; reported_is_context: boolean;
  water_basis: 'reported' | 'estimated'; shown_gal_yr: number; pct_flow_shown: Monthly | null;
  reported_gal_yr: number | null; reported_year: number | null; reported_location: string | null;
  reported_scope: string | null; reported_source: string | null; pct_flow_reported: Monthly | null;
  verified_kind: 'reported' | 'statement' | null; // the operator's own figure: metered/reported, or stated/projected
  statement_kind: 'statement' | 'projected' | null; statement_year: number | null; statement_by: string | null; statement_quote: string | null;
  statement_url: string | null; statement_scope: string | null; statement_note: string | null; statement_note_url: string | null; statement_gal_yr: number | null;
  pre_ai_year: number | null; pre_ai_mgal: number | null; pre_ai_share: number | null; pre_ai_source: string | null; pre_ai_source_url: string | null; // campus water before Epoch's first AI building
  cooling_evidence: string | null; cooling_sources: string[] | null; // better evidence than Epoch’s class, where we have it
}
export interface Site { p: SiteProps; lon: number; lat: number }

export interface WatershedProps {
  huc8: string; outlet_name: string; upstream_km2: number; sui: Monthly; median_flow_gal: Monthly;
  ba: string; ba_name: string; ba_factor_l_per_kwh: number; // approximate grid region, for dropped sites' indirect water only
}
export interface WatershedFeature { type: 'Feature'; properties: WatershedProps; geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon }
export interface WatershedCollection { type: 'FeatureCollection'; features: WatershedFeature[] }

export interface Constants {
  wue_low_l_per_kwh: number; wue_typical_l_per_kwh: number; wue_high_l_per_kwh: number;
  pue: number; utilization: number; size_presets_mw: number[];
  liters_per_gallon: number; wue_google_evap_pooled_l_per_kwh: number;
}
export type FuelGroup = 'nuclear' | 'coal' | 'gas' | 'hydro' | 'wind+solar' | 'other';
/** One grid's electricity use by fuel, and its water factor by fuel: fractions in the order of GridMix.fuel_groups. */
export interface FuelMix { name: string; l_per_kwh: number; power: number[]; water: number[] }
export interface GridMix { year: number; fuel_groups: FuelGroup[]; grids: Record<string, FuelMix> }
export interface YearlyPower { years: number[]; sites: Record<string, number[]>; total_mw: number[] }

export interface SiteClimate { twb: number[]; tdb: number[]; f_hot: number[]; elev_m?: number }
export interface GridCell { lat: number; lon: number; twb: number[]; tdb: number[] }
export interface Climate {
  source: string; period: string; threshold_c: number; grid_step_deg: number;
  sites: Record<string, SiteClimate>; grid: GridCell[];
}

export interface Dataset {
  sites: Site[]; siteById: Map<string, Site>;
  watersheds: WatershedCollection; wsByHuc8: Map<string, WatershedProps>;
  constants: Constants; yearly: YearlyPower; climate: Climate | null; gridMix: GridMix;
  stateBorders: GeoJSON.FeatureCollection | null; // drawing only (US Census Bureau 2024)
}
