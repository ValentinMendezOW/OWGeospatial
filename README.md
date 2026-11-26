# GeoSpatial Capabilities

GeoSpatial Capabilities is a local-first geospatial analytics workbench for consultants.
It turns a CSV or Excel file of point locations into a traceable quality review,
footprint coverage, clustering, catchment overlap, directional cannibalization
screening, white-space rankings, an interactive map, and a downloadable
executive-ready evidence pack.

No paid API, cloud account, proprietary GIS platform, or LLM is required.

> The bundled data and its enrichment values are entirely synthetic and must
> not be used for real business decisions.

## Platform surfaces

- `/` introduces the internal capability, its consulting workflow, six project
  applications, priority-market data coverage, selected experience, and
  analytical guardrails.
- `/analysis-library` explains 15 repeatable analyses with decision questions,
  definitions, required inputs, outputs, examples, limitations, and visual aids.
- `/data-catalog` lists 162 direct source links across 22 priority geographies,
  with official, global and commercial options clearly labeled.
- `/workbench` opens the upload-to-evidence workflow and bundled live demo.

## ChatGPT Enterprise data advisor

The rollout package at
[`deliverables/Geospatial-Data-Advisor.zip`](deliverables/Geospatial-Data-Advisor.zip)
turns a plain-language map brief into:

- a recommended map and analytical unit;
- an official, public-data-first acquisition plan with direct source links;
- join keys, access requirements, vintage, rights, and confidence;
- a build sequence, gaps, paid-data decision, and decision-grade caveats.

Its priority catalog covers the United States, Mexico, Canada, Brazil, Chile,
the main Eurozone markets, the United Arab Emirates, Saudi Arabia, Japan, and
South Korea, with documented global fallbacks. The package contains
`SKILL.md`, its ChatGPT interface metadata, and progressively loaded regional
source references.

## Workflow

1. **Upload** a CSV, XLSX, or XLS file; select an Excel sheet and inspect the
   first rows, inferred types, and initial warnings.
2. **Detect and clean** geographic fields with confidence explanations,
   override any mapping, and review valid, rejected, duplicated, missing,
   invalid, and corrected records.
3. **Configure** catchment radius, DBSCAN distance, minimum cluster size,
   cannibalization thresholds, hex-grid size, scoring weights, optional
   competitors, optional market boundary, and enrichment.
4. **Review results** through a layered Leaflet map, headline KPIs, executive
   findings, sortable evidence tables, full methodology, and a ZIP download.

The UI uses business language throughout and labels the cannibalization result
as a directional screening proxy, not a sales forecast.

## Repository

```text
apps/
  api/
    app/
      analysis/       # coverage, clustering, overlap, risk, white space
      enrichment/     # local, synthetic, and public-data providers
      reporting/      # deterministic summary and static map
      routers/        # dataset and analysis REST workflows
      services/       # ingestion, detection, cleaning
    tests/
    Dockerfile
    pyproject.toml
  web/
    app/
    components/
    lib/
    tests/
    Dockerfile
sample_data/          # deterministic fictional metro inputs
scripts/              # sample generator and end-to-end verifier
docs/                 # architecture, methodology, provider guide
data/
  uploads/            # runtime-only, opaque file IDs
  analyses/           # runtime-only artifacts and manifests
docker-compose.yml
Makefile
```

The browser calls same-origin `/api/*` routes in Next.js, which proxy
server-side to FastAPI. This avoids depending on browser CORS configuration and
keeps upstream addresses out of browser bundles. SQLite stores workflow
metadata; uploaded files and analysis artifacts remain in local directories.
See [architecture](docs/architecture.md) for the full request lifecycle.

## Technology

- Python 3.11+, FastAPI, SQLAlchemy, Pydantic, GeoPandas, Pandas, Shapely,
  PyProj, scikit-learn, Jinja2, Matplotlib, and Pytest
- Next.js, React, TypeScript, Tailwind CSS, vendored Leaflet, Vitest, and
  Playwright
- SQLite and local filesystem storage
- Dockerfiles and Docker Compose

## Native setup

Prerequisites are Python 3.11+, Node.js 20.9+ (Node 22 recommended), and npm.
The macOS/Linux shortcuts also require GNU Make.

### Windows PowerShell

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e "apps/api[dev]"
npm --prefix apps/web ci
npm --prefix apps/web exec -- playwright install chromium
.\.venv\Scripts\python.exe scripts/generate_sample_data.py
```

Start the API and web app in separate terminals:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir apps/api --reload --port 8000
npm --prefix apps/web run dev
```

### macOS or Linux

