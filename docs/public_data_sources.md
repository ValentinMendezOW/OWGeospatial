# Public data sources

GeoSpatial Capabilities includes a focused set of U.S. public-data connectors for the
general location-strategy demo. They are optional, cached locally, and never
required for the deterministic offline workflow.

## Implemented

| Provider | Source and output | Configuration |
|---|---|---|
| `census_acs` | [2024 ACS 5-year](https://www.census.gov/data/developers/data-sets/acs-5year/2024.html) estimates joined to current Census TIGERweb tracts: population, population density, median household income, median home value, poverty rate, and unemployment rate | `OWGEO_CENSUS_API_KEY` |
| `bea_regional` | [BEA Regional API](https://apps.bea.gov/api/_pdf/bea_web_service_api_user_guide.pdf) CAINC1 line 3: latest available county per-capita personal income | `OWGEO_BEA_API_KEY` |
| `hud_usps` | [HUD-USPS ZIP Code Crosswalk API](https://www.huduser.gov/portal/dataset/uspszip-api.html): primary tract, county, and CBSA selected by highest residential-address allocation ratio | `OWGEO_HUD_USPS_TOKEN` |
| `osm_poi` | OpenStreetMap amenity counts from a configurable [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) endpoint | `OWGEO_OSM_ENABLED=true`; no key |
| `openrouteservice` | [Driving-car matrix](https://giscience.github.io/openrouteservice/v8.2.0/api-reference/endpoints/matrix/): nearest uploaded location by driving time and corresponding road distance for leading white-space opportunities | `OWGEO_ORS_API_KEY` |

The application reports configured provider health before analysis, but a
live service can still reject or time out a request. In particular, a HUD USER
token must have ZIP Code Crosswalk API entitlement; possessing a token alone is
not sufficient.

Every connector is fail-soft. Missing configuration, upstream downtime,
coverage gaps, quota failures, or entitlement errors produce warnings and null
provider fields without stopping the core geospatial analysis. Results and
exports record non-secret provenance such as source, dataset, vintage, and
selection method. Keys and tokens are never written to provenance or artifacts.

Public endpoints have usage policies, rate limits, and no production service
level agreement. Review source terms and obtain appropriate commercial access
before using the workbench for production-scale workloads.

## Verification

`scripts/verify_demo.py` runs entirely offline with the bundled local
enrichment layer. `scripts/verify_demo.py --public` makes live Census, BEA,
HUD-USPS, and openrouteservice calls and verifies their expected output and
provenance. OpenStreetMap is excluded from this gate because shared Overpass
availability is not deterministic.

## Roadmap, not implemented

The next no- or low-friction public sources should be added only for demos that
need their subject matter:

- CDC PLACES for community health indicators
- FEMA National Risk Index and hazards
- EPA Facility Registry Service for regulated facilities
- BLS labor-market and industry measures
- FCC broadband availability
- BTS transportation access and freight context
- NOAA climate and weather normals
- USGS elevation, land, and hazard context
- Census geocoding for address-only inputs, subject to accuracy review

These sources are not wired into the current provider registry. Commercial
POI, parcel/property, mobility/foot-traffic, enterprise geocoding/routing, and
market-demographic services likewise require separate licensed access and are
not represented as public data.
