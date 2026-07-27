# Synthetic demo data

Every file in this directory is deterministic, fictional, and unsuitable for
real business decisions. The coordinates use a compact Dallas, Texas footprint
so optional U.S. public-data providers can be demonstrated.

- `stores_messy.csv` and `stores.xlsx`: a fictional U.S. retail network with
  ZIP codes plus missing, invalid, duplicated, text-formatted, and swapped
  coordinates.
- `competitors.csv`: 30 fictional competitor points.
- `market_boundary.geojson`: a fictional compact metro boundary.
- `synthetic_enrichment.geojson`: synthetic demand and demographic zones.

On Windows, regenerate the files with
`.\.venv\Scripts\python.exe scripts/generate_sample_data.py`. On macOS/Linux,
use `make sample-data`.
