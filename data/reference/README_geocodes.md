# epoch_us_geocodes.csv

Coordinates for the 79 US sites in Epoch AI's data_centers.csv (Epoch gives addresses, not coordinates). Geocoded Dec 4, 2026.

- `census_address`: U.S. Census Bureau Geocoder, Public_AR_Current benchmark, exact address match. https://geocoding.geo.census.gov/geocoder/
- `osm_address` / `osm_address_approx`: OpenStreetMap Nominatim, address search (approx = matched the road or area, not the exact building). Data © OpenStreetMap contributors, ODbL.
- `osm_town` / `osm_county`: Nominatim center of the town or county, used where the address did not match or Epoch lists no address. For sites with no Epoch address, the town or county comes from the sources Epoch cites for that site.

At the HUC8 watershed scale (thousands of km2), town-level points place most sites in the correct watershed, but sites near a watershed edge may be assigned to a neighbor.
