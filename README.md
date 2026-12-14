# Data Center Water Map

EEPS 0830 "Water in Our World" final project (Brown University) by Justin and CJ.

An interactive map of the 79 largest US AI data centers against monthly watershed water stress. For each site it shows how much water it uses on site, what share of its watershed's typical monthly streamflow that is, and how both change with cooling design (current, all evaporative, all dry) and with planned growth. Users can also drop a hypothetical data center anywhere in the lower 48.

The full methods, every source and every decision are in the project's methods doc (shared separately).

## What's in the repo

| Path | What it is |
|---|---|
| `data/processed/` | **The three files the map loads.** `watersheds.geojson` (2,119 HUC8 watersheds with monthly stress and typical flow), `data_centers.geojson` (79 sites with power, cooling, water and share of flow), `constants.json` (rates shared by the script and the map) |
| `data/reference/` | Files we compiled, each with its sources: geocodes, Epoch cooling types, operator-reported water (`measured_water_2025.csv`), site-specific operator statements about water use (`operator_statements.csv`), site-specific cooling evidence (`cooling_overrides.csv`), a one-row-per-site evidence summary (`site_evidence.csv`), and the power-grid files for indirect water: each site's grid with its source (`site_balancing_authority.csv`), water per kWh by grid (`ba_water_factors.csv`), each grid's electricity and water by fuel (`ba_fuel_mix.csv`) and the approximate grid of every watershed (`huc8_balancing_authority.csv`); the last three are built by the `grid` stage |
| `data/raw/epoch/`, `data/raw/pnnl/` | Downloaded datasets, unchanged |
| `data/raw/census/`, `scripts/state_borders.py` | Census Bureau state shapes, and the script that turns them into the map's border lines (`data/processed/state_borders.geojson`, drawing only) |
| `scripts/process_data.py` | One script from raw files to the processed outputs; every source is cited in its header |

## The interactive map (`web/`)

A static web app (Vite + React + TypeScript, Leaflet, Recharts) that loads the three processed files plus two small
derived files (`yearly_power.json`, `climate.json`). Live site: deployed to GitHub Pages by `.github/workflows/deploy.yml`
on every push to `main` (URL: https://justind2022.github.io/data-center-water-map/ once Pages is enabled).

```
cd web
npm install
npm test        # reproduces the methods-doc totals from data/processed
npm run dev     # http://localhost:5173
npm run build   # static site in web/dist
```

What it does: monthly stress choropleth with a play button; the 79 sites with evidence badges; a site panel with the
share of typical monthly flow and stress before/after; cooling and power scenarios and a 2022-2030 build-out slider;
drop-a-data-center with side-by-side comparison; a siting layer that colors every watershed by the impact of a chosen
data center; an optional seasonal water-use model (Li et al. 2023 wet-bulb curve on ERA5 climate normals); a Findings
page with exportable figures and a CSV; case studies; a Methods and sources page with the
calculation for each site on the map in one sortable table (CSV download), where every number on the map comes
from, limitations and every source; an Overview page with the project's goals; an
About page with team contributions and the AI disclosure.
Every control is in the URL, so any view can be shared or re-opened.

Extra scripts: `scripts/yearly_power.py` (IT power by year-end from the Epoch timelines), `scripts/climate_normals.py`
(Open-Meteo ERA5 monthly wet-bulb normals, water years 2010-2020; cached in `data/work/climate_cache/`),
`scripts/assemble_climate.py` (rebuilds `climate.json` from the cache).

The web app's code was written with AI coding assistance under the team's direction, with the course instructor's
approval; data, methods, assumptions, analysis choices and all narrative text are the team's own.

## Big raw files

Three raw files are over GitHub's 100 MB limit, so they are attached to the [**raw-data** Release](../../releases/tag/raw-data) instead. You only need them to rerun the script, not to build the map. Put them back at:

- `data/raw/usgs/sui_iwa-assessment-outputs-conus-2025_CONUS_200910-202009_wide.csv`
- `data/raw/usgs/strflow_iwa-assessment-outputs-conus-2025_CONUS_200910-202009_wide.csv`
- `data/raw/watershed_boundaries/102020_wbd_hu12.gdb.zip` (attached in two parts; rejoin with `cat 102020_wbd_hu12.gdb.zip.part-* > 102020_wbd_hu12.gdb.zip`)

The power-grid water data isn't in the Release: `--stage grid` downloads it into `data/raw/siddik2024/` (git-ignored) the first time it runs:

- Hourly water intensity by balancing authority, 2022 (`WaterIMPACT_data/Water IMPACT-Data_Consumption_2022_v1.1.csv`) the matching generation file, and the ID table, from [HydroShare](https://www.hydroshare.org/resource/2f54448714554f83b9655da108f0fd3f/)
- Balancing authority names: EIA-930 Reference Tables
- Grid boundaries: public copies of HIFLD Control Areas and Electric Retail Service Territories (URLs in `scripts/process_data.py`)

## Rerunning the pipeline

```
pip install pandas geopandas shapely pyogrio numpy scipy openpyxl   # Python 3.9+
python3 scripts/process_data.py            # all stages
python3 scripts/process_data.py --stage grid    # rebuild the power-grid water factors (downloads ~320 MB on first use)
python3 scripts/process_data.py --stage final   # just recompute outputs from cached work files
```

## How each site's water is set

1. **Verified (25 sites):** the operator's own figure for the same buildings. Reported for 10 (Google 2026 Environmental Report; SpaceX for Colossus 1); a quoted, site-specific statement or projection for 15 (`operator_statements.csv`), 10 of which say cooling uses no water.
2. **Operator-measured rate (20):** Epoch IT power x 50% utilization x a rate the operator measured (Google pooled, Meta fleet, AWS regional WUE).
3. **Cooling evidence + published rate (22):** EPRI's rate for the documented cooling type (Microsoft Goodyear's first three buildings use Microsoft's Phoenix-area withdrawal rate instead).
4. **Generic (12, all planned):** the LBNL US-average rate.

Every operating site is in tiers 1-3. Field-by-field definitions are in the methods doc.

## Indirect water (at power plants)

IT electricity x PUE 1.4 (LBNL 2024) x the water consumed per kWh by the power plants supplying the site's regional grid (Siddik et al. 2024, 2022 data, imports included). Hydropower reservoir evaporation is excluded; `indirect_with_reservoir_gal_yr_*` keeps the figure that includes it, for reference. Real sites use the grid at their exact location; dropped sites use the approximate grid of their watershed. Indirect water is never added to share of flow or stress.

## Main sources and licenses

- Epoch AI, *AI data centers* (CC BY 4.0) - https://epoch.ai/data/ai-data-centers
- USGS National Water Availability Assessment Data Companion: SUI and streamflow, water years 2010-2020 (public domain)
- USGS Watershed Boundary Dataset, Oct 2020 (public domain)
- EPRI (2025), *Fresh water consumption in data centers*; Shehabi et al. (2024), LBNL *US data center energy usage report*
- Siddik et al. (2024), *Spatially and temporally detailed water and carbon footprints of U.S. electricity generation and use*, https://doi.org/10.1029/2024WR038350; data CC BY 4.0 on HydroShare. Grid boundaries: HIFLD. Grid names: U.S. EIA
- Operator reports: Google 2026 Environmental Report, Meta 2026 Sustainability Report, AWS state fact sheets, SpaceX Mid-South page
- Geocodes: U.S. Census Geocoder and OpenStreetMap Nominatim (geocoded points derived from OpenStreetMap data, (c) OpenStreetMap contributors, ODbL)
