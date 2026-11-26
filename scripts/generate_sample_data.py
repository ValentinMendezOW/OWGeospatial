"""Generate deterministic, entirely synthetic GeoSpatial Capabilities demo data."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import numpy as np
import pandas as pd
from shapely.geometry import Polygon, mapping

SEED = 20260727
CENTER_LAT = 32.7767
CENTER_LON = -96.7970
OUTPUT_DIR = Path(__file__).resolve().parents[1] / "sample_data"
WEB_DEMO_DIR = Path(__file__).resolve().parents[1] / "apps" / "web" / "public" / "demo"


def _offset(lon: float, lat: float, east_km: float, north_km: float) -> tuple[float, float]:
    return lon + east_km / (111.32 * np.cos(np.radians(lat))), lat + north_km / 110.57


def _ellipse(lon: float, lat: float, east_km: float, north_km: float, vertices: int = 72) -> Polygon:
    angles = np.linspace(0, 2 * np.pi, vertices, endpoint=False)
    return Polygon([_offset(lon, lat, east_km * np.cos(a), north_km * np.sin(a)) for a in angles])


def _feature_collection(features: list[dict]) -> dict:
    return {"type": "FeatureCollection", "features": features}


def generate() -> None:
    rng = np.random.default_rng(SEED)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    cluster_offsets = [(-5.0, 2.0), (3.2, 3.6), (-1.0, -3.8), (6.0, -2.2)]
    districts = ["Northwest", "Northeast", "South", "East"]
    postal_codes = ["75207", "75214", "75224", "75228"]
    rows: list[dict[str, object]] = []
    for i in range(75):
        cluster = i % len(cluster_offsets)
        base_east, base_north = cluster_offsets[cluster]
        east = base_east + rng.normal(0, 2.1)
        north = base_north + rng.normal(0, 1.8)
        lon, lat = _offset(CENTER_LON, CENTER_LAT, east, north)
        rows.append(
            {
                "Store ID ": f"US-{i + 1:03d}",
                "Store Name": f"Fictional Store {i + 1:02d}",
                " LATITUDE": f" {lat:.6f} ",
                "longitude ": f"{lon:.6f}",
                "City": "Dallas",
                "STATE / REGION": "TX",
                "ZIP Code": postal_codes[cluster],
                "District": districts[cluster],
                "Annual Demand Index": int(np.clip(rng.normal(105 + cluster * 5, 22), 45, 175)),
                "Format": rng.choice(["Compact", "Standard", "Flagship"], p=[0.30, 0.58, 0.12]),
            }
        )

    # Deliberate trust-boundary and quality cases. The source rows remain intact.
    rows[5][" LATITUDE"] = ""
    rows[9]["longitude "] = None
    rows[14][" LATITUDE"] = "94.2000"
    rows[18]["longitude "] = "-198.7500"
    rows[22]["Store ID "] = rows[21]["Store ID "]
    rows[27][" LATITUDE"] = rows[26][" LATITUDE"]
    rows[27]["longitude "] = rows[26]["longitude "]
    rows[31][" LATITUDE"], rows[31]["longitude "] = rows[31]["longitude "], rows[31][" LATITUDE"]
    rows[38]["Annual Demand Index"] = ""
    rows.insert(
        45,
        {
            "Store ID ": "",
            "Store Name": "",
            " LATITUDE": "",
            "longitude ": "",
            "City": "",
            "STATE / REGION": "",
            "ZIP Code": "",
            "District": "",
            "Annual Demand Index": "",
            "Format": "",
        },
    )

    stores = pd.DataFrame(rows)
    stores.to_csv(OUTPUT_DIR / "stores_messy.csv", index=False)
    with pd.ExcelWriter(OUTPUT_DIR / "stores.xlsx", engine="openpyxl") as writer:
        stores.to_excel(writer, sheet_name="Locations", index=False)
        pd.DataFrame(
            [
                ["Store ID", "Synthetic location identifier"],
                ["Latitude / longitude", "WGS84 coordinates with deliberate quality defects"],
                ["ZIP Code", "Synthetic U.S. postal context for public-data demos"],
                ["Annual Demand Index", "Synthetic demonstration value; not for business decisions"],
            ],
            columns=["Field", "Description"],
        ).to_excel(writer, sheet_name="Data Dictionary", index=False)

    competitors: list[dict[str, object]] = []
    for i in range(30):
        angle = rng.uniform(0, 2 * np.pi)
        radius = np.sqrt(rng.uniform()) * 10.5
        lon, lat = _offset(CENTER_LON, CENTER_LAT, radius * np.cos(angle), radius * np.sin(angle))
        competitors.append(
            {
                "competitor_id": f"CP-{i + 1:03d}",
                "competitor_name": f"Competitor {i + 1:02d}",
                "latitude": round(lat, 6),
                "longitude": round(lon, 6),
            }
        )
    pd.DataFrame(competitors).to_csv(OUTPUT_DIR / "competitors.csv", index=False)

    boundary = _ellipse(CENTER_LON, CENTER_LAT, 13.5, 10.5)
    boundary_payload = _feature_collection(
        [
            {
                "type": "Feature",
                "properties": {
                    "name": "Fictional Dallas demo analytical market boundary",
                    "source": "Synthetic demonstration data",
                },
                "geometry": mapping(boundary),
            }
        ]
    )
    (OUTPUT_DIR / "market_boundary.geojson").write_text(
        json.dumps(boundary_payload, indent=2), encoding="utf-8"
    )

    enrichment_features: list[dict] = []
    cell_width_km, cell_height_km = 3.6, 3.0
    cell_id = 0
    for east in np.arange(-12.6, 12.7, cell_width_km):
        for north in np.arange(-9.0, 9.1, cell_height_km):
            corners = [
                _offset(CENTER_LON, CENTER_LAT, east, north),
                _offset(CENTER_LON, CENTER_LAT, east + cell_width_km, north),
                _offset(CENTER_LON, CENTER_LAT, east + cell_width_km, north + cell_height_km),
                _offset(CENTER_LON, CENTER_LAT, east, north + cell_height_km),
            ]
            polygon = Polygon(corners)
            clipped = polygon.intersection(boundary)
            if clipped.is_empty:
                continue
            cell_id += 1
            distance = np.hypot(east + cell_width_km / 2, north + cell_height_km / 2)
            demand = float(
                np.clip(
                    55
                    + 60 * np.exp(-distance / 8)
                    + 18 * np.sin((east + 4) / 3)
                    + rng.normal(0, 5),
                    20,
                    145,
                )
            )
            enrichment_features.append(
                {
                    "type": "Feature",
                    "properties": {
                        "zone_id": f"DZ-{cell_id:03d}",
                        "demand_index": round(demand, 1),
                        "population": int(7000 + demand * 310),
                        "income_index": round(float(np.clip(70 + east * 1.8 + rng.normal(0, 6), 35, 130)), 1),
                        "synthetic": True,
                    },
                    "geometry": mapping(clipped),
                }
            )
    (OUTPUT_DIR / "synthetic_enrichment.geojson").write_text(
        json.dumps(_feature_collection(enrichment_features), indent=2), encoding="utf-8"
    )
    WEB_DEMO_DIR.mkdir(parents=True, exist_ok=True)
    for filename in (
        "stores_messy.csv",
        "competitors.csv",
        "market_boundary.geojson",
        "synthetic_enrichment.geojson",
    ):
        shutil.copy2(OUTPUT_DIR / filename, WEB_DEMO_DIR / filename)

    print(f"Generated synthetic demo data in {OUTPUT_DIR}")
    print(f"Store source rows: {len(stores)} (including deliberate defects)")
    print(f"Competitors: {len(competitors)}; enrichment zones: {len(enrichment_features)}")


if __name__ == "__main__":
    generate()
