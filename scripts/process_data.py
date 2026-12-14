#!/usr/bin/env python3
"""
Data Center Water Map - processing pipeline.

Turns the raw datasets in data/raw/ into the three small files the map loads
(data/processed/): watersheds.geojson, data_centers.geojson, constants.json.

Run all stages:      python3 scripts/process_data.py
Run one stage:       python3 scripts/process_data.py --stage hydro|dc|geom|assign|grid|final
Stages save intermediate files in data/work/, so each can be re-run on its own.

SOURCES (every number below traces to one of these)
- Data centers: Epoch AI (2026), AI data centers. https://epoch.ai/data/ai-data-centers (CC BY 4.0).
  US sites only. IT power by date from data_center_timelines.csv; Epoch's water use estimates kept
  as a cross-check. Coordinates: data/reference/epoch_us_geocodes.csv (Census Geocoder, then
  OpenStreetMap Nominatim; see README_geocodes.md). Cooling type per site: data/reference/
  epoch_us_cooling.csv, read from each site's Epoch directory page (the CSV download omits it).
- Water stress (SUI) and streamflow: Miller et al. (2024), Water budget results for a water
  availability assessment across the conterminous United States for water years 2010-2020, USGS.
  https://doi.org/10.5066/P1CFYEHO  (files from the USGS NWAA Data Companion)
- Watershed boundaries: USGS Watershed Boundary Dataset, October 2020 version (ScienceBase item
  67082a0fd34e969edc5a1cca), the version the USGS water data are mapped to.
- WUE 0.2 and 2.8 L/kWh: EPRI (2025), Fresh Water Consumption in Data Centers (same 150 MW facility,
  liquid cooling + dry cooler vs. water-cooled chiller).
- WUE 0.36 L/kWh (typical, context only), utilization 50%, PUE 1.4: Shehabi et al. (2024),
  2024 United States Data Center Energy Usage Report, LBNL-2001637, https://doi.org/10.71468/P1WC7Q.
  Utilization = "average capacity utilization rate of 50%" (p. 6); PUE p. 47.
- Indirect water (at power plants) = IT kWh x PUE 1.4 x the site's grid factor (L per kWh of total electricity).
  Factors by balancing authority (BA): Siddik, Shehabi, Rao & Marston (2024), Water Resources Research 60(12),
  e2024WR038350, https://doi.org/10.1029/2024WR038350 (the method and data LBNL 2024 uses, p. 57), 2022,
  consumption-based (counts imports between BAs). Default = generation water only (column wci_zero: the authors'
  script sets hydropower water to 0); reference = with reservoir evaporation (wci_primary: all of a reservoir's
  evaporation goes to its dam's primary purpose, p. 5).
- BA boundaries: HIFLD Electric Retail Service Territories (each utility's BA) and HIFLD Control Areas.
  BA names: EIA-930 Reference Tables. Site-by-site BA with sources: data/reference/site_balancing_authority.csv.
- Streamflow units: strflow is mm/month over the TOTAL UPSTREAM drainage area. Verified: gives
  ~7,500 m3/s at the Columbia's mouth (USGS Circular 686: 262,000 cfs) and ~17,000-19,000 m3/s near
  the Mississippi's mouth (NPS: 600,000 cfs at New Orleans).
"""
import argparse
import collections
import json
from pathlib import Path

import numpy as np
import pandas as pd
import geopandas as gpd
import pyogrio
import shapely
import shapely.geometry

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
WORK = ROOT / "data" / "work"
OUT = ROOT / "data" / "processed"

WBD_ZIP = RAW / "watershed_boundaries" / "102020_wbd_hu12.gdb.zip"
WBD_DIR = WORK / "wbd"  # unzipped copy: reading straight from the zip is too slow for spatial lookups
WBD = str(WBD_DIR / "data" / "wbd" / "102020" / "102020_wbd_hu12.gdb")


def ensure_wbd():
    if not Path(WBD).exists():
        import zipfile
        zipfile.ZipFile(WBD_ZIP).extractall(WBD_DIR)
SUI_CSV = RAW / "usgs" / "sui_iwa-assessment-outputs-conus-2025_CONUS_200910-202009_wide.csv"
FLOW_CSV = RAW / "usgs" / "strflow_iwa-assessment-outputs-conus-2025_CONUS_200910-202009_wide.csv"
EPOCH = RAW / "epoch"
GEOCODES = ROOT / "data" / "reference" / "epoch_us_geocodes.csv"
COOLING = ROOT / "data" / "reference" / "epoch_us_cooling.csv"
OVERRIDES = ROOT / "data" / "reference" / "cooling_overrides.csv"
MEASURED = ROOT / "data" / "reference" / "measured_water_2025.csv"  # company-reported 2025 water by site  # operator-reported WUE for specific sites  # cooling type from each Epoch site page
STATEMENTS = ROOT / "data" / "reference" / "operator_statements.csv"  # site-specific statements or projections, quoted, one source each
AS_OF = "2026-12-04"  # "current" = latest Epoch timeline entry on or before this date

