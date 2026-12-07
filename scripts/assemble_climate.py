#!/usr/bin/env python3
"""Assemble data/processed/climate.json from whatever is in data/work/climate_cache/ (partial is fine).
Same aggregation as climate_normals.py; lets the app use site climate while the grid fetch finishes."""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "data" / "work" / "climate_cache"
OUT = ROOT / "data" / "processed" / "climate.json"
from collections import defaultdict
THRESHOLD_C, GRID_STEP, START, END = 24.0, 2.0, "2009-10-01", "2020-09-30"

def monthly_from_hourly(h):
    n = defaultdict(int); wb = defaultdict(float); db = defaultdict(float); hot = defaultdict(int)
    for t, T, W in zip(h["time"], h["temperature_2m"], h["wet_bulb_temperature_2m"]):
        if T is None or W is None: continue
        m = int(t[5:7]); n[m] += 1; wb[m] += W; db[m] += T
        if T > THRESHOLD_C: hot[m] += 1
    return ([round(wb[m]/n[m], 2) for m in range(1, 13)], [round(db[m]/n[m], 2) for m in range(1, 13)], [round(hot[m]/n[m], 4) for m in range(1, 13)])
def monthly_from_daily(d):
    n = defaultdict(int); wb = defaultdict(float); db = defaultdict(float)
    for t, T, W in zip(d["time"], d["temperature_2m_mean"], d["wet_bulb_temperature_2m_mean"]):
        if T is None or W is None: continue
        m = int(t[5:7]); n[m] += 1; wb[m] += W; db[m] += T
    return ([round(wb[m]/n[m], 2) for m in range(1, 13)], [round(db[m]/n[m], 2) for m in range(1, 13)])

sites = {}
for p in sorted(CACHE.glob("site_*.json")):
    h = json.load(open(p)); twb, tdb, fh = monthly_from_hourly(h["hourly"])
    sites[p.stem[5:]] = {"twb": twb, "tdb": tdb, "f_hot": fh, "elev_m": h.get("elevation")}
cells = []
for p in sorted(CACHE.glob("grid_*.json")):
    d = json.load(open(p)); d = [d] if isinstance(d, dict) else d
    for r in d:
        twb, tdb = monthly_from_daily(r["daily"])
        # Open-Meteo returns the nearest model grid point; snap back to our requested 1-degree cell centre
        cells.append({"lat": round(r["latitude"] * 2) / 2, "lon": round(r["longitude"] * 2) / 2, "twb": twb, "tdb": tdb})
json.dump({"source": "Open-Meteo historical weather API (ERA5/ERA5-Land reanalysis)", "period": f"{START} to {END}", "threshold_c": THRESHOLD_C,
           "grid_step_deg": GRID_STEP, "sites": sites, "grid": cells}, open(OUT, "w"), separators=(",", ":"))
print(f"sites {len(sites)}, grid cells {len(cells)}, {OUT.stat().st_size} bytes")
