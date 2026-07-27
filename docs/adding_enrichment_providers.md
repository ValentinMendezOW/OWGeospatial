# Adding an enrichment provider

Providers isolate optional data sources from the analysis engine. A provider
declares its name, category, description, supported geography and geometry,
required configuration, available fields, a health check, and an enrichment
method.

`category = "demand"` identifies a mutually exclusive demand source.
`category = "optional"` identifies a service that can be combined with the
selected demand source. The built-in registry currently contains:

- Demand: `none`, `synthetic_demo`, `local_spatial`, `census_acs`
- Optional: `bea_regional`, `hud_usps`, `osm_poi`, `openrouteservice`

To add one:

1. Implement the provider contract in `apps/api/app/enrichment/`.
2. Set a stable `name`, `category`, `required_configuration`, supported
   geography and geometry, and stable `available_fields`.
3. Validate configuration without making a network request at import time.
   `health()` should distinguish missing or invalid configuration from a
   configured service whose live availability is not yet known.
4. Return a copy with input geometry and stable field names. Expected
   configuration, network, quota, entitlement, or coverage failures must leave
   the analysis usable and attach a concise warning rather than expose an
   upstream response or secret.
5. Add `result.attrs["enrichment_provenance"]` with source, dataset,
   vintage, and material selection or methodology details. Add
   `enrichment_disclaimer` when attribution or source terms require it.
6. Register one instance in the default provider registry and, if it is
   user-selectable, add its name to the analysis request model and workbench
   provider configuration.
7. Add deterministic tests with all external calls mocked, covering success,
   missing configuration, fail-soft behavior, caching, and secret redaction.
8. Document source, license, geographic coverage, refresh frequency, and
   interpretation limits in
   [public data sources](public_data_sources.md) when applicable.

External providers must set short timeouts, cache responses where permitted,
throttle or batch requests, and fail without breaking core analyses. Cache keys
must never contain raw credentials, and cached payloads must redact credentials
that an upstream service echoes. Do not put keys or tokens in provenance,
warnings, logs, fixtures, or exports.

The bundled OpenStreetMap example is disabled by default because public
Overpass endpoints are not designed for production-scale batch enrichment.
The HUD-USPS connector also illustrates a configured-but-unavailable state: a
valid HUD USER token must additionally be entitled to the ZIP Code Crosswalk
API.