CONSTANTS = {
    "wue_low_l_per_kwh": 0.2,        # EPRI 2025, liquid cooling + dry cooler
    "wue_typical_l_per_kwh": 0.36,   # LBNL 2024, US average site WUE (2023); context only
    "wue_high_l_per_kwh": 2.8,       # EPRI 2025, water-cooled chiller
    "pue": 1.4,                      # LBNL 2024 p. 47: annual average PUE "falls from 1.6 in 2014 to 1.4 in 2023"
    "utilization": 0.5,              # LBNL 2024, average capacity utilization rate
    "size_presets_mw": [20, 100, 500],  # design choice for the slider, not data
    "liters_per_gallon": 3.785411784,
    "gallons_per_m3": 264.172052,
}
# Grid water factors (stage_grid). Raw files are git-ignored and downloaded on first use.
GRID_RAW = RAW / "siddik2024"
HYDROSHARE = "https://www.hydroshare.org/resource/2f54448714554f83b9655da108f0fd3f/data/contents/"  # CC BY 4.0
GRID_YEAR = 2022  # latest year in the dataset
GRID_FACTORS_CSV = GRID_RAW / "WaterIMPACT_data" / f"Water IMPACT-Data_Consumption_{GRID_YEAR}_v1.1.csv"
GRID_GENERATION_CSV = GRID_RAW / "WaterIMPACT_data" / f"Water IMPACT-Data_Generation_{GRID_YEAR}_v1.1.csv"
GRID_IDS_XLSX = GRID_RAW / "Input_Data" / "InputDataTables.xlsx"  # sheet "PCA Identity": HIFLD control area ID -> BA code
EIA930_XLSX = GRID_RAW / "EIA930_Reference_Tables.xlsx"
CONTROL_AREAS = GRID_RAW / "boundaries" / "hifld_control_areas.geojson"
RETAIL_AREAS = GRID_RAW / "boundaries" / "hifld_retail_territories.geojson"
CONTROL_AREAS_URL = "https://services.arcgis.com/jDGuO8tYggdCCnUJ/arcgis/rest/services/HIFLD_control_areas_geojson/FeatureServer/0"  # public copy; HIFLD Open is retired
RETAIL_AREAS_URL = "https://services3.arcgis.com/OYP7N6mAJJCyH6hd/arcgis/rest/services/Electric_Retail_Service_Territories_HIFLD/FeatureServer/0"  # public copy
GRID_SOURCE = f"Siddik et al. 2024, WRR 60(12) e2024WR038350; {GRID_FACTORS_CSV.name}"
BA_FACTORS = ROOT / "data" / "reference" / "ba_water_factors.csv"
BA_MIX = ROOT / "data" / "reference" / "ba_fuel_mix.csv"
SITE_BA = ROOT / "data" / "reference" / "site_balancing_authority.csv"  # compiled by hand, one source per site
HUC8_BA = ROOT / "data" / "reference" / "huc8_balancing_authority.csv"
MIN_BA_COVER = 0.20  # design choice: below this share of a HUC8, fall back to the next method
CONUS_HUC2 = [f"{i:02d}" for i in range(1, 19)]
DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]


# ---------------------------------------------------------------- grid
def download(url, path):
    import ssl, urllib.request
    try:
        import certifi
        ctx = ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        ctx = ssl.create_default_context()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".part")
    with urllib.request.urlopen(url, timeout=600, context=ctx) as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    tmp.rename(path)


def download_arcgis(url, path, fields, page, offset_deg=None):
    """All polygons of an ArcGIS feature layer as one GeoJSON file."""
    import urllib.parse
    feats = []
    while True:
        q = {"where": "1=1", "outFields": fields, "outSR": 4326, "f": "geojson", "orderByFields": "OBJECTID",
             "resultOffset": len(feats), "resultRecordCount": page}
        if offset_deg:
            q["maxAllowableOffset"] = offset_deg
        part = path.with_suffix(".page")
        download(f"{url}/query?{urllib.parse.urlencode(q)}", part)
        got = json.load(open(part)).get("features")
        part.unlink()
        if got is None:
            raise SystemExit(f"download failed: {url}")
        feats += got
        if not got:
            break
    json.dump({"type": "FeatureCollection", "features": feats}, open(path, "w"))


def ensure_grid_raw():
    for path in (GRID_FACTORS_CSV, GRID_GENERATION_CSV, GRID_IDS_XLSX):
        if not path.exists():
            print("downloading", path.name)
            download(HYDROSHARE + str(path.relative_to(GRID_RAW)).replace(" ", "%20"), path)
    if not EIA930_XLSX.exists():
        download("https://www.eia.gov/electricity/930-content/EIA930_Reference_Tables.xlsx", EIA930_XLSX)
    if not CONTROL_AREAS.exists():
        print("downloading", CONTROL_AREAS.name)
        download_arcgis(CONTROL_AREAS_URL, CONTROL_AREAS, "*", 10)
    if not RETAIL_AREAS.exists():
        print("downloading", RETAIL_AREAS.name)
        download_arcgis(RETAIL_AREAS_URL, RETAIL_AREAS, "ID,NAME,STATE,CNTRL_AREA", 100, 0.005)  # ~500 m, like our HUC8 outlines


FUEL_GROUPS = {"nuclear": ["nuclear"], "coal": ["coal"], "gas": ["gas"], "hydro": ["hydro"], "wind+solar": ["solar", "wind"],
               "other": ["oil", "other"]}  # EIA-930's "other" covers biomass, geothermal, storage and unknown


