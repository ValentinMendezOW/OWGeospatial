# Analysis methodology

GeoSpatial Capabilities is a screening tool for compact city or metro analyses. Source
coordinates are stored in WGS84 (`EPSG:4326`). Metric calculations use an
estimated local projected CRS, normally the relevant UTM zone, and results are
converted back to WGS84 for web mapping. The calculation CRS is saved in the
analysis manifest.

## Data quality

Detection scores column-name evidence, numeric compatibility, valid-value
share, coordinate ranges, and latitude/longitude pair validity. Cleaning trims
column names, removes entirely blank rows, converts mapped coordinates, checks
latitude `[-90, 90]` and longitude `[-180, 180]`, detects likely row-level
swaps, and flags missing, invalid, duplicate-ID, and duplicate-coordinate
records. Source values are retained; no rejected row is silently discarded.

## Footprint coverage

Each valid location receives a circular catchment of radius \(r\) in the
projected CRS.

- Individual area: sum of all catchment polygon areas.
- Unique coverage: area of the dissolved union.
- Redundant area: individual area minus unique coverage.
- Redundancy: redundant area divided by individual area.
- Nearest-neighbor distance: minimum metric distance from each point to another
  point, summarized by mean and median.

With an uploaded area of interest (AOI), coverage and uncovered area are clipped
to that boundary. Without one, the system creates a buffered convex hull and
labels it a generated analytical extent, never an official market boundary.

## Clustering

DBSCAN uses coordinates in radians and the haversine metric:

`epsilon = cluster_distance_km / earth_radius_km`

The implementation fixes all parameters for deterministic results. Label `-1`
is an outlier. Cluster summaries include size, centroid, geographic extent, and
average supplied weight.

## Catchment overlap

A spatial index first identifies candidate intersecting buffers. Exact
intersections are calculated only for candidates with positive area. For each
pair the output includes point distance, intersection area, shares of both
catchments, and the share of the smaller catchment.

## Cannibalization-risk proxy

This is a directional screening measure, not a sales forecast:

```text
overlap_ratio = intersection_area / smaller_catchment_area
distance_score = exp(-distance_km / analysis_radius_km)
cannibalization_score =
  clamp(100 * (0.70 * overlap_ratio + 0.30 * distance_score), 0, 100)
```

Defaults are Low below 35, Medium from 35 to below 65, and High at 65 or above.
Thresholds are configurable. Location weights are context only and are not
interpreted as causal revenue loss.

When `candidate_ids` are supplied in the analysis configuration, the engine
also reports each candidate's maximum and average score across all submitted
existing locations; candidate-to-candidate pairs are excluded.

## White-space scoring

The engine creates a hexagonal grid inside the AOI or generated analytical
extent. Every cell records nearest-location distance, coverage status, nearby
location count, optional competitor count, and optional demand signal.
Components are min-max normalized to `[0, 1]`.

```text
opportunity_score =
  100 * (
    0.50 * distance_gap
    + 0.35 * demand_signal
    - 0.15 * competitor_pressure
  )
```

If demand or competitor data is absent, available positive and negative
weights are redistributed proportionally and the actual weights are saved.
Without demand, the result is explicitly named a **structural coverage-gap
score**, not a market-demand score. Score ties are broken by greater
nearest-location distance, then cell identifier.

## Limitations

Circular catchments do not model road networks, travel time, customer choice,
capacity, or barriers. Synthetic enrichment demonstrates plumbing only. Results
over large geographic extents can be distorted by one local projection. Scores
rank screened opportunities within the current run; they are not comparable to
an external benchmark and do not predict site performance.
