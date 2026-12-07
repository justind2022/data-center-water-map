#!/usr/bin/env python3
"""
Data Center Water Map - processing pipeline.

Turns the raw datasets in data/raw/ into the three small files the map loads
(data/processed/): watersheds.geojson, data_centers.geojson, constants.json.

Run all stages:      python3 scripts/process_data.py
Run one stage:       python3 scripts/process_data.py --stage hydro|dc|geom|assign|final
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
- WUE 0.36 L/kWh (typical, context only), utilization 50%, indirect water: Shehabi et al. (2024),
  2024 United States Data Center Energy Usage Report, LBNL-2001637. Indirect = 211 billion gallons
  / 176 TWh (2023) = 1.2 gal/kWh. Utilization = "average capacity utilization rate of 50%" (p. 6).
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
AS_OF = "2026-12-04"  # "current" = latest Epoch timeline entry on or before this date

CONSTANTS = {
    "wue_low_l_per_kwh": 0.2,        # EPRI 2025, liquid cooling + dry cooler
    "wue_typical_l_per_kwh": 0.36,   # LBNL 2024, US average site WUE (2023); context only
    "wue_high_l_per_kwh": 2.8,       # EPRI 2025, water-cooled chiller
    "indirect_gal_per_kwh": 1.2,     # LBNL 2024: 211e9 gal / 176e9 kWh
    "utilization": 0.5,              # LBNL 2024, average capacity utilization rate
    "size_presets_mw": [20, 100, 500],  # design choice for the slider, not data
    "liters_per_gallon": 3.785411784,
    "gallons_per_m3": 264.172052,
}
CONUS_HUC2 = [f"{i:02d}" for i in range(1, 19)]
DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]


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
    sites["verified"] = same
    sites["reported_is_context"] = sites.reported_gal_yr.notna() & ~same
    for which in ("current", "planned"):
        kwh_yr = sites[f"mw_{which}"] * 1000 * 8760 * c["utilization"]
        sites[f"direct_gal_yr_{which}"] = (kwh_yr * sites.wue_l_per_kwh / c["liters_per_gallon"]).round()
        sites[f"indirect_gal_yr_{which}"] = (kwh_yr * c["indirect_gal_per_kwh"]).round()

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
        return [None if not flow[m] else round(100 * row.reported_gal_yr * DAYS_IN_MONTH[m] / 365 / flow[m], 4) for m in range(12)]
    sites["pct_flow_reported"] = sites.apply(pct_reported, axis=1)
    # What the map shows by default: reported water where we have it, otherwise the estimate at current power
    sites["water_basis"] = np.where(sites.verified, "reported", "estimated")
    sites["shown_gal_yr"] = np.where(sites.verified, sites.reported_gal_yr, sites.direct_gal_yr_current)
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
    OUT.mkdir(parents=True, exist_ok=True)
    keep = ["id", "name", "owner", "users", "address", "status", "mw_current", "mw_planned", "planned_by",
            "huc8", "geocode_method", "epoch_cooling", "cooling_class", "wue_l_per_kwh", "rate_basis", "rate_source",
            "direct_gal_yr_current", "direct_gal_yr_planned", "indirect_gal_yr_current", "indirect_gal_yr_planned",
            "pct_flow_current", "pct_flow_planned", "cooling_label", "evidence_tier", "wue_class_l_per_kwh", "verified", "reported_is_context", "water_basis", "shown_gal_yr",
            "pct_flow_shown", "reported_gal_yr", "reported_year", "reported_location", "reported_scope",
            "reported_source", "pct_flow_reported"]
    feats = []
    for _, s in sites.iterrows():
        props = {k: (None if isinstance(s[k], float) and np.isnan(s[k]) else s[k]) for k in keep}
        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [s.lon, s.lat]}, "properties": props})
    json.dump({"type": "FeatureCollection", "features": feats}, open(OUT / "data_centers.geojson", "w"), default=float, allow_nan=False)

    h8 = pd.concat([gpd.read_file(p) for p in sorted(WORK.glob("geom_*.geojson"))], ignore_index=True)
    h8 = h8[h8.huc8.isin(hydro)]
    h8["geometry"] = shapely.set_precision(h8.geometry.values, 0.0001)  # ~10 m; keeps the file small
    wfeats = []
    for _, w in h8.iterrows():
        hy = hydro[w.huc8]
        wfeats.append({"type": "Feature", "geometry": shapely.geometry.mapping(w.geometry), "properties": {
            "huc8": w.huc8, "outlet_name": hy["outlet_name"], "upstream_km2": hy["upstream_km2"],
            "sui": hy["sui"], "median_flow_gal": hy["median_flow_gal"]}})
    json.dump({"type": "FeatureCollection", "features": wfeats}, open(OUT / "watersheds.geojson", "w"), separators=(",", ":"), allow_nan=False)

    json.dump({k: v for k, v in CONSTANTS.items() if k != "gallons_per_m3"}, open(OUT / "constants.json", "w"), indent=2, allow_nan=False)
    print(f"final: {len(feats)} sites written ({unmatched} outside the lower 48 dropped), {len(wfeats)} watersheds")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=["hydro", "dc", "geom", "assign", "final", "all"], default="all")
    ap.add_argument("--regions", default=",".join(CONUS_HUC2), help="HUC2 regions for the geom stage")
    args = ap.parse_args()
    regions = args.regions.split(",")
    ensure_wbd()
    if args.stage in ("hydro", "all"): stage_hydro()
    if args.stage in ("dc", "all"): stage_dc()
    if args.stage in ("geom", "all"): stage_geom(regions)
    if args.stage in ("assign", "all"): stage_assign()
    if args.stage in ("final", "all"): stage_final()