def fuel_mix(factors):
    """Electricity used in each BA by fuel, and the share of its wci_zero water factor that comes from each fuel.

    Power: the dataset's hourly consumption-based fuel shares, weighted by electricity use (same weights as the factor).
    Water: the dataset gives only each BA's total, so it is split with the dataset's own numbers, in two steps:
      a. Within a BA and month, hourly generation water = sum of fuel share x a fixed L/kWh per fuel (Siddik et al. 2024,
         p. 6), so least squares on the generation file returns those per-fuel rates exactly.
      b. Each hour's electricity use is a blend of the BA's own generation and its direct neighbors'. The blend is solved
         from the 13 published columns (8 fuel shares, 5 intensities), then each source's fuels get that source's rates.
    Checked once against EIA-930 interchange records (not used here): water shares agree within 0.01 points for every BA.
    """
    from scipy.optimize import lsq_linear, nnls
    fuels = ["coal", "gas", "nuclear", "oil", "hydro", "solar", "wind", "other"]
    cons_cols = [f"{x}_share_percent" for x in fuels[:-1]] + ["other"] + ["wci_primary", "wci_zero", "wwi", "wwi_zero", "ci"]
    gen_cols = [f"{x.capitalize()} share (%)" for x in fuels] + ["WCI (m3/MWh)", "WCI_NH (m3/MWh)", "WWI (m3/MWh)", "WWI_NH (m3/MWh)", "CI (tonnes/MWh)"]
    scale = np.r_[np.full(8, 0.01), [0.2, 1, 0.02, 0.02, 1]]  # shares to fractions; puts the 13 columns on similar scales
    g = pd.read_csv(GRID_GENERATION_CSV, usecols=["BA", "Datetime", "Total share"] + gen_cols)
    g = g[g["Total share"] > 0]
    month = g.Datetime.str[:2]
    rates, worst = {}, 0.0
    for key, d in g.groupby([g.BA, month]):
        share, total = d[gen_cols[:8]].to_numpy() / 100, d["WCI_NH (m3/MWh)"].to_numpy()
        used = [i for i in range(8) if fuels[i] != "hydro" and share[:, i].max() > 0]
        r = np.zeros(8)
        if used:
            r[used] = np.linalg.lstsq(share[:, used], total, rcond=1e-9)[0].clip(0)
            worst = max(worst, np.abs(share @ r - total).max())
        rates[key] = r
    if worst > 1e-6:
        raise SystemExit(f"per-fuel water rates do not reproduce the generation file (max error {worst:.2g} L/kWh)")
    hours = {b: (dict(zip(d.Datetime, range(len(d)))), d[gen_cols].to_numpy() * scale) for b, d in g.groupby("BA")}
    links = pd.read_excel(EIA930_XLSX, "BA Connections").groupby("BA Code")["Directly Interconnected BA Code"].apply(list)
    c = pd.read_csv(GRID_FACTORS_CSV, usecols=["balancing_authority", "date", "elec_cons", "total_share"] + cons_cols)
    c = c[c.elec_cons > 0]
    blank = c[c.total_share == 0]
    c = c[c.total_share > 0]
    negative = {"hours": int((c[cons_cols[:8]] < 0).any(axis=1).sum()), "BAs": c[(c[cons_cols[:8]] < 0).any(axis=1)].balancing_authority.nunique()}
    c[cons_cols[:8]] = c[cons_cols[:8]].clip(lower=0)
    rows, check = [], {}
    names = factors.set_index("ba").ba_name
    for b, d in c.groupby("balancing_authority"):
        sources = [x for x in [b] + links.get(b, []) if x in hours]
        power, water, used = np.zeros(8), np.zeros(8), 0.0
        for date, y, e in zip(d.date, d[cons_cols].to_numpy() * scale, d.elec_cons.to_numpy()):
            x = np.zeros((13, len(sources)))
            for i, s in enumerate(sources):
                at = hours[s][0].get(date)
                if at is not None:
                    x[:, i] = hours[s][1][at]
            try:
                w, left = nnls(x, y)
            except RuntimeError:  # rare: solver stalled
                w = lsq_linear(x, y, bounds=(0, np.inf)).x
                left = np.linalg.norm(x @ w - y)
            if left > 1e-3:
                raise SystemExit(f"could not trace the electricity used in {b} at {date}")
            water += e * sum(w[i] * x[:8, i] * rates[(s, date[:2])] for i, s in enumerate(sources) if w[i] > 0)
            power += e * y[:8]
            used += e
        check[b] = water.sum() / used
        for group, members in FUEL_GROUPS.items():
            at = [fuels.index(m) for m in members]
            rows.append((b, names[b], group, power[at].sum() / power.sum(), water[at].sum() / water.sum()))
    t = pd.DataFrame(rows, columns=["ba", "ba_name", "fuel_group", "power_share", "water_share"]).round({"power_share": 6, "water_share": 6})
    t["year"] = GRID_YEAR
    t["source"] = GRID_SOURCE + f" and {GRID_GENERATION_CSV.name}"
    t.to_csv(BA_MIX, index=False)
    p = t.pivot(index="ba", columns="fuel_group")
    fac = factors.set_index("ba").l_per_kwh_no_reservoir
    json.dump({"year": GRID_YEAR, "fuel_groups": list(FUEL_GROUPS), "grids": {
        b: {"name": names[b], "l_per_kwh": float(fac[b]), "power": [float(p.power_share[k][b]) for k in FUEL_GROUPS],
            "water": [float(p.water_share[k][b]) for k in FUEL_GROUPS]} for b in p.index}},
        open(OUT / "ba_fuel_mix.json", "w"), separators=(",", ":"), allow_nan=False)
    err = (pd.Series(check) / fac - 1).abs().mul(100).sort_values(ascending=False)
    print(f"grid: fuel mix for {len(p)} BAs; water by fuel adds up to the factor within {err.iloc[0]:.2f}% ({err.index[0]}); "
          f"over 2%: {err[err > 2].round(2).to_dict()}; negative fuel shares clipped: {negative}; "
          f"hours with use but no fuel data, left out: {len(blank)} {blank.balancing_authority.value_counts().to_dict()}")


