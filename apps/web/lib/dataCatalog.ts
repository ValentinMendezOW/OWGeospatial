export type CatalogSource = {
  need: string;
  name: string;
  url: string;
  coverage: string;
  access: string;
  guardrail: string;
};

export type CatalogGeography = {
  id: string;
  name: string;
  region: "Americas" | "Europe and EMEA" | "Asia and global";
  note?: string;
  sources: CatalogSource[];
};

type DataCatalogLink = {
  label: string;
  url: string;
};

type DataCatalogEntry = {
  need: string;
  sources: DataCatalogLink[];
  usefulData: string;
  access: string;
  guardrail: string;
};

type DataCatalogGeography = {
  id: string;
  name: string;
  region: "Americas" | "Europe and EMEA" | "Asia and global";
  note?: string;
  entries: DataCatalogEntry[];
};

export const dataCatalogUpdated = "2026-07-27";

const americasCatalog: DataCatalogGeography[] = [
  {
    id: "united-states",
    name: "United States",
    region: "Americas",
    entries: [
      {
        need: "Population, housing, income, business",
        sources: [
          {
            label: "US Census Bureau API datasets",
            url: "https://www.census.gov/data/developers/data-sets.html",
          },
        ],
        usefulData:
          "Decennial Census, ACS and business statistics from nation through block or tract, depending on the table",
        access: "REST; key required above the documented daily threshold",
        guardrail:
          "Match table year to geography vintage. ACS is an estimate with margins of error.",
      },
      {
        need: "Modeled population surface",
        sources: [
          {
            label: "WorldPop United States population",
            url: "https://hub.worldpop.org/geodata/summary?id=6545",
          },
        ],
        usefulData:
          "2020 modeled population counts at 3 arc-second resolution, about 100 meters at the equator, in GeoTIFF",
        access: "Direct download; CC BY 4.0 with attribution",
        guardrail:
          "A modeled redistribution, not an official Census count. Preserve the product year and method.",
      },
      {
        need: "Commercial demographics and enrichment",
        sources: [
          {
            label: "Esri Demographics for the United States",
            url: "https://doc.arcgis.com/en/esri-demographics/latest/esri-demographics/united-states.htm",
          },
          {
            label: "ArcGIS GeoEnrichment Service",
            url: "https://developers.arcgis.com/rest/geoenrichment/",
          },
        ],
        usefulData:
          "Current-year estimates, projections, consumer indicators, POIs and demographic attributes for points, polygons and standard geographies",
        access:
          "Paid ArcGIS account and service credits; country documentation is public",
        guardrail:
          "Licensed commercial estimates. Confirm variable vintage, provider, location accuracy and redistribution rights.",
      },
      {
        need: "Boundaries and geographic codes",
        sources: [
          {
            label: "TIGER/Line and TIGERweb",
            url: "https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html",
          },
        ],
        usefulData:
          "States, counties, tracts, block groups, ZCTAs, roads and other legal or statistical geography",
        access: "Bulk SHP or GPKG and map services; no key",
        guardrail:
          "ZCTAs are statistical approximations, not USPS ZIP delivery areas.",
      },
      {
        need: "ZIP code crosswalks",
        sources: [
          {
            label: "HUD-USPS ZIP Code Crosswalk",
            url: "https://www.huduser.gov/portal/datasets/usps_crosswalk.html",
          },
        ],
        usefulData:
          "Quarterly allocation ratios between USPS ZIP codes and tracts, counties, CBSAs and other geographies",
        access:
          "File downloads and REST API; account and token required for the API",
        guardrail:
          "ZIP codes are delivery geographies, not polygons. Use the correct ratio direction and record the quarter.",
      },
      {
        need: "Address geocoding",
        sources: [
          {
            label: "Census Geocoder",
            url: "https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html",
          },
        ],
        usefulData:
          "Address and coordinate matching to Census geographies",
        access: "REST and batch",
        guardrail:
          "Uses MAF/TIGER address ranges. Do not claim rooftop precision.",
      },
      {
        need: "Regional economics",
        sources: [
          {
            label: "BEA API",
            url: "https://apps.bea.gov/API/signup/index.cfm",
          },
        ],
        usefulData:
          "GDP, income, employment and regional accounts at state, county or metro level, depending on the dataset",
        access: "REST; registered key",
        guardrail: "Preserve line code, unit, year and revision status.",
      },
      {
        need: "Bank branches and deposits",
        sources: [
          {
            label: "FDIC BankFind Suite API",
            url: "https://api.fdic.gov/banks/docs",
          },
        ],
        usefulData:
          "Institutions, branch locations, Summary of Deposits, structure history and financial records",
        access: "REST JSON or CSV and bulk; no key currently required",
        guardrail:
          "Use regulatory reporting definitions. Track branch status, reporting date and Summary of Deposits year.",
      },
      {
        need: "Mortgage lending",
        sources: [
          {
            label: "FFIEC HMDA Data Browser",
            url: "https://ffiec.cfpb.gov/data-browser/",
          },
        ],
        usefulData:
          "Public mortgage applications, originations, denials, loan attributes, lenders and borrower characteristics by reported geography",
        access: "Browser, CSV downloads and API; no account for public data",
        guardrail:
          "Public records protect applicant privacy and do not cover every mortgage. Preserve reporting year and action definitions.",
      },
      {
        need: "Labor and prices",
        sources: [
          {
            label: "BLS Public Data API",
            url: "https://www.bls.gov/developers/home.htm",
          },
          {
            label: "BLS Local Area Unemployment Statistics",
            url: "https://www.bls.gov/lau/",
          },
        ],
        usefulData:
          "Employment, unemployment, labor force, wages, CPI and projections; local geography varies by series",
        access:
          "REST and downloads; limited no-key API v1, registered v2",
        guardrail:
          "Series geography, seasonal treatment and cadence vary. Retain the series ID and revision status.",
      },
      {
        need: "Workplace and commuting flows",
        sources: [
          {
            label: "LEHD Origin-Destination Employment Statistics",
            url: "https://lehd.ces.census.gov/data/",
          },
        ],
        usefulData:
          "Origin-destination flows plus residence and workplace characteristics at census-block detail",
        access: "State-based public downloads and OnTheMap; no key",
        guardrail:
          "Tabulated and modeled administrative data are subject to imputation and nonsampling error. Match the LODES version to Census block vintage.",
      },
      {
        need: "Business establishments by industry",
        sources: [
          {
            label: "County Business Patterns API",
            url: "https://www.census.gov/data/developers/data-sets/cbp-zbp/cbp-api.html",
          },
        ],
        usefulData:
          "Establishments, employment and payroll by industry at county, ZIP Code Business Patterns and other published levels",
        access: "REST API and downloads; key above documented thresholds",
        guardrail:
          "Disclosure protections and industry classifications vary by year. ZBP uses ZIP codes, not ZCTAs.",
      },
      {
        need: "Housing market values",
        sources: [
          {
            label: "Zillow Home Value Index",
            url: "https://www.zillow.com/research/data/",
          },
        ],
        usefulData:
          "Modeled home-value and market-change time series for national, state, metro, county, city and ZIP-level products where available",
        access: "Public CSV downloads; no API key",
        guardrail:
          "ZHVI is a modeled index of typical values, not transaction or appraisal data. Check geography availability, methodology and Zillow terms.",
      },
      {
        need: "Flood risk",
        sources: [
          {
            label: "FEMA Map Service Center and NFHL",
            url: "https://msc.fema.gov/",
          },
        ],
        usefulData:
          "Effective flood zones, FIRM panels and flood studies",
        access: "Bulk geodatabase and web services",
        guardrail:
          "Regulatory use requires the current effective FEMA product.",
      },
      {
        need: "Climate and weather",
        sources: [
          {
            label: "NOAA Climate Data Online",
            url: "https://www.ncei.noaa.gov/cdo-web/webservices/v2",
          },
        ],
        usefulData:
          "Stations, daily and monthly climate, normals and severe weather",
        access: "REST; token and quotas",
        guardrail:
          "Near-real-time and historical products have different QA status.",
      },
      {
        need: "Broadband availability",
        sources: [
          {
            label: "FCC National Broadband Map",
            url: "https://broadbandmap.fcc.gov/",
          },
        ],
        usefulData:
          "Provider-reported fixed broadband availability by serviceable location and mobile coverage by technology and speed",
        access:
          "Interactive map, CSV and GIS downloads, and documented public data routes",
        guardrail:
          "Availability is provider-reported and challenge-adjusted, not observed adoption or performance. Record the as-of date.",
      },
      {
        need: "Health",
        sources: [
          {
            label: "CDC PLACES",
            url: "https://www.cdc.gov/places/tools/data-portal.html",
          },
        ],
        usefulData:
          "Modeled health measures at county, place, tract and ZCTA level",
        access: "API or download; no account normally",
        guardrail: "Modeled estimates are not direct event counts.",
      },
      {
        need: "Terrain and national base layers",
        sources: [
          {
            label: "USGS The National Map",
            url: "https://www.usgs.gov/the-national-map-data-delivery/gis-data-download",
          },
        ],
        usefulData:
          "3DEP elevation and LiDAR, hydrography, names, structures and transport",
        access: "Bulk, APIs and OGC or Esri services; no key",
        guardrail: "Product update cycles differ.",
      },
      {
        need: "Transport",
        sources: [
          {
            label: "BTS National Transportation Atlas Database",
            url: "https://www.bts.gov/ntad",
          },
          {
            label: "FHWA Highway Performance Monitoring System",
            url: "https://www.fhwa.dot.gov/policyinformation/hpms.cfm",
          },
        ],
        usefulData:
          "Networks, terminals, facilities, corridors, and highway extent, condition, performance and use",
        access: "Bulk geodatabases, services and public releases",
        guardrail:
          "Layer owners and vintages differ. HPMS mixes universe and sample data.",
      },
      {
        need: "Places and competitor locations",
        sources: [
          {
            label: "Google Places API",
            url: "https://developers.google.com/maps/documentation/places/web-service/overview",
          },
        ],
        usefulData:
          "Searchable establishments and POIs with place IDs, coordinates, categories, contact details, hours and selected attributes",
        access:
          "Paid Google Maps Platform service; billing and API key or OAuth token required",
        guardrail:
          "Review storage, display, attribution and redistribution restrictions before using results in a client dataset.",
      },
      {
        need: "Routing and travel-time matrices",
        sources: [
          {
            label: "OSRM API",
            url: "https://project-osrm.org/docs/v5.5.1/api/",
          },
          {
            label: "OpenRouteService API",
            url: "https://openrouteservice.org/dev/",
          },
        ],
        usefulData:
          "Routes, nearest-road matches, travel-time matrices, isochrones and network snapping, depending on the engine",
        access:
          "OSRM is open source and self-hostable; OpenRouteService requires a key and enforces plan limits",
        guardrail:
          "Public endpoints are not production SLAs. Validate network vintage, travel profile, quotas and attribution.",
      },
      {
        need: "Soil and crops",
        sources: [
          {
            label: "USDA SSURGO",
            url: "https://www.nrcs.usda.gov/resources/data-and-reports/soil-survey-geographic-database-ssurgo",
          },
          {
            label: "USDA Cropland Data Layer",
            url: "https://data.nass.usda.gov/Research_and_Science/Cropland/Release/index.php",
          },
        ],
        usefulData:
          "Soil map units and attributes plus annual crop-class raster",
        access: "Bulk downloads and soil services",
        guardrail:
          "Cropland Data Layer classification is modeled remote-sensing output.",
      },
    ],
  },
  {
    id: "mexico",
    name: "Mexico",
    region: "Americas",
    entries: [
      {
        need: "Census and boundaries",
        sources: [
          {
            label: "INEGI Marco Geoestadístico",
            url: "https://www.inegi.org.mx/temas/mg/",
          },
        ],
        usefulData:
          "States, municipalities, localities, AGEBs and blocks",
        access: "Bulk vectors and services",
        guardrail:
          "Geo-statistical limits do not establish legal political boundaries.",
      },
      {
        need: "Official population and economy",
        sources: [
          {
            label: "INEGI",
            url: "https://www.inegi.org.mx/",
          },
          {
            label: "INEGI Indicators API",
            url: "https://www.inegi.org.mx/servicios/api_indicadores.html",
          },
        ],
        usefulData:
          "Population, household income and expenditure, GDP, economic activity and sector indicators across supported geographies",
        access:
          "Portal downloads plus JSON or XML API; registered token for the API",
        guardrail:
          "Retain dataset or indicator ID, unit, period, geography code and boundary vintage.",
      },
      {
        need: "Marginality and social disadvantage",
        sources: [
          {
            label: "CONAPO Marginality Indices 2020",
            url: "https://www.gob.mx/conapo/documentos/indices-de-marginacion-2020-284372",
          },
        ],
        usefulData:
          "2020 marginality indices and component indicators for states, municipalities, localities and urban AGEBs where published",
        access: "Public portal and downloadable collection; no API documented",
        guardrail:
          "An index for area-level screening, not a household score. Keep geography level, methodology and 2020 vintage visible.",
      },
      {
        need: "Modeled population surface",
        sources: [
          {
            label: "WorldPop Mexico population",
            url: "https://hub.worldpop.org/geodata/summary?id=50018",
          },
        ],
        usefulData:
          "2020 modeled population counts at 3 arc-second resolution, about 100 meters at the equator, in GeoTIFF",
        access: "Direct download; CC BY 4.0 with attribution",
        guardrail:
          "A modeled redistribution adjusted to a UN population estimate, not an official INEGI count. Preserve the product year and method.",
      },
      {
        need: "Commercial demographics and enrichment",
        sources: [
          {
            label: "Esri Demographics for Mexico",
            url: "https://doc.arcgis.com/en/esri-demographics/latest/esri-demographics/mexico.htm",
          },
          {
            label: "ArcGIS GeoEnrichment Service",
            url: "https://developers.arcgis.com/rest/geoenrichment/",
          },
        ],
        usefulData:
          "Demographic estimates, household attributes, purchasing power, consumer spending, POIs and enrichment for points, polygons and standard geographies",
        access:
          "Paid ArcGIS account and service credits; country documentation is public",
        guardrail:
          "Licensed commercial estimates with mixed source vintages. Confirm variable provider, geography, release date and redistribution rights.",
      },
      {
        need: "Household socioeconomic classification",
        sources: [
          {
            label: "AMAI Niveles Socioeconómicos",
            url: "https://www.amai.org/NSE/",
          },
        ],
        usefulData:
          "AMAI methodology, rules and estimates for classifying Mexican households into seven socioeconomic levels",
        access:
          "Public methodology and published estimates; no geospatial API documented",
        guardrail:
          "A household classification model, not observed neighborhood income or a ready-made point dataset. Confirm the applicable rule and usage rights.",
      },
      {
        need: "Establishments and POIs",
        sources: [
          {
            label: "INEGI DENUE API",
            url: "https://www.inegi.org.mx/servicios/api_denue.html",
          },
          {
            label: "INEGI DENUE map and downloads",
            url: "https://www.inegi.org.mx/app/mapa/denue/default.aspx",
          },
        ],
        usefulData:
          "Millions of establishments with activity, size, address and coordinates",
        access: "Interactive map, bulk downloads and REST JSON; API token",
        guardrail:
          "Edition-based. Points are establishments, not parcels.",
      },
      {
        need: "Places and competitor locations",
        sources: [
          {
            label: "Google Places API",
            url: "https://developers.google.com/maps/documentation/places/web-service/overview",
          },
        ],
        usefulData:
          "Searchable establishments and POIs with place IDs, coordinates, categories, contact details, hours and selected attributes",
        access:
          "Paid Google Maps Platform service; billing and API key or OAuth token required",
        guardrail:
          "Review storage, display, attribution and redistribution restrictions before using results in a client dataset.",
      },
      {
        need: "Roads and routing",
        sources: [
          {
            label: "INEGI Red Nacional de Caminos",
            url: "https://www.inegi.org.mx/servicios/Ruteo/",
          },
        ],
        usefulData:
          "Roads, urban streets, rural paths, tolls and connectivity",
        access: "SHP, tables and routing services",
        guardrail:
          "Record the annual network vintage and route-service date.",
      },
      {
        need: "Routing and travel-time matrices",
        sources: [
          {
            label: "OSRM API",
            url: "https://project-osrm.org/docs/v5.5.1/api/",
          },
          {
            label: "OpenRouteService API",
            url: "https://openrouteservice.org/dev/",
          },
        ],
        usefulData:
          "Routes, nearest-road matches, travel-time matrices, isochrones and network snapping, depending on the engine",
        access:
          "OSRM is open source and self-hostable; OpenRouteService requires a key and enforces plan limits",
        guardrail:
          "Public endpoints are not production SLAs. Validate network vintage, travel profile, quotas and attribution.",
      },
      {
        need: "Hazards",
        sources: [
          {
            label: "CENAPRED Atlas Nacional de Riesgos",
            url: "https://www.atlasnacionalderiesgos.gob.mx/",
          },
        ],
        usefulData:
          "Hazard, exposure, vulnerability and municipal risk indicators",
        access: "Viewer; bulk or API varies by layer",
        guardrail:
          "Use for screening unless layer metadata supports a stronger use.",
      },
      {
        need: "Environment and biodiversity",
        sources: [
          {
            label: "CONABIO Geoportal",
            url: "https://www.conabio.gob.mx/informacion/gis/",
          },
        ],
        usefulData:
          "Biodiversity, protected areas, land cover, hydrology and climate",
        access: "SHP, KML and MrSID",
        guardrail:
          "Default CC BY-NC terms can block commercial use.",
      },
      {
        need: "Integrated economic context",
        sources: [
          {
            label: "Data México API",
            url: "https://www.economia.gob.mx/datamexico/es/about/infoapi",
          },
        ],
        usefulData:
          "Trade, production, employment, education, health and DENUE aggregations",
        access: "API and CSV or JSON",
        guardrail:
          "Prefer the underlying owner for production reuse. Portal terms are restrictive or ambiguous.",
      },
      {
        need: "Digital adoption",
        sources: [
          {
            label: "INEGI ENDUTIH 2024",
            url: "https://www.inegi.org.mx/programas/endutih/2024/",
          },
        ],
        usefulData:
          "Household and individual internet access, device ownership and digital-use indicators at published survey estimation domains",
        access: "Public tables, downloads and microdata; no uniform API",
        guardrail:
          "Survey estimates are not address or block-level observations. Apply weights, precision measures and published estimation domains.",
      },
      {
        need: "Banking portfolios and distribution",
        sources: [
          {
            label: "CNBV Portafolio de Información",
            url: "https://portafolioinfo.cnbv.gob.mx/Paginas/Inicio.aspx",
          },
        ],
        usefulData:
          "Credit portfolios, deposits, financial statements, branches, correspondents and regulated-entity metrics; geography varies by module",
        access:
          "Interactive queries plus Excel and CSV downloads for supported modules",
        guardrail:
          "Definitions, institution coverage, confidentiality treatment and geographic detail vary. Preserve reporting period and regulatory perimeter.",
      },
      {
        need: "Industrial development policy",
        sources: [
          {
            label: "Plan México development hubs",
            url: "https://www.planmexico.gob.mx/polos",
          },
        ],
        usefulData:
          "PODECOBI development hubs, stated sector priorities and infrastructure or investment context",
        access:
          "Public web portal; machine-readable boundaries or API are not documented",
        guardrail:
          "Verify each hub's current legal instrument, exact boundary, incentives and implementation status before investment decisions.",
      },
      {
        need: "Social-property land",
        sources: [
          {
            label: "RAN geospatial system",
            url: "https://www.gob.mx/ran/es/articulos/ya-conoces-el-sistema-de-informacion-geoespacial-sig",
          },
        ],
        usefulData:
          "Agrarian nuclei and certified social-property records",
        access: "Account-based portal",
        guardrail:
          "Not a nationwide private cadastre and not a legal certificate.",
      },
      {
        need: "Health",
        sources: [
          {
            label: "SINBA",
            url: "https://sinba.salud.gob.mx/",
          },
        ],
        usefulData:
          "Births, deaths, health services and resources, and indicators",
        access: "Cubes and downloads; no uniform API",
        guardrail: "Geography and cadence vary by product.",
      },
    ],
  },
  {
    id: "canada",
    name: "Canada",
    region: "Americas",
    entries: [
      {
        need: "Census and socioeconomic",
        sources: [
          {
            label: "Statistics Canada WDS",
            url: "https://www.statcan.gc.ca/en/developers/wds",
          },
          {
            label: "2021 Census Profile API",
            url: "https://www12.statcan.gc.ca/wds-sdw/2021profile-profil2021-eng.cfm",
          },
        ],
        usefulData:
          "Provinces through dissemination areas or blocks, depending on the product",
        access: "REST JSON or SDMX and bulk CSV; no key stated",
        guardrail:
          "Observe suppression and prohibit re-identification.",
      },
      {
        need: "Boundaries",
        sources: [
          {
            label: "Statistics Canada boundary files",
            url: "https://www12.statcan.gc.ca/census-recensement/2021/geo/sip-pis/boundary-limites/index2021-eng.cfm?year=21",
          },
        ],
        usefulData:
          "Provinces, census divisions, CMAs and CAs, subdivisions, tracts, dissemination areas and blocks",
        access: "SHP, GML, GDB and services",
        guardrail: "Match census statistics and boundary vintage.",
      },
      {
        need: "Roads and addresses",
        sources: [
          {
            label: "GeoBase National Road Network",
            url: "https://open.canada.ca/data/en/dataset/3d282116-e556-400c-9306-ca1a3cada77f",
          },
        ],
        usefulData:
          "Road and ferry segments, junctions, names and address ranges",
        access: "GeoPackage and WMS",
        guardrail:
          "Address ranges support interpolation, not rooftop or title evidence.",
      },
      {
        need: "Weather, water and alerts",
        sources: [
          {
            label: "ECCC GeoMet",
            url: "https://api.weather.gc.ca/?f=html",
          },
        ],
        usefulData:
          "Live and archived weather, climate, water and alert collections",
        access: "OGC API and WMS; no key stated",
        guardrail: "Cadence and QA status are collection-specific.",
      },
      {
        need: "Wildfire",
        sources: [
          {
            label: "Canadian Wildland Fire Information System",
            url: "https://cwfis.cfs.nrcan.gc.ca/en/catalogue",
          },
        ],
        usefulData:
          "Active fires, hotspots, perimeters, burned areas and danger grids",
        access: "WMS, WFS, WCS and bulk",
        guardrail:
          "Operational feeds and historical inventories have different vintages.",
      },
      {
        need: "Place names",
        sources: [
          {
            label: "Canadian Geographical Names",
            url: "https://open.canada.ca/data/en/dataset/e27c6eba-3c5d-4051-9db2-082dc6411c2c",
          },
        ],
        usefulData:
          "Authoritative names, coordinates and feature types",
        access: "CSV, SHP, KML, WMS and Esri REST",
        guardrail: "Extracted weekly. Attribute the source.",
      },
      {
        need: "Health",
        sources: [
          {
            label: "PHAC Health Infobase API",
            url: "https://health-infobase.canada.ca/api/",
          },
        ],
        usefulData: "Public-health tables and indicators",
        access: "API; geography and cadence vary",
        guardrail: "Review collection-specific definitions.",
      },
      {
        need: "Canada Lands parcels",
        sources: [
          {
            label: "Canada Lands Survey System",
            url: "https://proxyinternet.nrcan.gc.ca/mb-nc/en/",
          },
        ],
        usefulData:
          "Territories, First Nations, national parks and offshore survey records",
        access: "Browser and survey plans",
        guardrail:
          "Does not cover most provincial private parcels. GIS is not legal boundary proof.",
      },
    ],
  },
  {
    id: "brazil",
    name: "Brazil",
    region: "Americas",
    entries: [
      {
        need: "Statistics",
        sources: [
          {
            label: "IBGE SIDRA API",
            url: "https://apisidra.ibge.gov.br/home/ajuda",
          },
        ],
        usefulData:
          "Census and survey tables by national, state, municipality and supported classifications",
        access: "REST JSON or XML; no key documented",
        guardrail: "Query-size limits. Cadence varies by table.",
      },
      {
        need: "Census boundaries",
        sources: [
          {
            label: "IBGE 2022 census-sector meshes",
            url: "https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais/26565-malhas-de-setores-censitarios-divisoes-intramunicipais.html",
          },
        ],
        usefulData:
          "Sectors, districts, subdistricts and neighborhoods",
        access: "SHP, GPKG and KML",
        guardrail:
          "Use 2022-vintage geography with 2022 census outputs.",
      },
      {
        need: "Addresses",
        sources: [
          {
            label: "IBGE CNEFE",
            url: "https://www.ibge.gov.br/estatisticas/sociais/populacao/38734-cadastro-nacional-de-enderecos-para-fins-estatisticos.html",
          },
        ],
        usefulData:
          "Georeferenced statistical addresses and unit type",
        access: "CSV or GeoJSON by state or municipality",
        guardrail:
          "An address is not proof of occupancy, ownership or parcel boundary.",
      },
      {
        need: "Formal labor and establishments",
        sources: [
          {
            label: "RAIS and CAGED microdata",
            url: "https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/estatisticas-trabalho/microdados-rais-e-caged",
          },
        ],
        usefulData:
          "Formal workers and establishments with municipality identifiers",
        access: "TXT bulk; RAIS annual and CAGED monthly",
        guardrail:
          "Anonymization, revision and formal-sector coverage limitations apply.",
      },
      {
        need: "Roads",
        sources: [
          {
            label: "DNIT VGeo and SNV",
            url: "https://www.gov.br/dnit/pt-br/assuntos/planejamento-e-pesquisa/dnit-geo/vgeo/vgeo",
          },
        ],
        usefulData:
          "Federal road network, jurisdiction, surface and kilometer reference",
        access: "SHP, KML and viewer",
        guardrail: "Record the network edition.",
      },
      {
        need: "Deforestation",
        sources: [
          {
            label: "INPE TerraBrasilis",
            url: "https://www.terrabrasilis.dpi.inpe.br/downloads/",
          },
        ],
        usefulData: "PRODES annual change and DETER alerts",
        access: "SHP, GPKG and GeoTIFF",
        guardrail: "Alerts or change do not determine legality.",
      },
      {
        need: "Health facilities",
        sources: [
          {
            label: "OpenDataSUS CNES",
            url: "https://opendatasus.saude.gov.br/dataset/cnes-cadastro-nacional-de-estabelecimentos-de-saude",
          },
        ],
        usefulData:
          "Public and private facilities, services, equipment, beds and coordinates",
        access: "CSV, JSON or XML API",
        guardrail:
          "Local managers supply the underlying data. Validate facility status.",
      },
      {
        need: "Hydrology",
        sources: [
          {
            label: "ANA Hidro Webservice",
            url: "https://www.ana.gov.br/hidrowebservice/swagger-ui/index.html",
          },
        ],
        usefulData:
          "Rainfall, river level and flow, telemetry and stations",
        access: "REST and Swagger; authentication expected for applicable services",
        guardrail: "Station and series cadence varies.",
      },
      {
        need: "Rural land",
        sources: [
          {
            label: "INCRA certified rural properties",
            url: "https://www.gov.br/pt-br/servicos/obter-coordenadas-e-baixar-os-arquivos-dos-imoveis-ruras-certificados",
          },
        ],
        usefulData:
          "Certified rural properties, settlements and quilombola territories",
        access: "Account or request, WMS, WFS and bulk",
        guardrail:
          "Not proof of current ownership and not a complete urban or private cadastre.",
      },
    ],
  },
  {
    id: "chile",
    name: "Chile",
    region: "Americas",
    entries: [
      {
        need: "Census and boundaries",
        sources: [
          {
            label: "INE Censo 2024",
            url: "https://censo2024.ine.gob.cl/ine-publica-bases-de-datos-a-nivel-de-manzana-y-cartografia-del-censo-de-poblacion-y-vivienda-2024/",
          },
          {
            label: "INE Geodatos Abiertos",
            url: "https://www.ine.gob.cl/herramientas/portal-de-mapas/geodatos-abiertos",
          },
        ],
        usefulData:
          "Census variables and cartography down to blocks and rural localities",
        access: "Bulk CSV, SHP and GDB",
        guardrail:
          "CC BY-SA 4.0 share-alike and re-identification restrictions apply.",
      },
      {
        need: "Labor",
        sources: [
          {
            label: "INE Encuesta Nacional de Empleo",
            url: "https://www.ine.gob.cl/estadisticas-por-tema/mercado-laboral/ocupacion-y-desocupacion",
          },
        ],
        usefulData:
          "Employment and unemployment at supported estimation domains",
        access: "Downloads and tools; monthly moving quarters",
        guardrail: "Geography is not uniformly local.",
      },
      {
        need: "Cross-agency spatial catalog",
        sources: [
          {
            label: "IDE Chile Geoportal",
            url: "https://geoportal.cl/index.php/catalog",
          },
        ],
        usefulData:
          "Government vector, raster, imagery and services",
        access:
          "WMS, WFS, Esri, SHP, GeoTIFF, GeoJSON, GDB and KML",
        guardrail:
          "IDE is often a connector. Retain the original provider and terms.",
      },
      {
        need: "Environment",
        sources: [
          {
            label: "SINIA",
            url: "https://sinia.mma.gob.cl/que-es-el-sinia/",
          },
        ],
        usefulData:
          "Protected areas, native forest, air, waste and environmental regulation",
        access: "Viewer, catalog and services",
        guardrail: "Cadence and licence are layer-specific.",
      },
      {
        need: "Transport and logistics",
        sources: [
          {
            label: "Observatorio Logístico",
            url: "https://datos.observatoriologistico.cl/home",
          },
        ],
        usefulData:
          "Roads, ports, borders and logistics performance",
        access: "Catalog and API; API key directed",
        guardrail: "Aggregates multiple source agencies.",
      },
      {
        need: "Mobility studies",
        sources: [
          {
            label: "SECTRA territorial information",
            url: "https://www.sectra.gob.cl/informacion-territorial/",
          },
        ],
        usefulData:
          "Origin-destination studies, zones, road axes, blocks and imagery",
        access: "Project and city downloads",
        guardrail: "Study-specific vintages and coverage.",
      },
      {
        need: "Health facilities",
        sources: [
          {
            label: "MINSAL and DEIS open data",
            url: "https://datos.gob.cl/",
          },
        ],
        usefulData:
          "Facility points, provider type, status and emergency services",
        access: "CSV",
        guardrail:
          "Confirm the current resource record and update date.",
      },
      {
        need: "Hazards",
        sources: [
          {
            label: "SENAPRED Chile Preparado",
            url: "https://senapred.cl/visor-preparado/",
          },
        ],
        usefulData:
          "Tsunami, wildfire and volcanic hazards, evacuation and safety points",
        access: "Viewer",
        guardrail:
          "Suitable for screening and preparedness, not site-specific certification.",
      },
      {
        need: "Property screening",
        sources: [
          {
            label: "SII Cartografía Digital",
            url: "https://www.sii.cl/servicios_online/3238-.html",
          },
        ],
        usefulData:
          "Property location, role, use, assessed values and area",
        access: "Public viewer",
        guardrail:
          "Ownership and displayed boundaries are referential only.",
      },
    ],
  },
];

