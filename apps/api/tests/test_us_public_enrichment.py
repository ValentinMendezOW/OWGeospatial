import json
import urllib.parse

import geopandas as gpd
import pytest
from shapely.geometry import Point, box, mapping

from app.enrichment.us_public import (
    BEARegionalProvider,
    CensusACSProvider,
    HUDUSPSCrosswalkProvider,
    OpenRouteServiceProvider,
)


class MockResponse:
    def __init__(self, payload):
        self.payload = payload

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def read(self):
        return json.dumps(self.payload).encode()


def points(**columns):
    return gpd.GeoDataFrame(
        columns,
        geometry=[Point(-118.25, 34.05), Point(-122.42, 37.77)],
        crs=4326,
    )


def test_missing_credentials_report_health_and_fail_soft(monkeypatch, tmp_path):
    for env_name in (
        "OWGEO_CENSUS_API_KEY",
        "OWGEO_BEA_API_KEY",
        "OWGEO_HUD_USPS_TOKEN",
        "OWGEO_ORS_API_KEY",
    ):
        monkeypatch.delenv(env_name, raising=False)

    providers = [
        CensusACSProvider(cache_directory=tmp_path / "census"),
        BEARegionalProvider(cache_directory=tmp_path / "bea"),
        HUDUSPSCrosswalkProvider(cache_directory=tmp_path / "hud"),
        OpenRouteServiceProvider(cache_directory=tmp_path / "ors"),
    ]
    for provider in providers:
        assert provider.health()["status"] == "missing_configuration"
        assert provider.health()["available"] is False

    result = CensusACSProvider(cache_directory=tmp_path).enrich(points())
    assert result["acs_population"].isna().all()
    assert result["census_acs_warning"].notna().all()
    assert "OWGEO_CENSUS_API_KEY" in result.attrs["enrichment_warning"]


def test_provider_contract_and_shared_network_defaults(monkeypatch, tmp_path):
    monkeypatch.setenv("OWGEO_PUBLIC_DATA_CACHE_DIR", str(tmp_path))
    monkeypatch.setenv("OWGEO_EXTERNAL_TIMEOUT_SECONDS", "3.5")
    providers = [
        CensusACSProvider(api_key="test"),
        BEARegionalProvider(api_key="test"),
        HUDUSPSCrosswalkProvider(token="test"),
        OpenRouteServiceProvider(api_key="test"),
    ]

    assert [provider.name for provider in providers] == [
        "census_acs",
        "bea_regional",
        "hud_usps",
        "openrouteservice",
    ]
    assert [provider.category for provider in providers] == [
        "demand",
        "optional",
        "optional",
        "optional",
    ]
    assert all(provider.client.timeout_seconds == 3.5 for provider in providers)
    assert all(
        provider.client.cache_directory == tmp_path / provider.name
        for provider in providers
    )


def test_census_acs_fetches_tracts_enriches_and_caches(tmp_path, monkeypatch):
    calls = []
    tract = {
        "type": "Feature",
        "properties": {
            "STATE": "06",
            "COUNTY": "037",
            "TRACT": "101100",
            "GEOID": "06037101100",
            "NAME": "Census Tract 1011",
        },
        "geometry": mapping(box(-118.4, 33.9, -118.1, 34.2)),
    }
    acs = [
        [
            "NAME",
            "B01003_001E",
            "B19013_001E",
            "B25077_001E",
            "state",
            "county",
            "tract",
        ],
        ["Census Tract 1011", "4200", "82500", "710000", "06", "037", "101100"],
    ]

    def urlopen(request, timeout):
        calls.append((request, timeout))
        if "tiger.test" in request.full_url:
            return MockResponse({"type": "FeatureCollection", "features": [tract]})
        return MockResponse(acs)

    monkeypatch.setattr("urllib.request.urlopen", urlopen)
    provider = CensusACSProvider(
        api_key="census-test-key",
        acs_endpoint="https://census.test/acs",
        tiger_endpoint="https://tiger.test/8/query",
        timeout_seconds=2,
        cache_directory=tmp_path,
    )
    target = gpd.GeoDataFrame(
        {"location_id": ["A"]},
        geometry=[Point(-118.25, 34.05)],
        crs=4326,
    )

    first = provider.enrich(target)
    second = provider.enrich(target)

    assert first["census_tract_geoid"].tolist() == ["06037101100"]
    assert first["acs_population"].tolist() == [4200.0]
    assert first["acs_median_household_income"].tolist() == [82500.0]
    assert second["acs_median_home_value"].tolist() == [710000.0]
    assert first["census_acs_warning"].isna().all()
    assert len(calls) == 2
    assert all(timeout == 2 for _, timeout in calls)
    assert len(list(tmp_path.glob("*.json"))) == 2
    assert "census-test-key" not in "".join(
        path.read_text(encoding="utf-8") for path in tmp_path.glob("*.json")
    )
    assert first.attrs["enrichment_provenance"]["census_acs"]["source"] == (
        "U.S. Census Bureau"
    )


