"""State borders and the outline of the lower 48 for the map (drawing only; no number uses them).

Source: U.S. Census Bureau, Cartographic Boundary Files, 2024, states, 1:20,000,000 (public domain)
https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_20m.zip
Keeps the lower 48 and DC. Two features: the borders between states, and the country's outline (without small islands).
Writes data/processed/state_borders.geojson. Run from the repo root: python3 scripts/state_borders.py
"""
import json
from pathlib import Path

import geopandas as gpd
from shapely import set_precision
from shapely.geometry import MultiLineString, mapping
from shapely.ops import linemerge, unary_union

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "data" / "raw" / "census" / "cb_2024_us_state_20m.zip"
OUT = ROOT / "data" / "processed" / "state_borders.geojson"

states = gpd.read_file(f"zip://{SRC}").to_crs(4326)
states = states[~states.STUSPS.isin(["AK", "HI", "PR"])]
if len(states) != 49:
    raise SystemExit(f"expected 48 states + DC, got {len(states)}")
country = unary_union(list(states.geometry))
lines = unary_union(list(states.boundary)).difference(country.boundary)
lines = set_precision(linemerge(lines), 0.0001)
parts = [p for p in country.geoms if p.area > 0.05]  # square degrees: drops islands too small to see (drawing choice)
outline = set_precision(MultiLineString([p.exterior.coords for p in parts]), 0.0001)
feature = lambda kind, g: {"type": "Feature", "properties": {"kind": kind}, "geometry": mapping(g)}
OUT.write_text(json.dumps({"type": "FeatureCollection", "source": "US Census Bureau, Cartographic Boundary Files, 2024, 1:20,000,000",
                           "features": [feature("state", lines), feature("country", outline)]}))
print(f"wrote {OUT.name}: {len(lines.geoms)} border lines, {len(parts)} outlines, {OUT.stat().st_size / 1024:.0f} KB")