def stage_grid():
    """Water used at power plants per kWh, by balancing authority (BA), and the BA of every HUC8."""
    ensure_grid_raw()
    # 1. Annual factors: hourly consumption-based intensity averaged with electricity use as weights, as in the
    #    authors' Water_IMPACT-Viz script. m3/MWh = L/kWh. Hours with zero or negative reported use are dropped.
    d = pd.read_csv(GRID_FACTORS_CSV, usecols=["balancing_authority", "wci_primary", "wci_zero", "elec_cons"])
    n = len(d)
    d = d[d.elec_cons > 0]
    w = d.assign(a=d.wci_zero * d.elec_cons, b=d.wci_primary * d.elec_cons).groupby("balancing_authority")[["a", "b", "elec_cons"]].sum()
    names = pd.read_excel(EIA930_XLSX, "BAs").set_index("BA Code")["BA Name"]
    f = pd.DataFrame({"ba": w.index, "ba_name": [names[b] for b in w.index],
                      "l_per_kwh_no_reservoir": (w.a / w.elec_cons).round(4).values,
                      "l_per_kwh_with_reservoir": (w.b / w.elec_cons).round(4).values})
    f["reservoir_share"] = (1 - f.l_per_kwh_no_reservoir / f.l_per_kwh_with_reservoir).round(4)
    f["year"] = GRID_YEAR
    f["source"] = GRID_SOURCE
    f.to_csv(BA_FACTORS, index=False)
    us = w.sum()
    print(f"grid: {len(f)} BAs ({n - len(d)} of {n} hours dropped); US use-weighted {us.a / us.elec_cons:.3f} without, "
          f"{us.b / us.elec_cons:.3f} with reservoirs (LBNL 2024, 2023 data: 4.35 with)")

    fuel_mix(f)

    # 2. One BA per HUC8, for dropped sites only (real sites use their exact location, SITE_BA).
    def clean(g):
        g = g.to_crs(5070)
        g["geometry"] = g.geometry.buffer(0)
        return g[~g.geometry.is_empty]
    known = set(f.ba)
    control = clean(gpd.read_file(CONTROL_AREAS))
    ids = pd.read_excel(GRID_IDS_XLSX, "PCA Identity").astype({"ID": str}).set_index("ID")["Balancing Authority Code"]
    control["ba"] = control.ID.astype(str).map(ids)
    control = control[control.ba.isin(known)][["ba", "geometry"]]
    retail = clean(gpd.read_file(RETAIL_AREAS)).rename(columns={"CNTRL_AREA": "ba"})
    # Federal power marketers are drawn over the local utilities; keep the local utility.
    retail = retail[~retail.NAME.fillna("").str.contains("WESTERN AREA POWER|BONNEVILLE POWER")]
    # HIFLD lists no BA for some utilities (mainly the Texas wires companies): use the control area covering most of them.
    blank = retail[retail.ba.eq("NOT AVAILABLE")].reset_index(drop=True)
    o = gpd.overlay(blank[["geometry"]].assign(i=blank.index), control, how="intersection")
    top = o.assign(a=o.area).sort_values("a").drop_duplicates("i", keep="last").set_index("i").ba
    blank["ba"] = blank.index.map(top)
    retail = pd.concat([retail[retail.ba.isin(known)], blank.dropna(subset=["ba"])])[["ba", "geometry"]]
    h8 = pd.concat([gpd.read_file(p) for p in sorted(WORK.glob("geom_*.geojson"))], ignore_index=True)
    h8 = clean(h8[h8.huc8.isin({h["huc8"] for h in json.load(open(WORK / "hydro.json"))})])
    h8["a"] = h8.area

    def majority(areas):  # BA covering the largest share of each HUC8, overlaps within one BA counted once
        areas = areas.dissolve("ba").reset_index()
        areas["geometry"] = areas.geometry.buffer(0)
        o = gpd.overlay(h8[["huc8", "a", "geometry"]], areas, how="intersection")
        o["s"] = o.area / o.a
        o = o.groupby(["huc8", "ba"], as_index=False).s.sum().sort_values(["s", "ba"], ascending=[False, True])
        return o.drop_duplicates("huc8").set_index("huc8")
    by_retail, by_control = majority(retail), majority(control)
    every = pd.concat([retail, control])
    rows = []
    for h in h8.itertuples():
        for method, t in (("retail utility areas", by_retail), ("control areas", by_control)):
            if h.huc8 in t.index and t.s[h.huc8] >= MIN_BA_COVER:
                rows.append((h.huc8, t.ba[h.huc8], round(min(1, t.s[h.huc8]), 4), method))
                break
        else:
            near = every.ba.iloc[int(np.argmin(every.distance(h.geometry.representative_point()).values))]
            rows.append((h.huc8, near, None, "nearest BA"))
    t = pd.DataFrame(rows, columns=["huc8", "ba", "majority_share", "method"]).sort_values("huc8")
    t.to_csv(HUC8_BA, index=False)
    print("grid: HUC8s by method", t.method.value_counts().to_dict())


# ---------------------------------------------------------------- hydro
def upstream_areas(attrs):
    """Total upstream drainage area (km2) for every HUC12, from the WBD drains-to (TOHUC) links."""
    area = dict(zip(attrs.HUC12, attrs.AREASQKM))
    to = dict(zip(attrs.HUC12, attrs.TOHUC))
    indeg = collections.Counter(t for t in to.values() if t in area)
    up = dict(area)
    queue = collections.deque(h for h in area if indeg[h] == 0)
    while queue:  # Kahn's algorithm; the few HUC12s in drainage loops keep their own area
        h = queue.popleft()
        t = to.get(h)
        if t in area:
            up[t] += up[h]
            indeg[t] -= 1
            if indeg[t] == 0:
                queue.append(t)
    return up


def read_wide_columns(path, wanted):
    """Stream a USGS wide CSV (one row per month, one column per HUC12) keeping only `wanted` HUC12s."""
    with open(path) as f:
        header = f.readline().rstrip("\n").split(",")
        pos = {h.zfill(12): i for i, h in enumerate(header) if i > 0}
        idx = [pos[w] for w in wanted]
        months, rows = [], []
        for line in f:
            parts = line.rstrip("\n").split(",")
            months.append(int(parts[0].split("-")[1]))
            rows.append([float(parts[i]) if parts[i] not in ("", "NA", "nan") else np.nan for i in idx])
    return pd.DataFrame(rows, columns=wanted).assign(month=months)


def stage_hydro():
    """Per HUC8: outlet HUC12, upstream area, typical-month SUI and streamflow volume."""
    attrs = pyogrio.read_dataframe(WBD, read_geometry=False, columns=["HUC12", "AREASQKM", "TOHUC", "NAME"])
    attrs = attrs.drop_duplicates("HUC12")
    attrs = attrs[attrs.HUC12.str[:2].isin(CONUS_HUC2)].copy()
    attrs["up_km2"] = attrs.HUC12.map(upstream_areas(attrs))
    attrs["huc8"] = attrs.HUC12.str[:8]

    with open(FLOW_CSV) as f:
        in_usgs = {h.zfill(12) for h in f.readline().rstrip("\n").split(",")[1:]}
    a = attrs[attrs.HUC12.isin(in_usgs)]
    # Outlet of each HUC8 = its HUC12 with the largest upstream area (flow is cumulative downstream)
    outlets = a.loc[a.groupby("huc8").up_km2.idxmax()].set_index("huc8")
    wanted = outlets.HUC12.tolist()

    flow = read_wide_columns(FLOW_CSV, wanted).groupby("month").median()   # mm/month, typical month
    sui = read_wide_columns(SUI_CSV, wanted).groupby("month").median()     # 0-1, typical month

    rows = []
    for huc8, o in outlets.iterrows():
        mm = flow[o.HUC12].reindex(range(1, 13)).to_numpy()
        # volume per month: mm/1000 * total upstream area (m2) -> m3 -> gallons
        gal = mm / 1000 * o.up_km2 * 1e6 * CONSTANTS["gallons_per_m3"]
        rows.append({
            "huc8": huc8, "outlet_huc12": o.HUC12, "outlet_name": o.NAME,
            "upstream_km2": round(float(o.up_km2), 1),
            "sui": [None if np.isnan(v) else round(float(v), 3) for v in sui[o.HUC12].reindex(range(1, 13))],
            "median_flow_gal": [None if np.isnan(v) else round(float(v)) for v in gal],
        })
    WORK.mkdir(parents=True, exist_ok=True)
    json.dump(rows, open(WORK / "hydro.json", "w"))
    print(f"hydro: {len(rows)} HUC8 watersheds")


