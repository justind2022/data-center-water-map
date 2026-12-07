#!/usr/bin/env python3
"""
Yearly IT power per site, 2022-2030, from Epoch AI's data_center_timelines.csv.

For each of the 79 US sites in data/processed/data_centers.geojson, the IT power at the end of
each calendar year = the latest timeline entry dated on or before Dec 31 of that year (0 if
none). Same step-function logic as stage_dc in process_data.py ("current" = latest entry on or
before a date). Output: data/processed/yearly_power.json
  {"years": [2022, ..., 2030], "sites": {"<id>": [mw_2022, ..., mw_2030]}, "total_mw": [...]}
Source: Epoch AI (2026), AI data centers, https://epoch.ai/data/ai-data-centers (CC BY 4.0).
"""
import csv, json, re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TL = ROOT / "data" / "raw" / "epoch" / "data_center_timelines.csv"
DC = ROOT / "data" / "processed" / "data_centers.geojson"
OUT = ROOT / "data" / "processed" / "yearly_power.json"
YEARS = list(range(2022, 2031))

def site_id(name):  # same rule as process_data.py stage_dc
    return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")

sites = {f["properties"]["name"]: f["properties"]["id"] for f in json.load(open(DC))["features"]}
assert all(site_id(n) == i for n, i in sites.items()), "id rule drifted from process_data.py"

entries = defaultdict(list)
with open(TL) as f:
    for r in csv.DictReader(f):
        n = r["Data center"]
        if n in sites and r["Date"]:
            try:
                entries[n].append((r["Date"], float(r["IT power (MW)"] or 0)))
            except ValueError:
                pass

out = {"years": YEARS, "sites": {}, "total_mw": [0.0] * len(YEARS)}
for name, sid in sites.items():
    tl = sorted(entries.get(name, []))
    row = []
    for k, y in enumerate(YEARS):
        past = [mw for d, mw in tl if d <= f"{y}-12-31"]
        mw = past[-1] if past else 0.0
        row.append(mw)
        out["total_mw"][k] += mw
    out["sites"][sid] = row
out["total_mw"] = [round(v) for v in out["total_mw"]]
json.dump(out, open(OUT, "w"), separators=(",", ":"))
print("sites:", len(out["sites"]), "total IT MW by year:", dict(zip(YEARS, out["total_mw"])))