```bash
make setup
make dev
```

`make dev` runs the API and web development servers together. Use `make api`
and `make web` in separate terminals when independent logs are more convenient.

Open:

- Platform landing page: <http://localhost:3000>
- Analysis workbench: <http://localhost:3000/workbench>
- API: <http://localhost:8000>
- Interactive API documentation: <http://localhost:8000/docs>
- Health check: <http://localhost:8000/api/health>

Tables and runtime directories are created automatically on API startup.

## Docker Compose

```bash
docker compose up --build
```

The same frontend and API URLs are exposed on ports 3000 and 8000. Runtime data
is mounted from `./data`. Stop the stack with:

```bash
docker compose down
```

## Render

[`render.yaml`](render.yaml) provisions the Next.js application and FastAPI
service as two Render web services in Virginia. Both default to Render's free
instance type. Render generates a private proxy token and shares it between the
services, while the four public-data credentials are entered as secrets during
the first Blueprint setup.

To deploy, push this repository to GitHub, GitLab, or Bitbucket, then create a
new Blueprint in Render from that repository. The free API filesystem is
temporary, so uploads and completed analyses are cleared when the service
restarts or spins down. For a persistent internal demo, move the API to a paid
instance and mount a persistent disk at `/app/data`.

## Demo

Generate the deterministic sample inputs at any time:

```powershell
.\.venv\Scripts\python.exe scripts/generate_sample_data.py
```

On macOS/Linux, use `make sample-data`.

The bundle contains:

- 76 fictional Dallas, Texas store-source rows, including ZIP Codes, one blank
  row, and deliberate missing, invalid, duplicate, text-formatted, and swapped
  coordinates
- the same source in CSV and multi-sheet Excel formats
- 30 fictional Dallas-area competitor points
- one compact fictional Dallas market boundary
- 51 synthetic demographic and demand zones

Run the automated API-level demo after setup:

```powershell
.\.venv\Scripts\python.exe scripts/verify_demo.py
```

On macOS/Linux, use `make demo`.

This default verification is deterministic and offline: it uses the bundled
local enrichment layer and makes no public-service requests. To exercise the
configured U.S. public connectors, run:

```powershell
.\.venv\Scripts\python.exe scripts/verify_demo.py --public
```

The live mode exercises Census ACS, BEA, HUD-USPS, and openrouteservice, and
therefore requires their environment variables and network access.

In the web app, click **Use bundled demo data** for the fastest path, or upload
`sample_data/stores_messy.csv`. Accept or adjust the detected mapping, clean it,
then configure an analysis. Add `sample_data/competitors.csv`,
`sample_data/market_boundary.geojson`, and
`sample_data/synthetic_enrichment.geojson` to exercise every optional local
input.

## Environment variables

Copy `.env.example` to the repository-root `.env` for backend and Docker
Compose overrides. Never commit real keys or tokens. For native frontend
development, put `OWGEO_API_UPSTREAM_URL=http://127.0.0.1:8000/api` in
`apps/web/.env.local`; Next.js does not load the repository-root file when
started from `apps/web`.

| Variable | Default | Purpose |
|---|---:|---|
| `OWGEO_DATA_DIR` | `./data` | Upload, metadata, cache, and artifact root |
| `OWGEO_DATABASE_URL` | SQLite below data root | SQLAlchemy database URL |
| `OWGEO_MAX_UPLOAD_MB` | `50` | Upload limit |
| `OWGEO_CORS_ORIGINS` | local web URLs | Comma-separated allowed origins |
| `OWGEO_API_UPSTREAM_URL` | `http://127.0.0.1:8000/api` | Server-side target for the Next.js same-origin `/api` proxy |
| `OWGEO_CENSUS_API_KEY` | unset | Census ACS and TIGER tract enrichment |
| `OWGEO_BEA_API_KEY` | unset | BEA Regional CAINC1 enrichment |
| `OWGEO_HUD_USPS_TOKEN` | unset | HUD-USPS ZIP crosswalk; token must be entitled to this dataset |
| `OWGEO_ORS_API_KEY` | unset | openrouteservice driving-car matrix |
| `OWGEO_PUBLIC_DATA_CACHE_DIR` | `./data/cache/public` | Cached public-service responses |
| `OWGEO_EXTERNAL_TIMEOUT_SECONDS` | `12` | Shared public-service request timeout |
| `OWGEO_OSM_ENABLED` | `false` | Enable optional OSM POI enrichment |
| `OWGEO_OVERPASS_URL` | public Overpass URL | Configurable endpoint |
| `OWGEO_OSM_TIMEOUT_SECONDS` | `8` | Short external-request timeout |
| `OWGEO_OSM_CACHE_DIR` | `./data/cache/osm` | Local response cache |

