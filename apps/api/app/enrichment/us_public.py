"""Credentialed United States public-data enrichment providers.

The providers in this module deliberately fail soft: network and upstream-data
errors become warning fields while the original rows and geometry are retained.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

import geopandas as gpd
import pandas as pd

from .base import EnrichmentProvider


_USER_AGENT = "GeoSpatial-Capabilities/1.0"


class _PublicServiceError(RuntimeError):
    """A deliberately sanitized upstream-service error."""


class _CachedJSONClient:
    def __init__(
        self,
        cache_directory: str | Path,
        cache_ttl_seconds: int,
        timeout_seconds: float,
    ):
        self.cache_directory = Path(cache_directory)
        self.cache_ttl_seconds = max(0, int(cache_ttl_seconds))
        self.timeout_seconds = max(0.1, float(timeout_seconds))

    def get(
        self,
        endpoint: str,
        params: dict[str, Any],
        *,
        cache_material: Any,
        headers: dict[str, str] | None = None,
        secrets: tuple[str, ...] = (),
    ) -> Any:
        query = urllib.parse.urlencode(params)
        request = urllib.request.Request(
            f"{endpoint}?{query}",
            headers={"User-Agent": _USER_AGENT, **(headers or {})},
        )
        return self._request(request, cache_material, secrets)

    def post(
        self,
        endpoint: str,
        body: dict[str, Any],
        *,
        cache_material: Any,
        headers: dict[str, str] | None = None,
        secrets: tuple[str, ...] = (),
    ) -> Any:
        request = urllib.request.Request(
            endpoint,
            data=json.dumps(body, separators=(",", ":")).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "User-Agent": _USER_AGENT,
                **(headers or {}),
            },
        )
        return self._request(request, cache_material, secrets)

    def _request(
        self,
        request: urllib.request.Request,
        cache_material: Any,
        secrets: tuple[str, ...],
    ) -> Any:
        key = hashlib.sha256(
            json.dumps(cache_material, sort_keys=True, separators=(",", ":")).encode()
        ).hexdigest()
        path = self.cache_directory / f"{key}.json"
        try:
            if (
                path.exists()
                and time.time() - path.stat().st_mtime <= self.cache_ttl_seconds
            ):
                return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError, json.JSONDecodeError):
            pass

        try:
            with urllib.request.urlopen(
                request, timeout=self.timeout_seconds
            ) as response:
                payload = json.loads(response.read().decode("utf-8"))
        except Exception:
            raise _PublicServiceError("The public data service request failed.") from None

        # BEA echoes UserID in its response metadata. Cache only a redacted copy.
        safe_payload = _redact(payload, secrets)
        try:
            self.cache_directory.mkdir(parents=True, exist_ok=True)
            path.write_text(
                json.dumps(safe_payload, separators=(",", ":")), encoding="utf-8"
            )
        except OSError:
            pass
        return payload


def _redact(payload: Any, secrets: tuple[str, ...]) -> Any:
    text = json.dumps(payload)
    for secret in secrets:
        if secret:
            text = text.replace(secret, "[redacted]")
    return json.loads(text)


def _configured_health(value: str, configuration: str, endpoint: str) -> dict:
    if not value:
        return {
            "available": False,
            "status": "missing_configuration",
            "detail": f"Configure {configuration} to enable this provider.",
        }
    if not endpoint.startswith(("http://", "https://")):
        return {
            "available": False,
            "status": "misconfigured",
            "detail": "The provider endpoint must use http or https.",
        }
    return {
        "available": True,
        "status": "configured",
        "detail": "Availability is verified when a request is made.",
    }


def _value_or_env(value: str | None, env_name: str) -> str:
    return (os.getenv(env_name, "") if value is None else value).strip()


def _timeout(value: float | None) -> float:
    return float(
        os.getenv("OWGEO_EXTERNAL_TIMEOUT_SECONDS", "8")
        if value is None
        else value
    )


def _cache_directory(value: str | Path | None, provider: str) -> Path:
    if value is not None:
        return Path(value)
    root = Path(
        os.getenv("OWGEO_PUBLIC_DATA_CACHE_DIR", "data/cache/public_data")
    )
    return root / provider


def _set_provenance(result: gpd.GeoDataFrame, provider: str, details: dict) -> None:
    current = result.attrs.get("enrichment_provenance", {})
    provenance = dict(current) if isinstance(current, dict) else {}
    provenance[provider] = details
    result.attrs["enrichment_provenance"] = provenance


def _set_warning(result: gpd.GeoDataFrame, warning: str) -> None:
    result.attrs["enrichment_warning"] = warning
    existing = result.attrs.get("enrichment_warnings", [])
    warnings = list(existing) if isinstance(existing, list) else []
    if warning not in warnings:
        warnings.append(warning)
    result.attrs["enrichment_warnings"] = warnings


def _warning_series(result: gpd.GeoDataFrame, warning: str | None = None) -> pd.Series:
    return pd.Series([warning] * len(result), index=result.index, dtype="object")


def _float_series(result: gpd.GeoDataFrame) -> pd.Series:
    return pd.Series([pd.NA] * len(result), index=result.index, dtype="Float64")


def _string_series(result: gpd.GeoDataFrame) -> pd.Series:
    return pd.Series([pd.NA] * len(result), index=result.index, dtype="string")


def _valid_frame(data: gpd.GeoDataFrame) -> bool:
    return isinstance(data, gpd.GeoDataFrame) and data.crs is not None


class CensusACSProvider(EnrichmentProvider):
    """2024 ACS tract estimates joined to TIGERweb tract polygons."""

    name = "census_acs"
    category = "demand"
    description = (
        "2024 ACS 5-year population, household income, and home-value estimates "
        "at Census tract level."
    )
    supported_geography = "United States and Puerto Rico"
    required_configuration = ("Census ACS API key",)
    supported_input_geometry = ("Point", "Polygon", "MultiPolygon")
    available_fields = (
        "census_tract_geoid",
        "acs_population",
        "acs_population_density_km2",
        "acs_median_household_income",
        "acs_median_home_value",
        "acs_poverty_rate_pct",
        "acs_unemployment_rate_pct",
    )
    warning_field = "census_acs_warning"
    _warning = "Census ACS enrichment was unavailable."

    def __init__(
        self,
        *,
        api_key: str | None = None,
        acs_endpoint: str = "https://api.census.gov/data/2024/acs/acs5",
        tiger_endpoint: str = (
            "https://tigerweb.geo.census.gov/arcgis/rest/services/"
            "TIGERweb/tigerWMS_Current/MapServer/8/query"
        ),
        timeout_seconds: float | None = None,
        cache_directory: str | Path | None = None,
        cache_ttl_seconds: int = 7 * 86_400,
    ):
        self.api_key = _value_or_env(api_key, "OWGEO_CENSUS_API_KEY")
        self.acs_endpoint = acs_endpoint
        self.tiger_endpoint = tiger_endpoint
        self.client = _CachedJSONClient(
            _cache_directory(cache_directory, self.name),
            cache_ttl_seconds,
            _timeout(timeout_seconds),
        )

    def health(self) -> dict:
        return _configured_health(
            self.api_key, "the Census ACS API key", self.acs_endpoint
        )

    def tract_layer(
        self,
        data: gpd.GeoDataFrame,
        area: gpd.GeoDataFrame | gpd.GeoSeries | Any | None = None,
    ) -> gpd.GeoDataFrame:
        columns = [
            "GEOID",
            "STATE",
            "COUNTY",
            "TRACT",
            "NAME",
            "census_tract_geoid",
            "acs_population",
            "acs_population_density_km2",
            "acs_median_household_income",
            "acs_median_home_value",
            "acs_poverty_rate_pct",
            "acs_unemployment_rate_pct",
        ]
        empty = gpd.GeoDataFrame(
            {column: pd.Series(dtype="object") for column in columns},
            geometry=gpd.GeoSeries([], crs=4326),
            crs=4326,
        )
        if not self.health()["available"] or not _valid_frame(data) or data.empty:
            empty.attrs["enrichment_warning"] = (
                self.health()["detail"]
                if not self.health()["available"]
                else self._warning
            )
            return empty

        try:
            west, south, east, north = _area_bounds(data, area)
            horizontal_pad = max(0.001, (east - west) * 0.01)
            vertical_pad = max(0.001, (north - south) * 0.01)
            geometry = ",".join(
                f"{value:.7f}"
                for value in (
                    west - horizontal_pad,
                    south - vertical_pad,
                    east + horizontal_pad,
                    north + vertical_pad,
                )
            )
            tiger_params = {
                "where": "1=1",
                "geometry": geometry,
                "geometryType": "esriGeometryEnvelope",
                "inSR": "4326",
                "outSR": "4326",
                "spatialRel": "esriSpatialRelIntersects",
                "outFields": "STATE,COUNTY,TRACT,GEOID,BASENAME,NAME",
                "returnGeometry": "true",
                "f": "geojson",
            }
            tiger = self.client.get(
                self.tiger_endpoint,
                tiger_params,
                cache_material={
                    "provider": self.name,
                    "request": "tiger_layer_8",
                    "params": tiger_params,
                },
            )
            if not isinstance(tiger, dict) or tiger.get("error"):
                raise _PublicServiceError(self._warning)
            tracts = gpd.GeoDataFrame.from_features(
                tiger.get("features", []), crs=4326
            )
            if tracts.empty:
                empty.attrs["enrichment_warning"] = (
                    "No Census tracts intersect the requested area."
                )
                return empty

            for field, width in (("STATE", 2), ("COUNTY", 3), ("TRACT", 6)):
                if field not in tracts:
                    tracts[field] = ""
                tracts[field] = tracts[field].astype(str).str.zfill(width)
            if "GEOID" not in tracts:
                tracts["GEOID"] = (
                    tracts["STATE"] + tracts["COUNTY"] + tracts["TRACT"]
                )
            tracts["GEOID"] = tracts["GEOID"].astype(str).str.zfill(11)

            records: list[dict[str, Any]] = []
            failed_counties = 0
            counties = tracts[["STATE", "COUNTY"]].drop_duplicates()
            for state, county in counties.itertuples(index=False, name=None):
                acs_params = {
                    "get": (
                        "NAME,B01003_001E,B19013_001E,B25077_001E,"
                        "B17001_001E,B17001_002E,B23025_003E,B23025_005E"
                    ),
                    "for": "tract:*",
                    "in": f"state:{state} county:{county}",
                    "key": self.api_key,
                }
                try:
                    payload = self.client.get(
                        self.acs_endpoint,
                        acs_params,
                        cache_material={
                            "provider": self.name,
                            "request": "acs_2024",
                            "state": state,
                            "county": county,
                            "variables": acs_params["get"],
                        },
                        secrets=(self.api_key,),
                    )
                    records.extend(_parse_acs(payload))
                except _PublicServiceError:
                    failed_counties += 1

            estimates = pd.DataFrame(records)
            if estimates.empty:
                for field in self.available_fields[1:]:
                    tracts[field] = pd.NA
            else:
                tracts = tracts.merge(estimates, on="GEOID", how="left")
            tracts["census_tract_geoid"] = tracts["GEOID"]
            area_km2 = tracts.to_crs(6933).geometry.area / 1_000_000
            tracts["acs_population_density_km2"] = pd.to_numeric(
                tracts["acs_population"], errors="coerce"
            ).div(area_km2.where(area_km2 > 0))
            _set_provenance(
                tracts,
                self.name,
                {
                    "dataset": "2024 ACS 5-year detailed tables",
                    "boundary": "TIGERweb current Census Tracts layer 8",
                    "source": "U.S. Census Bureau",
                    "variables": [
                        "B01003_001E population",
                        "B19013_001E median household income",
                        "B25077_001E median home value",
                        "B17001 poverty",
                        "B23025 unemployment",
                    ],
                },
            )
            if failed_counties:
                _set_warning(
                    tracts,
                    "Census ACS estimates were unavailable for one or more counties.",
                )
            return tracts
        except Exception:
            empty.attrs["enrichment_warning"] = self._warning
            return empty

    def enrich(
        self,
        data: gpd.GeoDataFrame,
        *,
        area: gpd.GeoDataFrame | gpd.GeoSeries | Any | None = None,
        **kwargs,
    ) -> gpd.GeoDataFrame:
        result = data.copy()
        for field in self.available_fields:
            result[field] = (
                _string_series(result)
                if field == "census_tract_geoid"
                else _float_series(result)
            )
        result[self.warning_field] = _warning_series(result)
        _set_provenance(
            result,
            self.name,
            {
                "dataset": "2024 ACS 5-year detailed tables",
                "boundary": "TIGERweb current Census Tracts layer 8",
                "source": "U.S. Census Bureau",
                "variables": [
                    "B01003_001E population",
                    "B19013_001E median household income",
                    "B25077_001E median home value",
                    "B17001 poverty",
                    "B23025 unemployment",
                ],
            },
        )

        health = self.health()
        if not health["available"]:
            result[self.warning_field] = _warning_series(result, health["detail"])
            _set_warning(result, health["detail"])
            return result
        if not _valid_frame(data):
            result[self.warning_field] = _warning_series(result, self._warning)
            _set_warning(result, self._warning)
            return result

        tracts = self.tract_layer(data, area)
        if tracts.empty:
            warning = tracts.attrs.get("enrichment_warning", self._warning)
            result[self.warning_field] = _warning_series(result, warning)
            _set_warning(result, warning)
            return result

        layer = tracts.to_crs(result.crs)
        spatial_index = layer.sindex
        output_rows: list[dict[str, Any] | None] = []
        for geometry in result.geometry:
            if geometry is None or geometry.is_empty:
                output_rows.append(None)
                continue
            point = geometry if geometry.geom_type == "Point" else geometry.representative_point()
            matches = spatial_index.query(point, predicate="intersects")
            output_rows.append(
                layer.iloc[int(matches[0])].to_dict() if len(matches) else None
            )
        for field in self.available_fields:
            result[field] = [
                row.get(field) if row is not None else pd.NA for row in output_rows
            ]
        result[self.warning_field] = _warning_series(result)
        unmatched = [row is None for row in output_rows]
        if any(unmatched):
            result.loc[result.index[unmatched], self.warning_field] = (
                "No Census tract matched this geometry."
            )
        if tracts.attrs.get("enrichment_warning"):
            _set_warning(result, tracts.attrs["enrichment_warning"])
        return result


def _area_bounds(
    data: gpd.GeoDataFrame,
    area: gpd.GeoDataFrame | gpd.GeoSeries | Any | None,
) -> tuple[float, float, float, float]:
    if area is None:
        source = data
    elif isinstance(area, gpd.GeoDataFrame):
        source = area
    elif isinstance(area, gpd.GeoSeries):
        source = gpd.GeoDataFrame(geometry=area, crs=area.crs)
    else:
        source = gpd.GeoDataFrame(geometry=[area], crs=data.crs)
    if source.crs is None:
        source = source.set_crs(data.crs)
    web = source.to_crs(4326)
    bounds = tuple(float(value) for value in web.total_bounds)
    if len(bounds) != 4 or not all(math.isfinite(value) for value in bounds):
        raise ValueError("The analysis area has no valid bounds.")
    return bounds


def _parse_acs(payload: Any) -> list[dict[str, Any]]:
    if not isinstance(payload, list) or len(payload) < 2:
        raise _PublicServiceError("The Census ACS response was invalid.")
    headers = [str(value) for value in payload[0]]
    records = []
    for values in payload[1:]:
        row = dict(zip(headers, values))
        geoid = (
            str(row.get("state", "")).zfill(2)
            + str(row.get("county", "")).zfill(3)
            + str(row.get("tract", "")).zfill(6)
        )
        records.append(
            {
                "GEOID": geoid,
                "acs_population": _estimate(row.get("B01003_001E")),
                "acs_median_household_income": _estimate(row.get("B19013_001E")),
                "acs_median_home_value": _estimate(row.get("B25077_001E")),
                "acs_poverty_rate_pct": _percentage(
                    row.get("B17001_002E"), row.get("B17001_001E")
                ),
                "acs_unemployment_rate_pct": _percentage(
                    row.get("B23025_005E"), row.get("B23025_003E")
                ),
            }
        )
    return records


def _estimate(value: Any) -> float | None:
    try:
        number = float(str(value).replace(",", ""))
        return number if number >= 0 else None
    except (TypeError, ValueError):
        return None


def _percentage(numerator: Any, denominator: Any) -> float | None:
    top = _estimate(numerator)
    bottom = _estimate(denominator)
    return round(top / bottom * 100, 3) if top is not None and bottom else None


class BEARegionalProvider(EnrichmentProvider):
    """Latest available county per-capita personal income from BEA CAINC1."""

    name = "bea_regional"
    category = "optional"
    description = "Latest BEA CAINC1 county per-capita personal income."
    supported_geography = "United States counties"
    required_configuration = ("BEA API key",)
    supported_input_geometry = ("Point", "Polygon", "MultiPolygon")
    available_fields = (
        "bea_geofips",
        "bea_per_capita_personal_income",
        "bea_year",
    )
    warning_field = "bea_warning"
    _warning = "BEA Regional enrichment was unavailable."

    def __init__(
        self,
        *,
        api_key: str | None = None,
        endpoint: str = "https://apps.bea.gov/api/data",
        timeout_seconds: float | None = None,
        cache_directory: str | Path | None = None,
        cache_ttl_seconds: int = 7 * 86_400,
        batch_size: int = 50,
    ):
        self.api_key = _value_or_env(api_key, "OWGEO_BEA_API_KEY")
        self.endpoint = endpoint
        self.client = _CachedJSONClient(
            _cache_directory(cache_directory, self.name),
            cache_ttl_seconds,
            _timeout(timeout_seconds),
        )
        self.batch_size = max(1, int(batch_size))

    def health(self) -> dict:
        return _configured_health(self.api_key, "the BEA API key", self.endpoint)

    def enrich(
        self,
        data: gpd.GeoDataFrame,
        *,
        state_field: str = "STATE",
        county_field: str = "COUNTY",
        **kwargs,
    ) -> gpd.GeoDataFrame:
        result = data.copy()
        result["bea_geofips"] = _string_series(result)
        result["bea_per_capita_personal_income"] = _float_series(result)
        result["bea_year"] = _string_series(result)
        result[self.warning_field] = _warning_series(result)
        _set_provenance(
            result,
            self.name,
            {
                "dataset": "Regional CAINC1, line 3",
                "vintage": "Latest available year",
                "source": "U.S. Bureau of Economic Analysis",
            },
        )

        health = self.health()
        if not health["available"]:
            result[self.warning_field] = _warning_series(result, health["detail"])
            _set_warning(result, health["detail"])
            return result
        state_field = _case_insensitive_field(result, state_field)
        county_field = _case_insensitive_field(result, county_field)
        if state_field is None or county_field is None:
            warning = "BEA enrichment requires STATE and COUNTY fields containing FIPS codes."
            result[self.warning_field] = _warning_series(result, warning)
            _set_warning(result, warning)
            return result

        geofips = [
            _county_geofips(state, county)
            for state, county in zip(result[state_field], result[county_field])
        ]
        result["bea_geofips"] = pd.Series(geofips, index=result.index, dtype="string")
        valid_codes = sorted({code for code in geofips if code})
        latest: dict[str, dict[str, Any]] = {}
        request_failed = False
        for start in range(0, len(valid_codes), self.batch_size):
            codes = valid_codes[start : start + self.batch_size]
            params = {
                "UserID": self.api_key,
                "method": "GetData",
                "datasetname": "Regional",
                "TableName": "CAINC1",
                "LineCode": "3",
                "GeoFIPS": ",".join(codes),
                "Year": "LAST5",
                "ResultFormat": "JSON",
            }
            try:
                payload = self.client.get(
                    self.endpoint,
                    params,
                    cache_material={
                        "provider": self.name,
                        "table": "CAINC1",
                        "line": 3,
                        "geofips": codes,
                        "year": "LAST5",
                    },
                    secrets=(self.api_key,),
                )
                for record in _bea_records(payload):
                    code = str(record.get("GeoFips", record.get("GeoFIPS", ""))).strip()
                    year = str(record.get("TimePeriod", record.get("Year", ""))).strip()
                    if code not in codes:
                        continue
                    if code not in latest or _year_key(year) > _year_key(
                        str(latest[code].get("year", ""))
                    ):
                        latest[code] = {
                            "year": year,
                            "value": _estimate(record.get("DataValue")),
                        }
            except _PublicServiceError:
                request_failed = True

        for position, code in enumerate(geofips):
            if not code:
                result.iat[
                    position, result.columns.get_loc(self.warning_field)
                ] = "STATE or COUNTY is not a valid FIPS code."
                continue
            record = latest.get(code)
            if record is None:
                result.iat[
                    position, result.columns.get_loc(self.warning_field)
                ] = self._warning if request_failed else "No BEA county estimate was returned."
                continue
            result.iat[
                position,
                result.columns.get_loc("bea_per_capita_personal_income"),
            ] = record["value"]
            result.iat[position, result.columns.get_loc("bea_year")] = record["year"]
        if request_failed:
            _set_warning(result, self._warning)
        return result


def _bea_records(payload: Any) -> list[dict[str, Any]]:
    try:
        results = payload["BEAAPI"]["Results"]
        if isinstance(results, list):
            results = results[0]
        records = results["Data"]
    except (KeyError, TypeError, IndexError):
        raise _PublicServiceError("The BEA response was invalid.") from None
    if not isinstance(records, list):
        raise _PublicServiceError("The BEA response was invalid.")
    return [record for record in records if isinstance(record, dict)]


def _year_key(value: str) -> int:
    match = re.search(r"\d{4}", value)
    return int(match.group()) if match else -1


def _case_insensitive_field(data: pd.DataFrame, requested: str) -> str | None:
    if requested in data:
        return requested
    return next(
        (column for column in data.columns if str(column).lower() == requested.lower()),
        None,
    )


_STATE_FIPS = {
    "AL": "01",
    "AK": "02",
    "AZ": "04",
    "AR": "05",
    "CA": "06",
    "CO": "08",
    "CT": "09",
    "DE": "10",
    "DC": "11",
    "FL": "12",
    "GA": "13",
    "HI": "15",
    "ID": "16",
    "IL": "17",
    "IN": "18",
    "IA": "19",
    "KS": "20",
    "KY": "21",
    "LA": "22",
    "ME": "23",
    "MD": "24",
    "MA": "25",
    "MI": "26",
    "MN": "27",
    "MS": "28",
    "MO": "29",
    "MT": "30",
    "NE": "31",
    "NV": "32",
    "NH": "33",
    "NJ": "34",
    "NM": "35",
    "NY": "36",
    "NC": "37",
    "ND": "38",
    "OH": "39",
    "OK": "40",
    "OR": "41",
    "PA": "42",
    "RI": "44",
    "SC": "45",
    "SD": "46",
    "TN": "47",
    "TX": "48",
    "UT": "49",
    "VT": "50",
    "VA": "51",
    "WA": "53",
    "WV": "54",
    "WI": "55",
    "WY": "56",
    "AS": "60",
    "GU": "66",
    "MP": "69",
    "PR": "72",
    "VI": "78",
}


def _fips_digits(value: Any) -> str:
    if value is None or pd.isna(value):
        return ""
    text = str(value).strip()
    if re.fullmatch(r"\d+\.0+", text):
        text = text.split(".", 1)[0]
    return text if text.isdigit() else ""


def _county_geofips(state: Any, county: Any) -> str | None:
    state_text = "" if state is None or pd.isna(state) else str(state).strip().upper()
    state_digits = _fips_digits(state)
    state_fips = (
        state_digits[:2].zfill(2)
        if state_digits
        else _STATE_FIPS.get(state_text, "")
    )
    county_digits = _fips_digits(county)
    if not state_fips or not county_digits:
        return None
    if len(county_digits) == 5:
        return county_digits if county_digits.startswith(state_fips) else None
    if len(county_digits) <= 3:
        return state_fips + county_digits.zfill(3)
    return None


class HUDUSPSCrosswalkProvider(EnrichmentProvider):
    """Primary tract, county, and CBSA allocations for each ZIP Code."""

    name = "hud_usps"
    category = "optional"
    description = (
        "Latest HUD-USPS ZIP crosswalk primary tract, county, and CBSA by "
        "residential-address allocation ratio."
    )
    supported_geography = "United States ZIP Codes"
    required_configuration = ("HUD-USPS token",)
    supported_input_geometry = ("Point", "Polygon", "MultiPolygon")
    available_fields = (
        "hud_primary_tract",
        "hud_primary_tract_ratio",
        "hud_primary_county",
        "hud_primary_county_ratio",
        "hud_primary_cbsa",
        "hud_primary_cbsa_ratio",
    )
    warning_field = "hud_usps_warning"
    _warning = "HUD-USPS crosswalk enrichment was unavailable."
    _crosswalks = (
        (1, "tract"),
        (2, "county"),
        (3, "cbsa"),
    )

    def __init__(
        self,
        *,
        token: str | None = None,
        endpoint: str = "https://www.huduser.gov/hudapi/public/usps",
        timeout_seconds: float | None = None,
        cache_directory: str | Path | None = None,
        cache_ttl_seconds: int = 30 * 86_400,
    ):
        self.token = _value_or_env(token, "OWGEO_HUD_USPS_TOKEN")
        self.endpoint = endpoint
        self.client = _CachedJSONClient(
            _cache_directory(cache_directory, self.name),
            cache_ttl_seconds,
            _timeout(timeout_seconds),
        )

    def health(self) -> dict:
        return _configured_health(
            self.token, "the HUD-USPS token", self.endpoint
        )

    def enrich(
        self,
        data: gpd.GeoDataFrame,
        *,
        postal_code_field: str = "postal_code",
        year: int | None = None,
        quarter: int | None = None,
        **kwargs,
    ) -> gpd.GeoDataFrame:
        result = data.copy()
        for kind in ("tract", "county", "cbsa"):
            result[f"hud_primary_{kind}"] = _string_series(result)
            result[f"hud_primary_{kind}_ratio"] = _float_series(result)
        result[self.warning_field] = _warning_series(result)
        _set_provenance(
            result,
            self.name,
            {
                "dataset": "HUD-USPS ZIP Code Crosswalk",
                "vintage": (
                    f"{year} Q{quarter}"
                    if year is not None and quarter is not None
                    else "Latest available API release"
                ),
                "selection": "Highest residential-address allocation ratio",
                "source": "HUD User",
            },
        )
        result.attrs["enrichment_disclaimer"] = (
            "This product uses the HUD User Data API but is not endorsed or "
            "certified by HUD User."
        )

        health = self.health()
        if not health["available"]:
            result[self.warning_field] = _warning_series(result, health["detail"])
            _set_warning(result, health["detail"])
            return result
        postal_code_field = _case_insensitive_field(result, postal_code_field)
        if postal_code_field is None:
            warning = "HUD-USPS enrichment requires a postal_code field."
            result[self.warning_field] = _warning_series(result, warning)
            _set_warning(result, warning)
            return result

        zip_codes = [_zip5(value) for value in result[postal_code_field]]
        lookup: dict[str, dict[str, tuple[str | None, float | None]]] = {}
        failed_zip_codes: set[str] = set()
        for zip_code in sorted({value for value in zip_codes if value}):
            lookup[zip_code] = {}
            for crosswalk_type, kind in self._crosswalks:
                params: dict[str, Any] = {
                    "type": crosswalk_type,
                    "query": zip_code,
                }
                if year is not None:
                    params["year"] = int(year)
                if quarter is not None:
                    params["quarter"] = int(quarter)
                try:
                    payload = self.client.get(
                        self.endpoint,
                        params,
                        cache_material={
                            "provider": self.name,
                            "type": crosswalk_type,
                            "zip": zip_code,
                            "year": year,
                            "quarter": quarter,
                        },
                        headers={
                            "Accept": "application/json",
                            "Authorization": f"Bearer {self.token}",
                        },
                        secrets=(self.token,),
                    )
                    lookup[zip_code][kind] = _primary_crosswalk(payload)
                except _PublicServiceError:
                    failed_zip_codes.add(zip_code)
                    lookup[zip_code][kind] = (None, None)

        for position, zip_code in enumerate(zip_codes):
            if not zip_code:
                result.iat[
                    position, result.columns.get_loc(self.warning_field)
                ] = "postal_code is not a valid five-digit ZIP Code."
                continue
            for _, kind in self._crosswalks:
                geoid, ratio = lookup.get(zip_code, {}).get(kind, (None, None))
                result.iat[
                    position, result.columns.get_loc(f"hud_primary_{kind}")
                ] = geoid
                result.iat[
                    position, result.columns.get_loc(f"hud_primary_{kind}_ratio")
                ] = ratio
            if zip_code in failed_zip_codes:
                result.iat[
                    position, result.columns.get_loc(self.warning_field)
                ] = self._warning
            elif not any(
                lookup.get(zip_code, {}).get(kind, (None, None))[0]
                for _, kind in self._crosswalks
            ):
                result.iat[
                    position, result.columns.get_loc(self.warning_field)
                ] = "No HUD-USPS crosswalk records were returned."
        if failed_zip_codes:
            _set_warning(result, self._warning)
        return result


def _zip5(value: Any) -> str | None:
    if value is None or pd.isna(value):
        return None
    text = str(value).strip()
    if re.fullmatch(r"\d+\.0+", text):
        text = text.split(".", 1)[0]
    match = re.search(r"(?<!\d)(\d{5})(?:-\d{4})?(?!\d)", text.zfill(5))
    return match.group(1) if match else None


def _primary_crosswalk(payload: Any) -> tuple[str | None, float | None]:
    data = payload.get("data") if isinstance(payload, dict) else None
    if isinstance(data, list):
        groups = data
    elif isinstance(data, dict):
        groups = [data]
    else:
        raise _PublicServiceError("The HUD-USPS response was invalid.")
    records = [
        record
        for group in groups
        if isinstance(group, dict)
        for record in group.get("results", [])
        if isinstance(record, dict)
    ]
    if not records:
        return None, None

    def ratio(record: dict[str, Any]) -> float:
        for field in ("res_ratio", "tot_ratio", "bus_ratio", "oth_ratio"):
            try:
                return float(record[field])
            except (KeyError, TypeError, ValueError):
                continue
        return -1.0

    primary = max(records, key=ratio)
    geoid = primary.get("geoid")
    selected_ratio = ratio(primary)
    return (
        str(geoid) if geoid not in (None, "") else None,
        selected_ratio if selected_ratio >= 0 else None,
    )


class OpenRouteServiceProvider(EnrichmentProvider):
    """Nearest reference point by driving time using the ORS matrix API."""

    name = "openrouteservice"
    category = "optional"
    description = (
        "Nearest reference location by driving time and corresponding road distance "
        "from openrouteservice."
    )
    supported_geography = "openrouteservice driving-car coverage"
    required_configuration = ("openrouteservice API key", "reference_points")
    supported_input_geometry = ("Point",)
    available_fields = (
        "ors_nearest_drive_minutes",
        "ors_nearest_drive_km",
        "ors_nearest_reference_id",
    )
    warning_field = "ors_warning"
    _warning = "OpenRouteService matrix enrichment was unavailable."

    def __init__(
        self,
        *,
        api_key: str | None = None,
        endpoint: str = (
            "https://api.openrouteservice.org/v2/matrix/driving-car"
        ),
        timeout_seconds: float | None = None,
        cache_directory: str | Path | None = None,
        cache_ttl_seconds: int = 86_400,
        matrix_batch_size: int = 25,
    ):
        self.api_key = _value_or_env(api_key, "OWGEO_ORS_API_KEY")
        self.endpoint = endpoint
        self.client = _CachedJSONClient(
            _cache_directory(cache_directory, self.name),
            cache_ttl_seconds,
            _timeout(timeout_seconds),
        )
        # 25 sources + 25 destinations is below the hosted API's 50 x 50 example.
        self.matrix_batch_size = min(25, max(1, int(matrix_batch_size)))

    def health(self) -> dict:
        return _configured_health(
            self.api_key, "the openrouteservice API key", self.endpoint
        )

    def enrich(
        self,
        data: gpd.GeoDataFrame,
        *,
        reference_points: gpd.GeoDataFrame | None = None,
        reference_id_field: str | None = None,
        **kwargs,
    ) -> gpd.GeoDataFrame:
        result = data.copy()
        result["ors_nearest_drive_minutes"] = _float_series(result)
        result["ors_nearest_drive_km"] = _float_series(result)
        result["ors_nearest_reference_id"] = _string_series(result)
        result[self.warning_field] = _warning_series(result)
        _set_provenance(
            result,
            self.name,
            {
                "dataset": "openrouteservice driving-car matrix",
                "metrics": "Fastest drive time and corresponding road distance",
                "source": "openrouteservice / OpenStreetMap contributors",
            },
        )

        health = self.health()
        if not health["available"]:
            result[self.warning_field] = _warning_series(result, health["detail"])
            _set_warning(result, health["detail"])
            return result
        if not _valid_frame(data) or not _valid_frame(reference_points):
            warning = (
                "OpenRouteService enrichment requires target and reference "
                "GeoDataFrames with a CRS."
            )
            result[self.warning_field] = _warning_series(result, warning)
            _set_warning(result, warning)
            return result
        if reference_points.empty:
            warning = "OpenRouteService enrichment requires at least one reference point."
            result[self.warning_field] = _warning_series(result, warning)
            _set_warning(result, warning)
            return result

        target_web = data.to_crs(4326)
        reference_web = reference_points.to_crs(4326)
        target_coordinates = [
            _coordinate(geometry) for geometry in target_web.geometry
        ]
        reference_coordinates = [
            _coordinate(geometry) for geometry in reference_web.geometry
        ]
        reference_ids = _reference_ids(reference_web, reference_id_field)
        best: list[tuple[float, float | None, str] | None] = [None] * len(result)
        partial_failure = [False] * len(result)

        valid_targets = [
            (position, coordinate)
            for position, coordinate in enumerate(target_coordinates)
            if coordinate is not None
        ]
        valid_references = [
            (position, coordinate)
            for position, coordinate in enumerate(reference_coordinates)
            if coordinate is not None
        ]
        if not valid_references:
            warning = "Reference points contain no valid geometry."
            result[self.warning_field] = _warning_series(result, warning)
            _set_warning(result, warning)
            return result

        batch = self.matrix_batch_size
        for target_start in range(0, len(valid_targets), batch):
            target_chunk = valid_targets[target_start : target_start + batch]
            for reference_start in range(0, len(valid_references), batch):
                reference_chunk = valid_references[
                    reference_start : reference_start + batch
                ]
                locations = [coordinate for _, coordinate in target_chunk] + [
                    coordinate for _, coordinate in reference_chunk
                ]
                source_count = len(target_chunk)
                body = {
                    "locations": locations,
                    "sources": [str(index) for index in range(source_count)],
                    "destinations": [
                        str(index)
                        for index in range(source_count, len(locations))
                    ],
                    "metrics": ["duration", "distance"],
                }
                try:
                    payload = self.client.post(
                        self.endpoint,
                        body,
                        cache_material={
                            "provider": self.name,
                            "profile": "driving-car",
                            "body": body,
                        },
                        headers={
                            "Accept": "application/json",
                            "Authorization": self.api_key,
                        },
                        secrets=(self.api_key,),
                    )
                    durations, distances = _matrix_values(payload)
                    for source_offset, (target_position, _) in enumerate(target_chunk):
                        for destination_offset, (
                            reference_position,
                            _,
                        ) in enumerate(reference_chunk):
                            duration = durations[source_offset][destination_offset]
                            distance = distances[source_offset][destination_offset]
                            if duration is None:
                                continue
                            candidate = (
                                float(duration),
                                float(distance) if distance is not None else None,
                                reference_ids[reference_position],
                            )
                            if (
                                best[target_position] is None
                                or candidate[0] < best[target_position][0]
                            ):
                                best[target_position] = candidate
                except (IndexError, TypeError, ValueError, _PublicServiceError):
                    for target_position, _ in target_chunk:
                        partial_failure[target_position] = True

        for position, candidate in enumerate(best):
            if target_coordinates[position] is None:
                result.iat[
                    position, result.columns.get_loc(self.warning_field)
                ] = "Target geometry is missing or invalid."
                continue
            if candidate is None:
                result.iat[
                    position, result.columns.get_loc(self.warning_field)
                ] = self._warning if partial_failure[position] else "No drivable route was found."
                continue
            duration, distance, reference_id = candidate
            result.iat[
                position, result.columns.get_loc("ors_nearest_drive_minutes")
            ] = duration / 60
            result.iat[
                position, result.columns.get_loc("ors_nearest_drive_km")
            ] = distance / 1_000 if distance is not None else pd.NA
            result.iat[
                position, result.columns.get_loc("ors_nearest_reference_id")
            ] = reference_id
            if partial_failure[position]:
                result.iat[
                    position, result.columns.get_loc(self.warning_field)
                ] = "Some OpenRouteService reference batches were unavailable."
        if any(partial_failure):
            _set_warning(result, self._warning)
        return result


def _coordinate(geometry: Any) -> list[float] | None:
    if geometry is None or geometry.is_empty:
        return None
    point = geometry if geometry.geom_type == "Point" else geometry.representative_point()
    if not math.isfinite(point.x) or not math.isfinite(point.y):
        return None
    return [round(float(point.x), 7), round(float(point.y), 7)]


def _reference_ids(
    references: gpd.GeoDataFrame, reference_id_field: str | None
) -> list[str]:
    if reference_id_field and reference_id_field in references:
        return references[reference_id_field].astype(str).tolist()
    for candidate in ("location_id", "id", "name"):
        if candidate in references:
            return references[candidate].astype(str).tolist()
    return [str(index) for index in references.index]


def _matrix_values(payload: Any) -> tuple[list[list[Any]], list[list[Any]]]:
    if not isinstance(payload, dict):
        raise _PublicServiceError("The OpenRouteService response was invalid.")
    durations = payload.get("durations")
    distances = payload.get("distances")
    if not isinstance(durations, list) or not isinstance(distances, list):
        raise _PublicServiceError("The OpenRouteService response was invalid.")
    return durations, distances