# ---------------------------------------------------------------- data centers
def stage_dc():
    """Epoch AI US data centers: current IT power (as of AS_OF) and final planned IT power."""
    dc = pd.read_csv(EPOCH / "data_centers.csv")
    dc = dc[dc.Country == "United States"]
    tl = pd.read_csv(EPOCH / "data_center_timelines.csv")
    tl = tl[tl["Data center"].isin(dc.Name)].copy()
    tl["Date"] = pd.to_datetime(tl.Date, errors="coerce")
    past = tl[tl.Date <= pd.Timestamp(AS_OF)].sort_values("Date").groupby("Data center").last()
    planned = tl.groupby("Data center")["IT power (MW)"].max()
    last_date = tl.groupby("Data center").Date.max()
    water = tl.dropna(subset=["Water use (MGD)"]).sort_values("Date").groupby("Data center").last()
    geo = pd.read_csv(GEOCODES).set_index("name")

    sites = pd.DataFrame({
        "id": dc.Name.str.lower().str.replace(r"[^a-z0-9]+", "_", regex=True).str.strip("_"),
        "name": dc.Name, "owner": dc.Owner, "users": dc.Users, "address": dc.Address,
    })
    sites["mw_current"] = sites.name.map(past["IT power (MW)"]).fillna(0)
    sites["mw_planned"] = sites.name.map(planned).fillna(sites.mw_current)
    sites["planned_by"] = sites.name.map(last_date).dt.strftime("%Y-%m")
    sites["status"] = np.where(sites.mw_current > 0, "operating", "planned")
    sites["epoch_water_mgd"] = sites.name.map(water["Water use (MGD)"])
    sites["epoch_water_date"] = sites.name.map(water.Date).dt.strftime("%Y-%m")
    sites["lon"] = sites.name.map(geo.lon)
    sites["lat"] = sites.name.map(geo.lat)
    sites["geocode_method"] = sites.name.map(geo.method)

    # One WUE per site from Epoch's cooling type: any evaporative tower -> EPRI water-cooled
    # chiller (2.8); only dry/air-cooled equipment -> EPRI dry cooler (0.2); unknown -> LBNL avg (0.36)
    cool = pd.read_csv(COOLING).set_index("name").epoch_cooling
    sites["epoch_cooling"] = sites.name.map(cool).fillna("Unknown")
    def cooling_class(t):
        if "Evaporative" in t:
            return "evaporative"
        if any(k in t for k in ("Dry cooler", "Air-cooled")):
            return "dry"
        return "unknown"
    sites["cooling_class"] = sites.epoch_cooling.map(cooling_class)
    sites["wue_l_per_kwh"] = sites.cooling_class.map({
        "evaporative": CONSTANTS["wue_high_l_per_kwh"], "dry": CONSTANTS["wue_low_l_per_kwh"],
        "unknown": CONSTANTS["wue_typical_l_per_kwh"]})
    # Operator-reported rates override the Epoch class where the operator publishes a WUE
    # and a site-level cooling description (data/reference/cooling_overrides.csv).
    ov = pd.read_csv(OVERRIDES).set_index("name")
    hit = sites.name.isin(ov.index)
    sites.loc[hit, "cooling_class"] = sites.loc[hit, "name"].map(ov["class"]).fillna("operator_reported")
    sites.loc[hit, "wue_l_per_kwh"] = sites.loc[hit, "name"].map(ov.rate_l_per_kwh)
    sites["rate_basis"] = sites.name.map(ov.rate_basis)
    sites["rate_source"] = sites.name.map(ov.source_url)
    missing = sites.lat.isna().sum()
    sites = sites.dropna(subset=["lat"])
    WORK.mkdir(parents=True, exist_ok=True)
    sites.to_csv(WORK / "sites.csv", index=False)
    print(f"dc: {len(sites)} US sites ({(sites.status == 'operating').sum()} operating, "
          f"{(sites.status == 'planned').sum()} planned); {missing} without coordinates")


# ---------------------------------------------------------------- geometry
def stage_geom(regions):
    """Per HUC2 region: dissolve HUC12 -> HUC8 outlines for display (slow; cached per region)."""
    for r in regions:
        done = WORK / f"geom_{r}.geojson"
        if done.exists():
            continue
        h12 = pyogrio.read_dataframe(WBD, columns=["HUC12"], where=f"HUC12 LIKE '{r}%'").to_crs(4326)
        h12["geometry"] = shapely.make_valid(h12.geometry.values)
        h12["huc8"] = h12.HUC12.str[:8]
        h8 = h12.dissolve("huc8").reset_index()[["huc8", "geometry"]]
        h8["geometry"] = h8.geometry.simplify(0.005, preserve_topology=True)  # ~500 m; display only
        h8.to_file(done, driver="GeoJSON")
        print(f"geom {r}: {len(h8)} HUC8")


def stage_assign():
    """Find the HUC12 (full-resolution boundary) that contains each site; HUC8 = its first 8 digits."""
    sites = pd.read_csv(WORK / "sites.csv", dtype={"id": str})
    rows = []
    for _, s in sites.iterrows():
        d = 0.05
        cand = pyogrio.read_dataframe(WBD, columns=["HUC12"], bbox=(s.lon - d, s.lat - d, s.lon + d, s.lat + d)).to_crs(4326)
        pt = shapely.Point(s.lon, s.lat)
        hit = cand[cand.geometry.contains(pt)]
        rows.append({"id": s.id, "HUC12": hit.HUC12.iloc[0] if len(hit) else None})
    out = pd.DataFrame(rows)
    out.to_csv(WORK / "assign_sites.csv", index=False)
    print(f"assign: {out.HUC12.notna().sum()} of {len(out)} sites placed in a HUC12")