`NEXT_PUBLIC_API_BASE_URL` remains an optional browser-visible override, but
the same-origin proxy is the recommended default. A direct browser target
requires matching CORS configuration and a frontend rebuild. Public Overpass
endpoints are disabled by default and are not suitable for production-scale
batch traffic.

## Enrichment providers

The registry exposes eight providers. An analysis selects one **demand**
provider and may add any available **optional** services.

| Category | Provider | Behavior |
|---|---|---|
| Demand | `none` | Geometry only; no demand signal |
| Demand | `synthetic_demo` | Deterministic demonstration values |
| Demand | `local_spatial` | Spatial join from a user-supplied layer |
| Demand | `census_acs` | 2024 ACS tract population, density, income, home value, poverty, and unemployment |
| Optional | `bea_regional` | Latest county CAINC1 per-capita personal income |
| Optional | `hud_usps` | Primary tract, county, and CBSA for each ZIP by residential-address ratio |
| Optional | `osm_poi` | Nearby amenity counts from OpenStreetMap Overpass |
| Optional | `openrouteservice` | Nearest reference location by driving time and road distance |

External integrations fail soft: unavailable services leave the core analysis
running, add user-visible warnings, and retain source/vintage/method details in
the analysis provenance. A configured HUD token can still be rejected if its
HUD USER account lacks ZIP Code Crosswalk API entitlement. See
[public data sources](docs/public_data_sources.md) for source links and scope.

## API

The principal endpoints are:

```text
GET  /api/health
GET  /api/providers
POST /api/datasets/upload
GET  /api/datasets/{dataset_id}
GET  /api/datasets/{dataset_id}/preview
POST /api/datasets/{dataset_id}/field-mapping
POST /api/datasets/{dataset_id}/clean
POST /api/analyses
GET  /api/analyses/{analysis_id}
GET  /api/analyses/{analysis_id}/results
GET  /api/analyses/{analysis_id}/layers/{layer_name}
GET  /api/analyses/{analysis_id}/download
```

Analysis jobs report Pending, Running, Completed, or Failed plus a named stage
and progress. FastAPI background tasks are intentionally an MVP choice; a
production deployment needs a durable queue.

## Analysis methodology

WGS84 points are projected to an estimated local metric CRS for distance, area,
buffer, and intersection work, then returned to WGS84 for mapping. The manifest
records the CRS, parameters, dataset fingerprint, fixed random seed, software
versions, timestamp, and generated artifacts.

- Coverage dissolves radius buffers and reports unique and redundant area.
- DBSCAN uses deterministic haversine distance.
- Overlap uses a spatial index before exact intersection calculations.
- Cannibalization uses:
  `100 × (0.70 × overlap_ratio + 0.30 × exp(-distance_km / radius_km))`.
- White-space uses normalized distance, optional demand, and competitor
  pressure. Missing-component weights are redistributed proportionally.

Without demand, the result is named a **structural coverage-gap score**. See
[methodology](docs/methodology.md) for exact definitions and caveats.

## Tests and quality checks

```powershell
.\.venv\Scripts\python.exe -m pytest apps/api/tests -q
npm --prefix apps/web test
npm --prefix apps/web run build
npm --prefix apps/web run test:e2e
```

On macOS/Linux, `make test` runs the backend suite, frontend tests, production
build, and browser smoke test; `make lint` runs the aggregate static checks.
`make setup` installs Playwright's Chromium browser for that smoke test.

## Known MVP limitations

- Optimized for a compact city or metro and roughly 10,000 locations or fewer.
- Catchments are radius buffers, not drive-time polygons or customer trade
  areas.
- No address geocoding is attempted; uploaded data must include coordinates.
- White-space and cannibalization scores are screening signals, not causal
  forecasts or investment recommendations.
- SQLite, local artifacts, and in-process background tasks are single-node MVP
  choices.
- No enterprise authentication, tenancy, collaboration, or cloud
  infrastructure is included. Routing is a screening metric for top
  opportunities, not a full network-optimization engine.

## Production priorities

The highest-value next steps are a durable worker queue, managed relational and
object storage, authenticated project ownership, malware scanning and retention
controls, observability and retries, validated commercial demand data, and
road-network travel-time catchments. Calibrate the screening formulas against
customer-origin and location-performance evidence before operational use.

To add an enrichment integration, follow
[adding enrichment providers](docs/adding_enrichment_providers.md).
