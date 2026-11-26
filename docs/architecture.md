# Architecture

GeoSpatial Capabilities is a local-first monorepo with two runtime services:

```text
Browser
  -> Next.js workbench (port 3000, same-origin /api/*)
       -> server-side API proxy (OWGEO_API_UPSTREAM_URL)
            -> FastAPI REST API (port 8000)
                 -> SQLite metadata
                 -> local upload and analysis directories
                 -> GeoPandas / scikit-learn analysis modules
                 -> configured public-data services
```

The API owns authoritative workflow state. The browser never treats local
storage as a source of truth. Dataset metadata, mappings, cleaning state,
parameters, status, timestamps, warnings, and artifact locations are persisted
in SQLite; source and generated files use opaque internal IDs below `data/`.
The Next.js catch-all proxy forwards query strings, multipart uploads, and
binary downloads. Its upstream URL is server-side configuration rather than a
browser-bundled endpoint, so normal local and container deployments do not rely
on cross-origin requests.

## Main boundaries

- `apps/web`: four-step consultant workbench and Leaflet results map.
- `apps/web/app/api/[...path]`: same-origin proxy to the configured FastAPI
  upstream.
- `apps/api/app/routers`: HTTP validation and response shaping.
- `apps/api/app/services`: ingestion, inference, and cleaning.
- `apps/api/app/analysis`: pure geospatial calculations.
- `apps/api/app/enrichment`: provider registry and optional data adapters.
- `apps/api/app/reporting`: deterministic summaries and static map output.
- `data/uploads`: source files named by generated IDs.
- `data/analyses/<analysis-id>`: reproducible result artifacts and manifest.

FastAPI background tasks are intentionally sufficient for the MVP. A production
deployment should move analysis execution to a durable queue, store artifacts
in managed object storage, and run SQLite migrations against a managed
relational database.

## Request lifecycle

1. Upload validation checks size, extension, and tabular readability before
   saving a source file under a generated ID.
2. Field inference combines column-name evidence with value validity.
3. Cleaning preserves source values, marks every row, and writes separate valid
   and rejected artifacts.
4. Analysis records are created as `pending`, move through named stages, and
   finish as `completed` or `failed`.
5. The selected demand provider supplies no, synthetic, local, or Census ACS
   demand context. Optional BEA, HUD-USPS, OpenStreetMap, and
   openrouteservice adapters append their applicable attributes.
6. The engine converts WGS84 points to an estimated local projected CRS for
   metric operations and converts map layers back to WGS84.
7. Reporting packages only artifacts produced by the selected workflow,
   including service provenance, warnings, and provider disclaimers.

## Provider execution

The registry contains four mutually exclusive demand providers (`none`,
`synthetic_demo`, `local_spatial`, and `census_acs`) and four independently
selectable optional providers (`bea_regional`, `hud_usps`, `osm_poi`, and
`openrouteservice`).

Provider availability is configuration-aware and exposed through the provider
API. Network availability is verified only when a request is made. Public
adapters use short timeouts and local response caches. Expected upstream,
configuration, and coverage failures are fail-soft: output columns remain
present, warnings are attached, and the core spatial workflow continues.
openrouteservice is applied to the leading white-space candidates against the
uploaded locations; the other optional providers enrich location or geographic
context as appropriate.

## Security posture

The MVP never executes uploaded content, never uses an uploaded filename as a
filesystem path, limits upload size, validates allowed extensions, sanitizes
display names, and does not return stack traces in API responses. API keys and
tokens are read server-side from environment variables, excluded from
provenance and exported artifacts, and redacted before credential-echoing
responses are cached. The normal same-origin browser path does not expose those
credentials. CORS remains configurable for deliberate direct-to-FastAPI use.

## Production hardening

Priority changes are durable jobs with retries, authenticated project
ownership, malware scanning, managed database/object storage, rate limits,
observability, backup/retention controls, and a reviewed source for real demand
or demographic data.