def test_bea_uses_current_cainc1_value_and_redacts_cached_key(
    tmp_path, monkeypatch
):
    calls = []
    key = "bea-test-key"
    payload = {
        "BEAAPI": {
            "Request": {
                "RequestParam": [{"ParameterName": "USERID", "ParameterValue": key}]
            },
            "Results": {
                "Data": [
                    {
                        "GeoFips": "06037",
                        "TimePeriod": "2023",
                        "DataValue": "75,000",
                    },
                    {
                        "GeoFips": "06037",
                        "TimePeriod": "2024",
                        "DataValue": "80,100",
                    },
                    {
                        "GeoFips": "06075",
                        "TimePeriod": "2024",
                        "DataValue": "149,200",
                    },
                ]
            },
        }
    }

    def urlopen(request, timeout):
        calls.append(request)
        query = urllib.parse.parse_qs(urllib.parse.urlparse(request.full_url).query)
        assert query["TableName"] == ["CAINC1"]
        assert query["LineCode"] == ["3"]
        assert query["Year"] == ["LAST5"]
        return MockResponse(payload)

    monkeypatch.setattr("urllib.request.urlopen", urlopen)
    provider = BEARegionalProvider(
        api_key=key,
        endpoint="https://bea.test/api",
        timeout_seconds=2,
        cache_directory=tmp_path,
    )
    target = points(STATE=["CA", "06"], COUNTY=["037", "075"])

    first = provider.enrich(target)
    second = provider.enrich(target)

    assert first["bea_geofips"].tolist() == ["06037", "06075"]
    assert first["bea_per_capita_personal_income"].tolist() == [80100.0, 149200.0]
    assert first["bea_year"].tolist() == ["2024", "2024"]
    assert second["bea_warning"].isna().all()
    assert len(calls) == 1
    cache_text = next(tmp_path.glob("*.json")).read_text(encoding="utf-8")
    assert key not in cache_text
    assert "[redacted]" in cache_text


def test_hud_usps_selects_primary_allocations_and_deduplicates_zips(
    tmp_path, monkeypatch
):
    calls = []
    geoids = {
        1: ("06037101100", "06037101200"),
        2: ("06037", "06059"),
        3: ("31080", "40140"),
    }

    def urlopen(request, timeout):
        query = urllib.parse.parse_qs(urllib.parse.urlparse(request.full_url).query)
        crosswalk_type = int(query["type"][0])
        calls.append((crosswalk_type, dict(request.header_items())))
        lower, higher = geoids[crosswalk_type]
        return MockResponse(
            {
                "data": [
                    {
                        "year": "2025",
                        "quarter": "Q4",
                        "results": [
                            {"geoid": lower, "res_ratio": 0.2},
                            {"geoid": higher, "res_ratio": 0.8},
                        ],
                    }
                ]
            }
        )

    monkeypatch.setattr("urllib.request.urlopen", urlopen)
    provider = HUDUSPSCrosswalkProvider(
        token="hud-test-token",
        endpoint="https://hud.test/usps",
        cache_directory=tmp_path,
    )
    target = points(postal_code=["90210", "90210-1234"])

    result = provider.enrich(target)
    cached = provider.enrich(target)

    assert result["hud_primary_tract"].tolist() == ["06037101200"] * 2
    assert result["hud_primary_county"].tolist() == ["06059"] * 2
    assert result["hud_primary_cbsa"].tolist() == ["40140"] * 2
    assert result["hud_primary_tract_ratio"].tolist() == [0.8, 0.8]
    assert cached["hud_usps_warning"].isna().all()
    assert len(calls) == 3
    assert all(
        headers.get("Authorization") == "Bearer hud-test-token"
        for _, headers in calls
    )
    assert "not endorsed" in result.attrs["enrichment_disclaimer"]


def test_openroute_matrix_returns_nearest_drive_metrics_and_caches(
    tmp_path, monkeypatch
):
    calls = []

    def urlopen(request, timeout):
        body = json.loads(request.data)
        calls.append((body, dict(request.header_items()), timeout))
        assert body["sources"] == ["0", "1"]
        assert body["destinations"] == ["2", "3"]
        return MockResponse(
            {
                "durations": [[600, 120], [180, 400]],
                "distances": [[9000, 1500], [2000, 5000]],
            }
        )

    monkeypatch.setattr("urllib.request.urlopen", urlopen)
    provider = OpenRouteServiceProvider(
        api_key="ors-test-key",
        endpoint="https://ors.test/v2/matrix/driving-car",
        timeout_seconds=2,
        cache_directory=tmp_path,
    )
    target = points(location_id=["A", "B"])
    references = gpd.GeoDataFrame(
        {"site_id": ["R1", "R2"]},
        geometry=[Point(-118.2, 34.0), Point(-122.4, 37.8)],
        crs=4326,
    )

    first = provider.enrich(
        target, reference_points=references, reference_id_field="site_id"
    )
    second = provider.enrich(
        target, reference_points=references, reference_id_field="site_id"
    )

    assert first["ors_nearest_drive_minutes"].tolist() == pytest.approx([2, 3])
    assert first["ors_nearest_drive_km"].tolist() == pytest.approx([1.5, 2])
    assert first["ors_nearest_reference_id"].tolist() == ["R2", "R1"]
    assert second["ors_warning"].isna().all()
    assert len(calls) == 1
    assert calls[0][1]["Authorization"] == "ors-test-key"
    assert calls[0][2] == 2


def test_upstream_errors_never_expose_credentials(tmp_path, monkeypatch):
    secret = "never-show-this-token"

    def urlopen(request, timeout):
        raise RuntimeError(f"upstream echoed {secret}")

    monkeypatch.setattr("urllib.request.urlopen", urlopen)
    result = HUDUSPSCrosswalkProvider(
        token=secret,
        endpoint="https://hud.test/usps",
        cache_directory=tmp_path,
    ).enrich(
        gpd.GeoDataFrame(
            {"postal_code": ["90210"]},
            geometry=[Point(-118.25, 34.05)],
            crs=4326,
        )
    )

    combined = json.dumps(result.attrs) + " ".join(
        result["hud_usps_warning"].dropna().astype(str)
    )
    assert secret not in combined
    assert result["hud_usps_warning"].tolist() == [
        "HUD-USPS crosswalk enrichment was unavailable."
    ]