const europeEmeaCatalog: DataCatalogGeography[] = [
  {
    id: "pan-european",
    name: "Pan-European foundation",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Comparable regional statistics",
        sources: [
          {
            label: "Eurostat Statistics APIs",
            url: "https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/",
          },
        ],
        usefulData:
          "Population, labor, GDP, business demography, transport and environment, often at NUTS level",
        access: "Public REST, SDMX and bulk",
        guardrail:
          "Cadence and revisions are dataset-specific. Preserve dataset code and dimensions.",
      },
      {
        need: "Boundaries and population grids",
        sources: [
          {
            label: "Eurostat GISCO",
            url: "https://ec.europa.eu/eurostat/web/gisco/geodata",
          },
        ],
        usefulData:
          "NUTS, LAU, communes, postal areas, cities and functional urban areas, census and population grids",
        access:
          "SHP, GeoJSON, TopoJSON, PBF, SVG and services",
        guardrail:
          "Some administrative products restrict commercial use. Verify each layer.",
      },
      {
        need: "National authoritative discovery",
        sources: [
          {
            label: "INSPIRE Geoportal",
            url: "https://inspire-geoportal.ec.europa.eu/srv/eng/catalog.search",
          },
        ],
        usefulData:
          "Cadastral, address, transport, land-use, environmental and hazard metadata and services",
        access: "WMS, WFS, ATOM and provider links",
        guardrail:
          "Discovery does not imply a uniform licence or current data.",
      },
      {
        need: "Earth observation",
        sources: [
          {
            label: "Copernicus Data Space",
            url: "https://documentation.dataspace.copernicus.eu/",
          },
        ],
        usefulData:
          "Sentinel imagery, Copernicus Land, DEM and environmental products",
        access:
          "OData, STAC, S3, openEO and processing APIs; free account commonly required",
        guardrail:
          "Quotas, licences and cadence are product-specific.",
      },
      {
        need: "Land cover and environment",
        sources: [
          {
            label: "EEA Datahub",
            url: "https://www.eea.europa.eu/en/datahub",
          },
        ],
        usefulData:
          "CORINE, Natura 2000, air and water data, and environmental indicators",
        access: "Downloads and services; some authenticated",
        guardrail:
          "Check the dataset licence. CORINE and CLCplus differ in resolution and cadence.",
      },
      {
        need: "Harmonized settlement",
        sources: [
          {
            label: "JRC GHSL",
            url: "https://joint-research-centre.ec.europa.eu/scientific-tools-and-databases/global-human-settlement-layer-tools_en",
          },
        ],
        usefulData:
          "Built-up area, population and urbanization grids",
        access: "Open bulk packages",
        guardrail:
          "Modeled and harmonized. Not local official counts.",
      },
      {
        need: "Cross-country facilities",
        sources: [
          {
            label: "GISCO basic services",
            url: "https://ec.europa.eu/eurostat/web/gisco/geodata/basic-services",
          },
        ],
        usefulData:
          "Healthcare and education POIs from official registers",
        access: "Downloads and services",
        guardrail:
          "Eurostat warns of heterogeneous completeness.",
      },
    ],
  },
  {
    id: "germany",
    name: "Germany",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Statistics and Census 2022",
        sources: [
          {
            label: "Destatis GENESIS",
            url: "https://www-genesis.destatis.de/genesis/online",
          },
        ],
        usefulData:
          "Official tables and census grids at 10 km, 1 km and 100 m where released",
        access: "API with free account and token",
        guardrail:
          "Use the correct table vintage, grid or statistical geography, and disclosure rules.",
      },
      {
        need: "Boundaries and federal reference data",
        sources: [
          {
            label: "BKG Geodata Centre",
            url: "https://gdz.bkg.bund.de/index.php/default/open-data.html",
          },
        ],
        usefulData:
          "VG250 boundaries from nation to municipality, POIs and other federal layers",
        access: "Bulk, WMS and WFS",
        guardrail:
          "Many products use Data Licence Germany Attribution 2.0. Verify the product.",
      },
      {
        need: "Cross-government catalog",
        sources: [
          {
            label: "GovData",
            url: "https://www.govdata.de/",
          },
        ],
        usefulData: "Federal, state and local government resources",
        access: "CKAN discovery",
        guardrail: "The publisher owns the terms and cadence.",
      },
      {
        need: "Air quality",
        sources: [
          {
            label: "UBA Air Data",
            url: "https://luftdaten.umweltbundesamt.de/en",
          },
        ],
        usefulData:
          "Measurements from more than 400 stations, from hourly to annual",
        access: "REST and downloads",
        guardrail:
          "Current measurements are preliminary until quality controlled.",
      },
    ],
  },
  {
    id: "france",
    name: "France",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Statistics, local data and establishments",
        sources: [
          {
            label: "INSEE APIs",
            url: "https://www.insee.fr/fr/information/8184146",
          },
        ],
        usefulData:
          "BDM and SDMX statistics, local data, and Sirene establishment files and API",
        access: "APIs and file downloads",
        guardrail:
          "Sirene personal-data and redistribution rules still apply.",
      },
      {
        need: "Small-area census",
        sources: [
          {
            label: "INSEE IRIS",
            url: "https://www.insee.fr/fr/statistiques/8647014",
          },
        ],
        usefulData:
          "IRIS statistical areas, typically around 2,000 residents",
        access: "CSV and XLSX",
        guardrail:
          "Check rolling-census releases and geography vintages.",
      },
      {
        need: "National reference mapping",
        sources: [
          {
            label: "IGN Géoplateforme",
            url: "https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/telechargement/",
          },
        ],
        usefulData: "ADMIN EXPRESS, BD TOPO and other products",
        access: "Download, WMS, WFS and WMTS",
        guardrail:
          "Open products generally use Licence Ouverte 2.0. Verify the product.",
      },
      {
        need: "Addresses",
        sources: [
          {
            label: "Base Adresse Nationale",
            url: "https://adresse.data.gouv.fr/decouvrir-la-BAN",
          },
        ],
        usefulData: "Daily official address files, feeds and APIs",
        access: "Bulk files, feeds and APIs",
        guardrail:
          "Address quality varies with local contribution.",
      },
      {
        need: "Hazards",
        sources: [
          {
            label: "Géorisques API",
            url: "https://www.georisques.gouv.fr/doc-api?urls.primaryName=Api+de+G%C3%A9orisques+V2",
          },
        ],
        usefulData:
          "Flood, industrial, polluted-site, seismic and prevention-plan data",
        access: "APIs",
        guardrail:
          "Respect endpoint rate limits and regulatory status.",
      },
      {
        need: "Mobility",
        sources: [
          {
            label: "transport.data.gouv.fr",
            url: "https://transport.data.gouv.fr/",
          },
        ],
        usefulData:
          "GTFS, NeTEx, SIRI, roads, cycling, parking and charging",
        access: "Files and data services",
        guardrail: "Operator licence and refresh vary.",
      },
    ],
  },
  {
    id: "italy",
    name: "Italy",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Census and boundaries",
        sources: [
          {
            label: "ISTAT territorial data",
            url: "https://www.istat.it/statistiche-per-temi/focus/informazioni-territoriali-e-cartografiche/",
          },
        ],
        usefulData:
          "Census sections, localities and administrative boundaries",
        access: "SHP and KMZ",
        guardrail: "Use the matching statistical vintage.",
      },
      {
        need: "Official statistics",
        sources: [
          {
            label: "ISTAT SDMX",
            url: "https://www.istat.it/en/classifications-and-tools/sdmx-web-services/",
          },
        ],
        usefulData: "Official statistical tables and dimensions",
        access: "Public REST or SOAP SDMX with documented rate limits",
        guardrail: "Retain code, unit and release metadata.",
      },
      {
        need: "National geodata discovery",
        sources: [
          {
            label: "RNDT Geoportal",
            url: "https://geodati.gov.it/geoportale/",
          },
        ],
        usefulData: "National geospatial metadata and source resources",
        access: "REST, CSW, source WMS, WFS and downloads",
        guardrail:
          "The source agency is responsible for accuracy and currency.",
      },
      {
        need: "Flood and landslide",
        sources: [
          {
            label: "ISPRA IdroGEO",
            url: "https://beta.idrogeo.isprambiente.it/app/page/open-data",
          },
        ],
        usefulData: "Hazard and risk indicators",
        access: "GDB, SHP, CSV, JSON and WMS",
        guardrail:
          "Releases use different CC BY or CC BY-SA terms.",
      },
    ],
  },
  {
    id: "spain",
    name: "Spain",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Statistics and census geography",
        sources: [
          {
            label: "INE Open Data",
            url: "https://www.ine.es/datosabiertos/",
          },
        ],
        usefulData:
          "Official statistics plus annual district and census-section geography",
        access: "APIs, OGC services and SHP",
        guardrail: "Statistical sections are not legal parcels.",
      },
      {
        need: "Imagery, elevation and topography",
        sources: [
          {
            label: "CNIG Download Centre",
            url: "https://centrodedescargas.cnig.es/",
          },
        ],
        usefulData: "PNOA, LiDAR, DEM, topography and SIOSE",
        access: "Bulk and services",
        guardrail:
          "Open resources generally use CC BY 4.0. Attribute them.",
      },
      {
        need: "Parcels, addresses and buildings",
        sources: [
          {
            label: "Spanish Cadastre INSPIRE",
            url: "https://www.catastro.hacienda.gob.es/webinspire/index_eng.html",
          },
        ],
        usefulData: "Parcel, address and building layers",
        access: "WMS, WFS and municipality ATOM downloads",
        guardrail:
          "Excludes Basque Country and Navarre. Avoid tiled WMS mass download.",
      },
      {
        need: "Flood risk",
        sources: [
          {
            label: "SNCZI",
            url: "https://www.miteco.gob.es/ca/agua/temas/gestion-de-los-riesgos-de-inundacion/snczi.html",
          },
        ],
        usefulData: "Flood-risk layers by basin",
        access: "Viewer, WMS and public-domain downloads",
        guardrail: "Currency varies by basin and layer.",
      },
      {
        need: "Weather",
        sources: [
          {
            label: "AEMET OpenData",
            url: "https://opendata.aemet.es/centrodedescargas/info",
          },
        ],
        usefulData: "Forecasts, observations and climate",
        access: "REST; free key",
        guardrail: "Cadence and terms are endpoint-specific.",
      },
    ],
  },
  {
    id: "netherlands",
    name: "Netherlands",
    region: "Europe and EMEA",
    entries: [
      {
        need: "National geospatial layers",
        sources: [
          {
            label: "PDOK API directory",
            url: "https://api.pdok.nl/",
          },
        ],
        usefulData:
          "BAG, BGT, BRT, administrative boundaries, roads and agriculture",
        access: "OGC, WMS, WFS, ATOM and tiles",
        guardrail: "Verify dataset version and terms.",
      },
      {
        need: "Addresses and buildings",
        sources: [
          {
            label: "BAG OGC API v2",
            url: "https://api.pdok.nl/kadaster/bag/ogc/v2?f=html&lang=nl",
          },
        ],
        usefulData:
          "Daily authoritative address and building records",
        access: "Anonymous API",
        guardrail:
          "Public Domain Mark 1.0. Retain status attributes.",
      },
      {
        need: "National and neighborhood statistics",
        sources: [
          {
            label: "CBS StatLine Open Data",
            url: "https://www.cbs.nl/en-gb/onze-diensten/open-data/statline-as-open-data",
          },
        ],
        usefulData: "National and neighborhood statistical tables",
        access: "OData, feeds and bulk; no key",
        guardrail:
          "Standard API cell limit. Table cadence varies.",
      },
    ],
  },
  {
    id: "belgium",
    name: "Belgium",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Population, Census 2021 and grids",
        sources: [
          {
            label: "Statbel Open Data",
            url: "https://statbel.fgov.be/en/open-data",
          },
        ],
        usefulData:
          "Statistical sectors and population grids from 125 m to 1 km",
        access: "CSV, XLSX and geodata",
        guardrail:
          "Commercial reuse requires source and latest-update attribution.",
      },
      {
        need: "Addresses and federal geodata",
        sources: [
          {
            label: "Geo.be",
            url: "https://www.geo.be/home?l=en",
          },
        ],
        usefulData:
          "Federal geodata catalog and BeStAddress",
        access: "GPKG, CSV and WMS",
        guardrail:
          "Regional components use different licences.",
      },
      {
        need: "Entities and establishments",
        sources: [
          {
            label: "CBE Open Data",
            url: "https://economie.fgov.be/en/themes/enterprises/crossroads-bank-enterprises/services-everyone/public-data-available-reuse/cbe-open-data",
          },
        ],
        usefulData:
          "Monthly full and delta records for entities and establishments",
        access: "CSV; free registration",
        guardrail:
          "Personal data cannot support direct marketing.",
      },
      {
        need: "Regional detail",
        sources: [
          {
            label: "Flanders Geopunt",
            url: "https://www.geopunt.be/",
          },
          {
            label: "Wallonia Geoportal",
            url: "https://geoportail.wallonie.be/",
          },
          {
            label: "Brussels BruGIS",
            url: "https://gis.urban.brussels/geoserver/web/",
          },
        ],
        usefulData:
          "Buildings, addresses, planning and other regional layers",
        access: "Regional portals, files and services",
        guardrail: "Licence differs by layer and region.",
      },
    ],
  },
  {
    id: "austria",
    name: "Austria",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Official statistics",
        sources: [
          {
            label: "STATcube",
            url: "https://www.statistik.at/en/databases/statcube-statistical-database/free-access",
          },
        ],
        usefulData: "Official statistical tables",
        access:
          "Guest or registered retrieval; paid subscription and key for API access",
        guardrail:
          "Free retrieval limits apply. The API is commercial.",
      },
      {
        need: "National catalog",
        sources: [
          {
            label: "data.gv.at",
            url: "https://www.data.gv.at/",
          },
        ],
        usefulData:
          "Government catalog and publisher resources",
        access: "Anonymous catalog API",
        guardrail:
          "Resource licence and cadence are publisher-specific.",
      },
      {
        need: "Weather, climate and earthquakes",
        sources: [
          {
            label: "GeoSphere Austria Data Hub",
            url: "https://data.hub.geosphere.at/en/dataset/",
          },
        ],
        usefulData: "Observations, warnings and grids",
        access: "Public HTTP and APIs",
        guardrail: "Dataset-specific licence and cadence.",
      },
      {
        need: "Multimodal transport",
        sources: [
          {
            label: "GIP",
            url: "https://www.gip.gv.at/en/",
          },
        ],
        usefulData:
          "Nationwide roads, transit, cycling and walking graph",
        access: "Periodic open downloads",
        guardrail: "Record the release date.",
      },
      {
        need: "Addresses",
        sources: [
          {
            label: "BEV Address Register",
            url: "https://www.bev.gv.at/Services/Produkte/Adressregister/Oesterreichisches-Adressregister.html",
          },
        ],
        usefulData: "Authoritative geocoded addresses",
        access: "Register products and services",
        guardrail:
          "Enhanced or current services can be chargeable.",
      },
    ],
  },
  {
    id: "ireland",
    name: "Ireland",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Statistics and Census 2022",
        sources: [
          {
            label: "CSO PxStat",
            url: "https://www.cso.ie/en/databases/userguides/pxstatuserguide/",
          },
        ],
        usefulData:
          "Official tables and Small Area census data",
        access: "API, JSON-stat, PX, XLSX and CSV",
        guardrail: "Preserve table and geography vintage.",
      },
      {
        need: "Boundaries and thematic layers",
        sources: [
          {
            label: "Tailte Éireann GeoHive",
            url: "https://tailte.ie/services/geohive/",
          },
        ],
        usefulData:
          "Current and historical boundaries and thematic layers",
        access: "Map services and downloads",
        guardrail:
          "Do not assume all Tailte mapping is open.",
      },
      {
        need: "Cross-government catalog",
        sources: [
          {
            label: "data.gov.ie API",
            url: "https://data.gov.ie/pages/developers",
          },
        ],
        usefulData: "Government publisher resources",
        access: "Anonymous CKAN reads",
        guardrail: "The publisher owns the resource terms.",
      },
      {
        need: "Environment",
        sources: [
          {
            label: "EPA Geoportal",
            url: "https://gis.epa.ie/",
          },
        ],
        usefulData:
          "Water, air, soils, land cover and facilities",
        access: "WMS, WFS and downloads",
        guardrail:
          "Third-party Tailte or Ordnance data may need a separate licence.",
      },
    ],
  },
  {
    id: "portugal",
    name: "Portugal",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Census 2021",
        sources: [
          {
            label: "INE geographic downloads",
            url: "https://mapas.ine.pt/download/index2021LugaresFregs.phtml",
          },
        ],
        usefulData:
          "BGRI sections, subsections and places, 1 km grid and synthesis tables",
        access: "Bulk geographic and tabular downloads",
        guardrail: "Match geography and table.",
      },
      {
        need: "Official boundaries",
        sources: [
          {
            label: "DGT CAOP",
            url: "https://www.dgterritorio.gov.pt/atividades/cartografia/cartografia-tematica/caop?language=pt",
          },
        ],
        usefulData:
          "Annual parish, municipality, district and island boundaries",
        access: "GPKG and services",
        guardrail: "Record the CAOP edition.",
      },
      {
        need: "Planning, cadastral and land cover",
        sources: [
          {
            label: "DGT OGC API",
            url: "https://ogcapi.dgterritorio.gov.pt/",
          },
          {
            label: "SNIG",
            url: "https://snig.dgterritorio.gov.pt/rndg/srv/search",
          },
        ],
        usefulData:
          "Planning, cadastral and land-cover resource discovery",
        access: "OGC services and downloads",
        guardrail: "Rights are dataset-specific.",
      },
      {
        need: "Weather and seismic",
        sources: [
          {
            label: "IPMA API",
            url: "https://api.ipma.pt/",
          },
        ],
        usefulData: "Weather and seismic observations and forecasts",
        access: "Public JSON and CSV endpoints",
        guardrail: "Capture endpoint cadence and terms.",
      },
    ],
  },
  {
    id: "finland",
    name: "Finland",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Postal and regional statistics",
        sources: [
          {
            label: "Statistics Finland Paavo",
            url: "https://stat.fi/en/services/statistical-data-services/statistical-databases/paavo",
          },
        ],
        usefulData:
          "Population, income, housing, workplaces and education by postal area",
        access: "PxWeb API",
        guardrail: "Updated annually in January.",
      },
      {
        need: "Topography, roads, addresses and elevation",
        sources: [
          {
            label: "National Land Survey Topographic Database",
            url: "https://www.maanmittauslaitos.fi/en/maps-and-spatial-data/datasets-and-interfaces/product-descriptions/topographic-database",
          },
        ],
        usefulData:
          "Topographic features, roads, addresses and elevation",
        access: "SHP, GML, GPKG and OGC API; free key for features",
        guardrail:
          "CC BY 4.0. Feature cadences differ.",
      },
    ],
  },
  {
    id: "greece",
    name: "Greece",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Census cartography",
        sources: [
          {
            label: "ELSTAT digital cartography",
            url: "https://lms.statistics.gr/el/web/guest/digital-cartographical-data",
          },
        ],
        usefulData:
          "Census 2021 blocks, sectors, streets, POIs and settlement or community boundaries",
        access: "Digital cartographic downloads",
        guardrail: "Statistical boundaries are not legal evidence.",
      },
      {
        need: "Detailed statistical products",
        sources: [
          {
            label: "ELSTAT data provision",
            url: "https://www.statistics.gr/en/provision-of-statistical-data",
          },
        ],
        usefulData: "Detailed official statistical products",
        access:
          "Public downloads plus request or order for some detail",
        guardrail: "Confirm rights and lead time.",
      },
      {
        need: "Cadastre and INSPIRE services",
        sources: [
          {
            label: "Hellenic Cadastre",
            url: "https://www.ktimatologio.gr/",
          },
        ],
        usefulData: "Cadastre and INSPIRE resource discovery",
        access: "Geoportal, WMS and WFS",
        guardrail:
          "Availability and reuse terms are not uniform.",
      },
    ],
  },
  {
    id: "united-arab-emirates",
    name: "United Arab Emirates",
    region: "Europe and EMEA",
    entries: [
      {
        need: "National statistics and open data",
        sources: [
          {
            label: "UAE Open Data Portal",
            url: "https://bayanat.ae/en-ae",
          },
          {
            label: "UAE.Stat",
            url: "https://uaestat.fcsc.gov.ae/en",
          },
        ],
        usefulData:
          "Population, labor, economy, transport and environment, usually at national or emirate level",
        access:
          "Downloads and developer routes; resource-specific",
        guardrail:
          "Record resource licence, geography and refresh separately.",
      },
      {
        need: "National geospatial authority",
        sources: [
          {
            label: "Federal Geographic Information Center",
            url: "https://www.fgic.gov.ae/",
          },
        ],
        usefulData:
          "Standards, fundamental information and official maps",
        access:
          "Discovery and request authority; public bulk or API rights are not uniform",
        guardrail: "Do not assume open redistribution.",
      },
      {
        need: "Dubai government data",
        sources: [
          {
            label: "Dubai Pulse",
            url: "https://www.dubaipulse.gov.ae/",
          },
        ],
        usefulData:
          "Demographics, buildings, business, land and property, transport and environment",
        access:
          "Some open files; APIs often require a key, secret, OAuth or permissions",
        guardrail:
          "Licence can be unspecified. Confirm before client use.",
      },
      {
        need: "Abu Dhabi government data",
        sources: [
          {
            label: "Abu Dhabi Open Data",
            url: "https://data.abudhabi/opendata/",
          },
        ],
        usefulData:
          "Demographic, economic, environmental, transport and geospatial datasets",
        access: "Resource-specific download or API",
        guardrail: "Access, refresh and terms vary.",
      },
    ],
  },
  {
    id: "saudi-arabia",
    name: "Saudi Arabia",
    region: "Europe and EMEA",
    entries: [
      {
        need: "Census and official statistics",
        sources: [
          {
            label: "GASTAT Data Portal",
            url: "https://dp.stats.gov.sa/",
          },
          {
            label: "GASTAT Open Data",
            url: "https://dp.stats.gov.sa/opendata",
          },
        ],
        usefulData:
          "Population, housing, business, economy, transport and environment",
        access:
          "CSV, Excel, batch and APIs; login or application varies",
        guardrail:
          "Capture endpoint-specific cadence and access.",
      },
      {
        need: "Cross-government data",
        sources: [
          {
            label: "National Open Data Portal",
            url: "https://open.data.gov.sa/en/home",
          },
        ],
        usefulData:
          "Machine-readable resources from government publishers",
        access: "API and file resources",
        guardrail:
          "Publisher, licence and refresh are resource-specific.",
      },
      {
        need: "Fundamental geospatial layers",
        sources: [
          {
            label: "GEOSA National Geospatial Platform",
            url: "https://geosa.gov.sa/en/Pages/nationalgeospatialplatform.aspx",
          },
          {
            label: "GEOSA Geoportal",
            url: "https://geoportal.geosa.gov.sa/geoportal/",
          },
        ],
        usefulData:
          "Geographic names, geodesy, fundamental layers and hundreds of services",
        access:
          "Open layers plus request-controlled and rights-controlled layers",
        guardrail:
          "Only explicitly open layers may be treated as unrestricted.",
      },
    ],
  },
];