# ---------------------------------------------------------------- final outputs
def stage_final():
    hydro = {h["huc8"]: h for h in json.load(open(WORK / "hydro.json"))}
    sites = pd.read_csv(WORK / "sites.csv", dtype={"id": str})
    assign = pd.read_csv(WORK / "assign_sites.csv", dtype=str)
    sites = sites.merge(assign.drop_duplicates("id"), on="id", how="left")
    sites["huc8"] = sites.HUC12.str[:8]
    unmatched = sites.huc8.isna().sum()
    sites = sites.dropna(subset=["huc8"])

    c = CONSTANTS
    # Company-reported 2025 water (Google, Meta). Shown by default as "verified"; where the report covers
    # the same buildings Epoch tracks, it also sets a calibrated rate = reported water / estimated 2025 kWh.
    meas = pd.read_csv(MEASURED).set_index("name")
    tl = pd.read_csv(ROOT / "data" / "raw" / "epoch" / "data_center_timelines.csv", parse_dates=["Date"])
    days25 = pd.date_range("2025-01-01", "2025-12-31")
    def mw_2025(name):
        d = tl[tl["Data center"] == name].sort_values("Date")
        vals = [d[d.Date <= day]["IT power (MW)"].iloc[-1] if (d.Date <= day).any() else 0.0 for day in days25]
        return float(np.nanmean(vals))
    sites["reported_gal_yr"] = sites.name.map(meas.consumption_mgal) * 1e6
    sites["reported_year"] = sites.name.map(meas.year)  # year of the operator figure (2025 for Google/Meta, 2026 for SpaceX)
    sites["reported_location"] = sites.name.map(meas.reported_location)
    sites["reported_scope"] = sites.name.map(meas.scope)
    sites["reported_source"] = sites.name.map(meas.source_url)
    sites["verified"] = sites.reported_gal_yr.notna()
    sites["wue_class_l_per_kwh"] = sites.wue_l_per_kwh  # rate before calibration, kept for the record
    for name in meas.index[meas.calibrate.astype(bool)]:
        if name not in set(sites.name):
            continue  # (Meta Prometheus is calibrate=False: one partial year, keeps the operator fleet rate)
        mw_ref = sites.loc[sites.name == name, "mw_current"].iloc[0] if meas.loc[name, "power_basis"] == "current" else mw_2025(name)
        kwh25 = mw_ref * 1000 * 8760 * c["utilization"]
        if kwh25 <= 0:
            raise SystemExit(f"calibrate=True for {name} but its reference IT power is 0; fix measured_water_2025.csv")
        rate = meas.loc[name, "consumption_mgal"] * 1e6 * c["liters_per_gallon"] / kwh25
        i = sites.name == name
        sites.loc[i, "wue_l_per_kwh"] = round(rate, 3)
        sites.loc[i, "cooling_class"] = sites.loc[i, "cooling_class"] + "_calibrated"
        sites.loc[i, "rate_basis"] = "Calibrated: operator-reported water / estimated electricity for the same period (Epoch power x 50%)"
        sites.loc[i, "rate_source"] = meas.loc[name, "source_url"]
    # Google evaporative sites without a same-building report: Google's measured rate pooled over its calibrated
    # evaporative sites (sum of reported water / sum of estimated 2025 kWh).
    cal = meas[meas.calibrate.astype(bool) & (meas.operator == "Google")]
    cal = cal[cal.index.isin(sites.loc[sites.cooling_class == "evaporative_calibrated", "name"])]
    kwh = sum(mw_2025(n) * 1000 * 8760 * c["utilization"] for n in cal.index)
    if kwh <= 0:
        raise SystemExit("no calibrated Google evaporative site with 2025 power; cannot pool a rate")
    pooled = round(cal.consumption_mgal.sum() * 1e6 * c["liters_per_gallon"] / kwh, 2)
    CONSTANTS["wue_google_evap_pooled_l_per_kwh"] = pooled
    g = sites.owner.fillna("").str.startswith("Google") & (sites.cooling_class == "evaporative")
    sites.loc[g, "wue_l_per_kwh"] = pooled
    sites.loc[g, "cooling_class"] = "evaporative_google_pooled"
    sites.loc[g, "rate_basis"] = f"Google-measured evaporative rate pooled over its {len(cal)} calibrated evaporative sites ({pooled} L/kWh)"
    sites.loc[g, "rate_source"] = "https://sustainability.google/reports/google-2026-environmental-report/"
    # Meta-owned operating sites without a site-specific operator rate: Meta's measured fleet WUE
    mt = sites.owner.fillna("").str.startswith("Meta #confident") & (sites.status == "operating") & (sites.cooling_class != "operator_reported")
    sites.loc[mt, "wue_l_per_kwh"] = 0.14
    sites.loc[mt, "cooling_class"] = "operator_reported"
    sites.loc[mt, "rate_basis"] = "Meta data center fleet WUE, 2025 (company-reported)"
    sites.loc[mt, "rate_source"] = "https://sustainability.atmeta.com/asset/2026-sustainability-report/"
    # Only same-building reports count as the site's verified number; other reports are whole-campus context
    same = sites.name.map(meas.calibrate).fillna(False).astype(bool) & sites.cooling_class.str.endswith("_calibrated")
    # Operator statements also count as verified: the operator's own figure for the same buildings, stated not metered.
    # They never enter the Google pooled rate above. Rate = stated gallons / electricity at the power the statement covers;
    # shown water = that rate at current power (the stated figure itself where it covers today's buildings).
    st = pd.read_csv(STATEMENTS).set_index("name")
    unknown = set(st.index) - set(sites.name)
    if unknown or set(st.index) & set(sites.name[same]):
        raise SystemExit(f"operator_statements.csv: unknown or already reported sites {sorted(unknown or set(st.index) & set(sites.name[same]))}")
    stated = sites.name.isin(st.index)
    for i in sites.index[stated]:
        t = st.loc[sites.name[i]]
        mw_ref = {"current": sites.mw_current[i], "planned": sites.mw_planned[i]}.get(str(t.basis_mw)) if str(t.basis_mw) in ("current", "planned") else float(t.basis_mw)
        rate = t.annual_gal * c["liters_per_gallon"] / (mw_ref * 1000 * 8760 * c["utilization"]) if t.annual_gal else 0.0
        sites.loc[i, "wue_l_per_kwh"] = round(rate, 5)
        sites.loc[i, "stated_gal_yr"] = round(sites.mw_current[i] * 1000 * 8760 * c["utilization"] * rate / c["liters_per_gallon"])
        sites.loc[i, "cooling_class"] = "dry_statement"
        sites.loc[i, "rate_basis"] = f"Operator statement ({t.kind}, {'undated' if pd.isna(t.year) else int(t.year)}) / estimated electricity (Epoch power x 50%)"
        sites.loc[i, "rate_source"] = t.source_url
    for col, src in {"statement_kind": "kind", "statement_year": "year", "statement_by": "speaker", "statement_quote": "quote", "statement_url": "source_url",
                     "statement_scope": "scope", "statement_note": "note", "statement_note_url": "note_source_url", "statement_gal_yr": "annual_gal"}.items():
        sites[col] = sites.name.map(st[src])
    # Reported figures at campuses that already used water before Epoch's first AI building
    sites["pre_ai_year"] = sites.name.map(meas.pre_ai_year)
    sites["pre_ai_mgal"] = sites.name.map(meas.pre_ai_consumption_mgal)
    sites["pre_ai_share"] = (sites.pre_ai_mgal * 1e6 / sites.reported_gal_yr).round(4)
    sites["pre_ai_source"] = sites.name.map(meas.pre_ai_source)
    sites["pre_ai_source_url"] = sites.name.map(meas.pre_ai_source_url)
    sites["verified"] = same | stated
    sites["verified_kind"] = np.where(same, "reported", np.where(stated, "statement", None))
    sites["verified_gal_yr"] = np.where(stated, sites.stated_gal_yr, sites.reported_gal_yr)
    sites["reported_is_context"] = sites.reported_gal_yr.notna() & ~same
    # Grid (balancing authority) of each site and its water factor at power plants, excluding reservoir evaporation
    ba = pd.read_csv(BA_FACTORS).set_index("ba")
    sb = pd.read_csv(SITE_BA).set_index("site")
    missing = set(sites.name) - set(sb.index) | set(sb.ba) - set(ba.index)
    if missing:
        raise SystemExit(f"no balancing authority or factor for: {sorted(missing)}; fix {SITE_BA.name} or run --stage grid")
    sites["ba"] = sites.name.map(sb.ba)
    sites["ba_basis"] = sites.name.map(sb.basis)
    sites["ba_name"] = sites.ba.map(ba.ba_name)
    sites["ba_factor_l_per_kwh"] = sites.ba.map(ba.l_per_kwh_no_reservoir)
    for which in ("current", "planned"):
        kwh_yr = sites[f"mw_{which}"] * 1000 * 8760 * c["utilization"]
        sites[f"direct_gal_yr_{which}"] = (kwh_yr * sites.wue_l_per_kwh / c["liters_per_gallon"]).round()
        # Water at power plants: never part of the watershed stress or share-of-flow math
        sites[f"indirect_gal_yr_{which}"] = (kwh_yr * c["pue"] * sites.ba_factor_l_per_kwh / c["liters_per_gallon"]).round()
        sites[f"indirect_with_reservoir_gal_yr_{which}"] = (kwh_yr * c["pue"] * sites.ba.map(ba.l_per_kwh_with_reservoir) / c["liters_per_gallon"]).round()

    def pct_of_flow(row, mw):  # site-WUE direct use as % of the watershed's typical monthly streamflow
        flow = hydro.get(row.huc8, {}).get("median_flow_gal")
        if not flow:
            return None
        out = []
        for m in range(12):
            use = mw * 1000 * 24 * DAYS_IN_MONTH[m] * c["utilization"] * row.wue_l_per_kwh / c["liters_per_gallon"]
            out.append(None if not flow[m] else round(100 * use / flow[m], 4))
        return out
    sites["pct_flow_current"] = sites.apply(lambda r: pct_of_flow(r, r.mw_current), axis=1)
    sites["pct_flow_planned"] = sites.apply(lambda r: pct_of_flow(r, r.mw_planned), axis=1)
    def pct_reported(row):
        flow = hydro.get(row.huc8, {}).get("median_flow_gal")
        if not flow or not row.verified:
            return None
        return [None if not flow[m] else round(100 * row.verified_gal_yr * DAYS_IN_MONTH[m] / 365 / flow[m], 4) for m in range(12)]
    sites["pct_flow_reported"] = sites.apply(pct_reported, axis=1)
    # What the map shows by default: reported water where we have it, otherwise the estimate at current power
    sites["water_basis"] = np.where(sites.verified, "reported", "estimated")
    sites["shown_gal_yr"] = np.where(sites.verified, sites.verified_gal_yr, sites.direct_gal_yr_current)
    sites["pct_flow_shown"] = [r if v else e for r, e, v in zip(sites.pct_flow_reported, sites.pct_flow_current, sites.verified)]

    # Simple popup/legend label and evidence tier
    ov_label = pd.read_csv(OVERRIDES).set_index("name")["label"].dropna() if "label" in pd.read_csv(OVERRIDES) else pd.Series(dtype=str)
    def label(r):
        if r["name"] in ov_label.index and str(ov_label[r["name"]]).strip():
            return ov_label[r["name"]]
        cc, ec, own = r.cooling_class, str(r.epoch_cooling), str(r.owner)
        if cc in ("mixed", "hybrid_calibrated"):
            return "Hybrid"
        if r["name"].startswith(("AWS", "Amazon", "Anthropic-Amazon")):
            return "Dry"  # outside air most of the year, evaporative assist on hot days; measured WUE below the dry rate
        if cc.startswith("evaporative"):
            return "Evaporative"
        if cc.startswith("dry") or (cc == "operator_reported" and ec != "Unknown"):
            return "Dry"
        return "Not published"
    sites["cooling_label"] = sites.apply(label, axis=1)
    def tier(r):
        if r.verified: return 1
        if r.cooling_class in ("operator_reported", "evaporative_google_pooled"): return 2
        if r.cooling_class in ("evaporative", "dry", "mixed"): return 3
        return 4
    sites["evidence_tier"] = sites.apply(tier, axis=1)
    # display only: how we know the cooling design, where we have better evidence than Epoch's class, and its links
    ov = pd.read_csv(OVERRIDES).set_index("name")
    links = ov.source_url.fillna("") + " " + ov.additional_sources.fillna("")
    sites["cooling_evidence"] = sites.name.map(ov.cooling_evidence.str.replace(r"; rate from .*$", "", regex=True))
    sites["cooling_sources"] = sites.name.map(links.str.findall(r"https?://[^\s;]+").map(lambda u: list(dict.fromkeys(u))))
    # HUC8 watershed names (USGS WBD map service), for the sites' watersheds only
    sites["huc8_name"] = sites.huc8.map(pd.read_csv(ROOT / "data" / "reference" / "huc8_names.csv", dtype=str).set_index("huc8").huc8_name)
    if sites.huc8_name.isna().any():
        raise SystemExit(f"huc8_names.csv is missing {sorted(sites.huc8[sites.huc8_name.isna()].unique())}")
    # One row per site, for readers of the repo
    ev = sites.assign(shown_mgd=(sites.shown_gal_yr / 365e6).round(3)).sort_values(["evidence_tier", "shown_mgd"], ascending=[True, False], kind="stable")
    ev[["name", "evidence_tier", "owner", "status", "mw_current", "mw_planned", "epoch_cooling", "cooling_label", "cooling_class", "wue_l_per_kwh", "rate_basis",
        "rate_source", "cooling_evidence", "water_basis", "verified_kind", "shown_mgd", "reported_gal_yr", "reported_scope", "reported_source", "statement_quote",
        "statement_url", "geocode_method"]].to_csv(ROOT / "data" / "reference" / "site_evidence.csv", index=False)
    OUT.mkdir(parents=True, exist_ok=True)
    keep = ["id", "name", "owner", "users", "address", "status", "mw_current", "mw_planned", "planned_by",
            "huc8", "geocode_method", "epoch_cooling", "cooling_class", "wue_l_per_kwh", "rate_basis", "rate_source",
            "direct_gal_yr_current", "direct_gal_yr_planned", "indirect_gal_yr_current", "indirect_gal_yr_planned",
            "indirect_with_reservoir_gal_yr_current", "indirect_with_reservoir_gal_yr_planned",
            "ba", "ba_name", "ba_factor_l_per_kwh", "ba_basis",
            "pct_flow_current", "pct_flow_planned", "cooling_label", "evidence_tier", "wue_class_l_per_kwh", "verified", "reported_is_context", "water_basis", "shown_gal_yr",
            "pct_flow_shown", "reported_gal_yr", "reported_year", "reported_location", "reported_scope",
            "reported_source", "pct_flow_reported", "cooling_evidence", "cooling_sources", "verified_kind",
            "statement_kind", "statement_year", "statement_by", "statement_quote", "statement_url", "statement_scope", "statement_note", "statement_note_url", "statement_gal_yr",
            "pre_ai_year", "pre_ai_mgal", "pre_ai_share", "pre_ai_source", "pre_ai_source_url", "huc8_name"]
    feats = []
    for _, s in sites.iterrows():
        props = {k: (None if isinstance(s[k], float) and np.isnan(s[k]) else s[k]) for k in keep}
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [s.lon, s.lat]}, "properties": props})
    json.dump({"type": "FeatureCollection", "features": feats}, open(OUT / "data_centers.geojson", "w"), default=float, allow_nan=False)

    h8 = pd.concat([gpd.read_file(p) for p in sorted(WORK.glob("geom_*.geojson"))], ignore_index=True)
    h8 = h8[h8.huc8.isin(hydro)]
    h8["geometry"] = shapely.set_precision(h8.geometry.values, 0.0001)  # ~10 m; keeps the file small
    hba = pd.read_csv(HUC8_BA, dtype={"huc8": str}).set_index("huc8").ba
    wfeats = []
    for _, w in h8.iterrows():
        hy = hydro[w.huc8]
        wfeats.append({"type": "Feature", "geometry": shapely.geometry.mapping(w.geometry), "properties": {
            "huc8": w.huc8, "outlet_name": hy["outlet_name"], "upstream_km2": hy["upstream_km2"],
            "sui": hy["sui"], "median_flow_gal": hy["median_flow_gal"],
            # approximate grid region, read by dropped sites for indirect water only
            "ba": hba[w.huc8], "ba_name": ba.ba_name[hba[w.huc8]], "ba_factor_l_per_kwh": ba.l_per_kwh_no_reservoir[hba[w.huc8]]}})
    json.dump({"type": "FeatureCollection", "features": wfeats}, open(OUT / "watersheds.geojson", "w"), separators=(",", ":"), allow_nan=False)

    json.dump({k: v for k, v in CONSTANTS.items() if k != "gallons_per_m3"}, open(OUT / "constants.json", "w"), indent=2, allow_nan=False)
    print(f"final: {len(feats)} sites written ({unmatched} outside the lower 48 dropped), {len(wfeats)} watersheds")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=["hydro", "dc", "geom", "assign", "grid", "final", "all"], default="all")
    ap.add_argument("--regions", default=",".join(CONUS_HUC2), help="HUC2 regions for the geom stage")
    args = ap.parse_args()
    regions = args.regions.split(",")
    ensure_wbd()
    if args.stage in ("hydro", "all"): stage_hydro()
    if args.stage in ("dc", "all"): stage_dc()
    if args.stage in ("geom", "all"): stage_geom(regions)
    if args.stage in ("assign", "all"): stage_assign()
    if args.stage in ("grid", "all"): stage_grid()
    if args.stage in ("final", "all"): stage_final()
