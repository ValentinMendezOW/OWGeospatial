"""Built-in offline and optional network enrichment providers."""

from __future__ import annotations

import hashlib
import json
import os
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd

from app.analysis._geo import choose_metric_crs

from .base import EnrichmentProvider


class NoEnrichmentProvider(EnrichmentProvider):
    name = "none"
    description = "No enrichment; returns the supplied geometry and attributes unchanged."
    supported_input_geometry = ("Point", "Polygon", "MultiPolygon")

    def enrich(self, data: gpd.GeoDataFrame, **kwargs) -> gpd.GeoDataFrame:
        return data.copy()


class SyntheticDemonstrationProvider(EnrichmentProvider):
    name = "synthetic_demo"
    description = (
        "Deterministic synthetic demand and demographics for demonstration only; "
        "unsuitable for business decisions."
    )
    supported_input_geometry = ("Point", "Polygon", "MultiPolygon")
    available_fields = (
        "synthetic_demand_index",
        "synthetic_population",
        "enrichment_is_synthetic",
    )

    def enrich(
        self,
        data: gpd.GeoDataFrame,
        *,
        key_field: str | None = None,
        **kwargs,
    ) -> gpd.GeoDataFrame:
        result = data.copy()
        keys = (
            result[key_field].astype(str).tolist()
            if key_field and key_field in result
            else [_geometry_key(geometry, index) for index, geometry in enumerate(result.geometry)]
        )
        digests = [hashlib.sha256(key.encode("utf-8")).digest() for key in keys]
        result["synthetic_demand_index"] = [
            round(25 + int.from_bytes(digest[:4], "big") / (2**32 - 1) * 75, 2)
            for digest in digests
        ]
        result["synthetic_population"] = [
            1_000 + int.from_bytes(digest[4:8], "big") % 19_001 for digest in digests
        ]
        result["enrichment_is_synthetic"] = True
        result.attrs["enrichment_disclaimer"] = (
            "Synthetic demonstration values; do not use for real business decisions."
        )
        return result


class LocalSpatialProvider(EnrichmentProvider):
    name = "local_spatial"
    description = (
        "Spatially joins selected fields from a user-supplied local geospatial layer."
    )
    required_configuration = ("layer", "fields")
    supported_input_geometry = ("Point", "Polygon", "MultiPolygon")
    available_fields = ("User-selected local fields",)

    def enrich(
        self,
        data: gpd.GeoDataFrame,
        *,
        layer: gpd.GeoDataFrame,
        fields: list[str],
        **kwargs,
    ) -> gpd.GeoDataFrame:
        if not isinstance(data, gpd.GeoDataFrame) or data.crs is None:
            raise ValueError("Target data must be a GeoDataFrame with a CRS.")
        if not isinstance(layer, gpd.GeoDataFrame):
            raise TypeError("layer must be a GeoDataFrame.")
        missing = [field for field in fields if field not in layer]
        if missing:
            raise ValueError(f"Local enrichment fields were not found: {', '.join(missing)}")
        source = layer.copy()
        if source.crs is None:
            source = source.set_crs(data.crs)
        else:
            source = source.to_crs(data.crs)
        source = source.loc[source.geometry.notna() & ~source.geometry.is_empty]
        result = data.copy()
        output_names = {
            field: field if field not in result else f"local_{field}" for field in fields
        }
        source_index = source.sindex
        source_is_points = source.geometry.geom_type.eq("Point").all()
        for field, output_name in output_names.items():
            values = []
            numeric = pd.api.types.is_numeric_dtype(source[field])
            for target in result.geometry:
                query = target if source_is_points else target.representative_point()
                candidates = source_index.query(query, predicate="intersects")
                matches = source.iloc[np.asarray(candidates, dtype=int)][field].dropna()
                if matches.empty:
                    values.append(np.nan if numeric else None)
                elif numeric:
                    values.append(float(pd.to_numeric(matches).mean()))
                else:
                    values.append(str(matches.iloc[0]))
            result[output_name] = values
        result.attrs["enrichment_fields"] = output_names
        return result