const asiaGlobalCatalog: DataCatalogGeography[] = [
  {
    id: "japan",
    name: "Japan",
    region: "Asia and global",
    note:
      "Resolve prefectural or municipal data separately for address and parcel work. Statistical areas and meshes do not establish parcel ownership or title.",
    entries: [
      {
        need: "National base map, elevation and control",
        sources: [
          {
            label: "GSI Fundamental Geospatial Data",
            url: "https://www.gsi.go.jp/kiban/",
          },
          {
            label: "GSI tile list",
            url: "https://maps.gsi.go.jp/development/ichiran.html",
          },
        ],
        usefulData:
          "Administrative boundaries, roads, buildings, coastlines, control points, elevation and national map tiles",
        access:
          "Bulk download commonly requires free registration; public tiles do not require a key",
        guardrail:
          "Apply GSI terms and attribution. Some Survey Act procedures can apply to replication or publication.",
      },
      {
        need: "Land, infrastructure and planning",
        sources: [
          {
            label: "MLIT National Land Numerical Information",
            url: "https://nlftp.mlit.go.jp/",
          },
        ],
        usefulData:
          "Administrative areas, land-use meshes, rail and road networks, facilities, protected or regulated areas, land prices and hazard layers",
        access: "Direct bulk download; no account normally",
        guardrail:
          "Licence is identified by layer. Older resources can have non-commercial or additional restrictions.",
      },
      {
        need: "Census, business and official statistics",
        sources: [
          {
            label: "e-Stat GIS",
            url: "https://www.e-stat.go.jp/gis",
          },
          {
            label: "e-Stat API",
            url: "https://www.e-stat.go.jp/api/en",
          },
        ],
        usefulData:
          "Population Census, Economic Census and other statistics by municipality, small area and statistical mesh where published",
        access:
          "GIS bulk files; API registration and application ID",
        guardrail:
          "Statistical areas are not legal boundaries. Preserve table, survey, year, unit and disclosure treatment.",
      },
      {
        need: "Three-dimensional cities",
        sources: [
          {
            label: "Project PLATEAU",
            url: "https://docs.plateauview.mlit.go.jp/intro/",
          },
        ],
        usefulData:
          "CityGML-based buildings, terrain, transport and urban objects for participating cities",
        access:
          "Bulk packages and documented services; no key shown for standard downloads",
        guardrail:
          "Coverage, level of detail and licence differ by city and product. Delivery services are not guaranteed production infrastructure.",
      },
    ],
  },
  {
    id: "south-korea",
    name: "South Korea",
    region: "Asia and global",
    entries: [
      {
        need: "National topographic reference",
        sources: [
          {
            label: "NGII National Land Information Platform",
            url: "https://map.ngii.go.kr/",
          },
        ],
        usefulData:
          "Topographic maps, aerial imagery, elevation, control information and precision road data",
        access:
          "Portal download; registration, approval or a key can apply by product",
        guardrail:
          "Confirm dataset-specific rights and production use. Map products have different update cycles.",
      },
      {
        need: "Basemaps, addresses and national spatial APIs",
        sources: [
          {
            label: "VWorld",
            url: "https://www.vworld.kr/",
          },
        ],
        usefulData:
          "Basemaps, geocoding, cadastral display, land use and a broad catalog of national spatial layers",
        access: "Membership and authentication key for APIs",
        guardrail:
          "Rights differ by underlying layer. Real-time API delivery does not prove the source data are current.",
      },
      {
        need: "Population, households, housing and business",
        sources: [
          {
            label: "Statistics Geographic Information Service Open API",
            url: "https://sgis.kostat.go.kr/developer/html/openApi/api/intro.html",
          },
        ],
        usefulData:
          "Official statistics and boundaries from province or city through eup, myeon, dong and supported census output areas",
        access:
          "Sign-up and test key, then production approval; documented daily quota",
        guardrail:
          "Suppression, privacy and output-area rules apply. Retain statistical year and geography code.",
      },
      {
        need: "Cross-government open data",
        sources: [
          {
            label: "Public Data Portal",
            url: "https://www.data.go.kr/en/index.do",
          },
        ],
        usefulData:
          "Government facilities, transport, environment, safety, health and administrative APIs and files",
        access:
          "Account, service application and key are common but vary by dataset",
        guardrail:
          "Korean Open Government Licence type and redistribution conditions are dataset-specific.",
      },
      {
        need: "Environmental spatial services",
        sources: [
          {
            label: "Environmental Spatial Information Open API",
            url: "https://www.data.go.kr/en/data/3045398/openapi.do",
          },
        ],
        usefulData:
          "Land-cover and ecological map services, including WMS resources",
        access: "Portal application and screening",
        guardrail:
          "Use for environmental screening unless the source product supports regulatory or site-specific conclusions.",
      },
    ],
  },
  {
    id: "global",
    name: "Global fallback sources",
    region: "Asia and global",
    note:
      "Use global sources for comparable cross-country screening or where official national layers are unavailable. Replace them with national official data for final local analysis where feasible.",
    entries: [
      {
        need: "Roads, places and community map features",
        sources: [
          {
            label: "OpenStreetMap",
            url: "https://www.openstreetmap.org/copyright",
          },
          {
            label: "OpenStreetMap Planet files",
            url: "https://planet.openstreetmap.org/",
          },
        ],
        usefulData:
          "Roads, paths, buildings, amenities, land use and addresses with uneven global completeness",
        access:
          "Planet and regional extracts under ODbL; public map tiles have a separate usage policy",
        guardrail:
          "Attribute OpenStreetMap and its contributors. Share-alike can apply to derived databases. Public tiles are not a bulk, offline or SLA-backed service.",
      },
      {
        need: "Country and administrative screening boundaries",
        sources: [
          {
            label: "World Bank Official Boundaries",
            url: "https://datacatalog.worldbank.org/search/dataset/0038272/world-bank-official-boundaries",
          },
        ],
        usefulData:
          "World Bank country and administrative presentation boundaries",
        access: "Bulk download under CC BY 4.0",
        guardrail:
          "Disclose boundary status and do not imply a position on disputed areas.",
      },
      {
        need: "Harmonized subnational indicators",
        sources: [
          {
            label: "World Bank Space2Stats",
            url: "https://datacatalog.worldbank.org/search/dataset/0066820/space2stats-database",
          },
        ],
        usefulData:
          "Harmonized geospatial and socioeconomic indicators at supported administrative levels",
        access: "Bulk resources under CC BY 4.0",
        guardrail:
          "Coverage, input vintage and modeled variables differ by country.",
      },
      {
        need: "Population, built-up area and urbanization",
        sources: [
          {
            label: "JRC Global Human Settlement Layer",
            url: "https://human-settlement.emergency.copernicus.eu/datasets.php",
          },
        ],
        usefulData:
          "Global built-up, population and settlement grids, and urban classifications",
        access: "Bulk download under CC BY 4.0",
        guardrail:
          "Harmonized and partly modeled. Do not present as local official headcounts or parcel-level evidence.",
      },
      {
        need: "Sentinel earth observation",
        sources: [
          {
            label: "Copernicus Data Space Ecosystem",
            url: "https://documentation.dataspace.copernicus.eu/",
          },
        ],
        usefulData:
          "Sentinel imagery and derived land, atmosphere, marine and emergency products",
        access:
          "Account or OAuth for many APIs; documented quotas; open use subject to product notices",
        guardrail:
          "Cloud, revisit, preprocessing and product-specific rights affect suitability.",
      },
      {
        need: "Multi-mission earth and climate data",
        sources: [
          {
            label: "NASA Earthdata",
            url: "https://www.earthdata.nasa.gov/",
          },
        ],
        usefulData:
          "Land, atmosphere, water, hazards and climate observations or models",
        access:
          "Earthdata Login is required for many downloads; terms are marked by collection",
        guardrail:
          "NASA-produced data are generally openly reusable, but hosted non-NASA collections can use different terms. Modeled products are not ground observations.",
      },
      {
        need: "Long-run land imagery",
        sources: [
          {
            label: "USGS Landsat Collection 2",
            url: "https://www.usgs.gov/landsat-missions/landsat-collection-2",
          },
        ],
        usefulData:
          "Analysis-ready multispectral imagery and surface products",
        access:
          "Free bulk and cloud access; some services require EarthExplorer or API authentication; US public-domain data",
        guardrail:
          "Account for cloud, pixel size, revisit and processing level. Imagery interpretation is not a legal land-use finding.",
      },
      {
        need: "Small-scale presentation boundaries and physical features",
        sources: [
          {
            label: "Natural Earth",
            url: "https://www.naturalearthdata.com/",
          },
        ],
        usefulData:
          "Countries, first-order regions, populated places, roads, rivers and physical geography at 1:10m, 1:50m and 1:110m",
        access: "Public-domain bulk vectors and rasters",
        guardrail:
          "Designed for cartographic presentation, not local measurement, geocoding or legal boundaries.",
      },
      {
        need: "Modeled population surfaces",
        sources: [
          {
            label: "WorldPop Data Portal",
            url: "https://hub.worldpop.org/",
          },
        ],
        usefulData:
          "Gridded population estimates and demographic products",
        access:
          "Bulk or API availability and licence are stated per product; many products use CC BY 4.0",
        guardrail:
          "Modeled estimates depend on census and covariates. Validate product year, method and rights before comparison.",
      },
    ],
  },
];

const flattenCatalog = (
  geographies: DataCatalogGeography[],
): CatalogGeography[] =>
  geographies.map(({ entries, ...geography }) => ({
    ...geography,
    sources: entries.flatMap(
      ({ sources, usefulData, need, access, guardrail }) =>
        sources.map(({ label, url }) => ({
          need,
          name: label,
          url,
          coverage: usefulData,
          access,
          guardrail,
        })),
    ),
  }));

export const dataCatalog: CatalogGeography[] = flattenCatalog([
  ...americasCatalog,
  ...europeEmeaCatalog,
  ...asiaGlobalCatalog,
]);
