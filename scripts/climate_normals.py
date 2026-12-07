#!/usr/bin/env python3
"""
Monthly climate normals for the seasonal cooling-water model.

Source: Open-Meteo Historical Weather API (ERA5 / ERA5-Land reanalysis, Hersbach et al. 2020),
https://open-meteo.com/en/docs/historical-weather-api  (free for non-commercial use, no key).
Period: water years 2010-2020 (Oct 1, 2009 to Sep 30, 2020), the same period as the USGS
streamflow and stress data, so a "typical month" means the same thing on both sides.

Outputs data/processed/climate.json:
  sites: per site id, 12 monthly values of mean wet-bulb temperature (C), mean dry-bulb (C), and
         the fraction of hours with dry-bulb above THRESHOLD_C (hourly data, local time).
  grid:  2-degree grid over the lower 48 (cells whose center falls inside a HUC8 watershed), with
         12 monthly mean wet-bulb and dry-bulb values from daily means. Used for dropped sites and
         the siting layer; hourly hot-hour fractions are not needed there.
Caches every response in data/work/climate_cache/ so the script can resume after rate limits.
"""
import json, time, sys, urllib.request, urllib.parse
from pathlib import Path
from collections import defaultdict

ROOT = Path(__file__).resolve().parent.parent
DC = ROOT / "data" / "processed" / "data_centers.geojson"
WS = ROOT / "data" / "processed" / "watersheds.geojson"
OUT = ROOT / "data" / "processed" / "climate.json"
CACHE = ROOT / "data" / "work" / "climate_cache"
CACHE.mkdir(parents=True, exist_ok=True)
API = "https://archive-api.open-meteo.com/v1/archive"
START, END = "2009-10-01", "2020-09-30"
THRESHOLD_C = 24.0
GRID_STEP = 2.0  # 2-degree grid: a quarter of the requests of 1 degree; nearest-cell lookup tolerates up to ~1.5 degrees

def get(params, name):
    p = CACHE / f"{name}.json"
    if p.exists():
        return json.load(open(p))
    url = API + "?" + urllib.parse.urlencode(params, safe=",")
    for attempt in range(40):
        try:
            with urllib.request.urlopen(url, timeout=180) as r:
                data = json.load(r)
        except Exception as e:  # rate limit (HTTP 429) or transient network error: back off and retry
            wait = min(1800, 60 * 2 ** min(attempt, 5))
            print(f"  {name}: {e}; waiting {wait}s", flush=True)
            time.sleep(wait)
            continue
        if isinstance(data, dict) and data.get("error"):  # permanent API error: do not retry
            raise SystemExit(f"{name}: API error: {data.get('reason')}")
        json.dump(data, open(p, "w"))
        return data
    raise SystemExit(f"gave up on {name}")

def monthly_from_hourly(h):
    n = defaultdict(int); wb = defaultdict(float); db = defaultdict(float); hot = defaultdict(int)
    for t, T, W in zip(h["time"], h["temperature_2m"], h["wet_bulb_temperature_2m"]):
        if T is None or W is None:
            continue
        m = int(t[5:7]); n[m] += 1; wb[m] += W; db[m] += T
        if T > THRESHOLD_C:
            hot[m] += 1
    return ([round(wb[m] / n[m], 2) for m in range(1, 13)],
            [round(db[m] / n[m], 2) for m in range(1, 13)],
            [round(hot[m] / n[m], 4) for m in range(1, 13)])

def monthly_from_daily(d):
    n = defaultdict(int); wb = defaultdict(float); db = defaultdict(float)
    for t, T, W in zip(d["time"], d["temperature_2m_mean"], d["wet_bulb_temperature_2m_mean"]):
        if T is None or W is None:
            continue
        m = int(t[5:7]); n[m] += 1; wb[m] += W; db[m] += T
    return ([round(wb[m] / n[m], 2) for m in range(1, 13)], [round(db[m] / n[m], 2) for m in range(1, 13)])

# ---- sites: hourly
sites = json.load(open(DC))["features"]
out_sites = {}
for i, f in enumerate(sites):
    sid = f["properties"]["id"]; lon, lat = f["geometry"]["coordinates"]
    h = get({"latitude": lat, "longitude": lon, "start_date": START, "end_date": END,
             "hourly": "temperature_2m,wet_bulb_temperature_2m", "timezone": "auto"}, f"site_{sid}")
    twb, tdb, fhot = monthly_from_hourly(h["hourly"])
    out_sites[sid] = {"twb": twb, "tdb": tdb, "f_hot": fhot, "elev_m": h.get("elevation")}
    print(f"site {i+1}/{len(sites)} {sid}: Jul twb {twb[6]} C, f_hot {fhot[6]}", flush=True)

# ---- grid: daily means, cells inside any HUC8
import shapely
from shapely.strtree import STRtree
ws = json.load(open(WS))["features"]
polys = [shapely.geometry.shape(f["geometry"]) for f in ws]
tree = STRtree(polys)
cells = []
lat = 24.5
while lat <= 49.5:
    lon = -124.5
    while lon <= -66.5:
        pt = shapely.Point(lon, lat)
        if any(polys[j].contains(pt) for j in tree.query(pt)):
            cells.append((lat, lon))
        lon += GRID_STEP
    lat += GRID_STEP
print(f"grid: {len(cells)} land cells", flush=True)
out_cells = []
B = 10
for b in range(0, len(cells), B):
    batch = cells[b:b + B]
    key = "grid_" + "_".join(f"{c[0]:.1f}_{c[1]:.1f}" for c in batch[:1]) + f"_n{len(batch)}"  # cache key by first cell, stable across grid changes
    d = get({"latitude": ",".join(str(c[0]) for c in batch), "longitude": ",".join(str(c[1]) for c in batch),
             "start_date": START, "end_date": END, "daily": "temperature_2m_mean,wet_bulb_temperature_2m_mean",
             "timezone": "auto"}, key)
    if isinstance(d, dict):
        d = [d]
    for (clat, clon), r in zip(batch, d):
        twb, tdb = monthly_from_daily(r["daily"])
        out_cells.append({"lat": clat, "lon": clon, "twb": twb, "tdb": tdb})
    print(f"grid batch {b//B + 1}/{(len(cells) + B - 1)//B}", flush=True)

json.dump({"source": "Open-Meteo historical weather API (ERA5/ERA5-Land reanalysis)", "period": f"{START} to {END}",
           "threshold_c": THRESHOLD_C, "grid_step_deg": GRID_STEP, "sites": out_sites, "grid": out_cells},
          open(OUT, "w"), separators=(",", ":"))
print("wrote", OUT, OUT.stat().st_size, "bytes")