class OpenStreetMapPOIProvider(EnrichmentProvider):
    name = "osm_poi"
    category = "optional"
    description = (
        "Optional nearby OpenStreetMap POI counts from Overpass. Disabled by default; "
        "public endpoints are not appropriate for production-scale traffic."
    )
    supported_geography = "OpenStreetMap coverage"
    required_configuration = ("OpenStreetMap enabled", "Overpass URL")
    supported_input_geometry = ("Point", "Polygon", "MultiPolygon")
    available_fields = ("osm_poi_count",)
    _request_lock = threading.Lock()
    _last_request = 0.0

    def __init__(
        self,
        *,
        enabled: bool | None = None,
        endpoint: str | None = None,
        timeout_seconds: float | None = None,
        cache_directory: str | Path | None = None,
        cache_ttl_seconds: int = 86_400,
        throttle_seconds: float = 1,
    ):
        self.enabled = (
            enabled
            if enabled is not None
            else os.getenv("OWGEO_OSM_ENABLED", "").lower() in {"1", "true", "yes"}
        )
        self.endpoint = endpoint or os.getenv(
            "OWGEO_OVERPASS_URL", "https://overpass-api.de/api/interpreter"
        )
        self.timeout_seconds = float(
            timeout_seconds or os.getenv("OWGEO_OSM_TIMEOUT_SECONDS", "8")
        )
        self.cache_directory = Path(
            cache_directory or os.getenv("OWGEO_OSM_CACHE_DIR", "data/cache/osm")
        )
        self.cache_ttl_seconds = int(cache_ttl_seconds)
        self.throttle_seconds = max(0.0, float(throttle_seconds))

    def health(self) -> dict:
        if not self.enabled:
            return {
                "available": False,
                "status": "disabled",
                "detail": "Enable OpenStreetMap enrichment in the server configuration to use this provider.",
            }
        if not self.endpoint.startswith(("http://", "https://")):
            return {
                "available": False,
                "status": "misconfigured",
                "detail": "The Overpass URL must use http or https.",
            }
        return {
            "available": True,
            "status": "configured",
            "detail": "Availability is verified when a request is made.",
        }

    def enrich(
        self,
        data: gpd.GeoDataFrame,
        *,
        radius_km: float = 1,
        **kwargs,
    ) -> gpd.GeoDataFrame:
        result = data.copy()
        health = self.health()
        if not health["available"]:
            result["osm_poi_count"] = pd.Series(
                [pd.NA] * len(result), dtype="Int64", index=result.index
            )
            result.attrs["enrichment_warning"] = health["detail"]
            return result
        try:
            features = self._fetch(data, radius_km)
            result["osm_poi_count"] = _count_nearby(data, features, radius_km)
        except Exception as error:  # Network enrichment must never break the core workflow.
            result["osm_poi_count"] = pd.Series(
                [pd.NA] * len(result), dtype="Int64", index=result.index
            )
            result.attrs["enrichment_warning"] = (
                f"OpenStreetMap enrichment was unavailable: {error}"
            )
        return result

    def _fetch(self, data: gpd.GeoDataFrame, radius_km: float) -> gpd.GeoDataFrame:
        web = data.to_crs(4326) if data.crs else data.set_crs(4326)
        west, south, east, north = web.total_bounds
        padding = radius_km / 111
        bbox = f"{south-padding:.6f},{west-padding:.6f},{north+padding:.6f},{east+padding:.6f}"
        query = (
            f'[out:json][timeout:{max(1, int(self.timeout_seconds))}];'
            f'(node["amenity"]({bbox});way["amenity"]({bbox});relation["amenity"]({bbox}););'
            "out center;"
        )
        payload = self._cached_request(query)
        records = []
        for element in payload.get("elements", []):
            latitude = element.get("lat", element.get("center", {}).get("lat"))
            longitude = element.get("lon", element.get("center", {}).get("lon"))
            if latitude is not None and longitude is not None:
                records.append(
                    {
                        "osm_id": element.get("id"),
                        "amenity": element.get("tags", {}).get("amenity"),
                        "latitude": latitude,
                        "longitude": longitude,
                    }
                )
        if not records:
            return gpd.GeoDataFrame(
                {"osm_id": [], "amenity": []}, geometry=[], crs=4326
            )
        frame = pd.DataFrame(records)
        return gpd.GeoDataFrame(
            frame,
            geometry=gpd.points_from_xy(frame.longitude, frame.latitude, crs=4326),
            crs=4326,
        )

    def _cached_request(self, query: str) -> dict:
        key = hashlib.sha256(f"{self.endpoint}|{query}".encode()).hexdigest()
        path = self.cache_directory / f"{key}.json"
        if path.exists() and time.time() - path.stat().st_mtime <= self.cache_ttl_seconds:
            return json.loads(path.read_text(encoding="utf-8"))
        with self._request_lock:
            delay = self.throttle_seconds - (time.monotonic() - self._last_request)
            if delay > 0:
                time.sleep(delay)
            body = urllib.parse.urlencode({"data": query}).encode()
            request = urllib.request.Request(
                self.endpoint,
                data=body,
                headers={"User-Agent": "GeoSpatial-Capabilities/1.0"},
            )
            with urllib.request.urlopen(request, timeout=self.timeout_seconds) as response:
                payload = json.loads(response.read().decode("utf-8"))
            type(self)._last_request = time.monotonic()
        self.cache_directory.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(payload), encoding="utf-8")
        return payload


def _geometry_key(geometry, index: int) -> str:
    return f"{index}|{geometry.wkb_hex if geometry is not None else 'none'}"


def _count_nearby(
    targets: gpd.GeoDataFrame,
    pois: gpd.GeoDataFrame,
    radius_km: float,
) -> pd.Series:
    if pois.empty:
        return pd.Series([0] * len(targets), dtype="Int64", index=targets.index)
    web = targets.to_crs(4326) if targets.crs else targets.set_crs(4326)
    reference = gpd.GeoDataFrame(
        geometry=web.geometry.representative_point(), crs=4326
    )
    crs = choose_metric_crs(reference)
    target_metric = targets.to_crs(crs)
    poi_metric = pois.to_crs(crs)
    index = poi_metric.sindex
    counts = []
    for geometry in target_metric.geometry:
        query = (
            geometry.buffer(radius_km * 1_000)
            if geometry.geom_type == "Point"
            else geometry
        )
        counts.append(len(index.query(query, predicate="intersects")))
    return pd.Series(counts, dtype="Int64", index=targets.index)
