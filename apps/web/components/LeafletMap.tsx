"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GeoJsonFeature, GeoJsonFeatureCollection } from "@/types/api";

interface LeafletBounds {
  extend: (other: LeafletBounds) => LeafletBounds;
  isValid: () => boolean;
}

interface LeafletLayer {
  addTo: (map: LeafletMapInstance) => LeafletLayer;
  getBounds?: () => LeafletBounds;
  bindTooltip?: (content: string, options?: Record<string, unknown>) => LeafletLayer;
  bindPopup?: (content: string, options?: Record<string, unknown>) => LeafletLayer;
}

interface LeafletMapInstance {
  remove: () => void;
  removeLayer: (layer: LeafletLayer) => void;
  fitBounds: (bounds: LeafletBounds, options?: Record<string, unknown>) => void;
}

interface LeafletNamespace {
  map: (element: HTMLElement, options?: Record<string, unknown>) => LeafletMapInstance;
  tileLayer: (url: string, options?: Record<string, unknown>) => LeafletLayer;
  geoJSON: (
    data: GeoJsonFeatureCollection,
    options?: {
      style?: (feature: GeoJsonFeature) => Record<string, unknown>;
      pointToLayer?: (feature: GeoJsonFeature, latlng: unknown) => LeafletLayer;
      onEachFeature?: (feature: GeoJsonFeature, layer: LeafletLayer) => void;
    },
  ) => LeafletLayer;
  circleMarker: (latlng: unknown, options?: Record<string, unknown>) => LeafletLayer;
  canvas: (options?: Record<string, unknown>) => unknown;
}

declare global {
  interface Window {
    L?: LeafletNamespace;
  }
}

let leafletPromise: Promise<LeafletNamespace> | undefined;

function loadLeaflet(): Promise<LeafletNamespace> {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;

  leafletPromise = new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-ow-leaflet="true"]')) {
      const stylesheet = document.createElement("link");
      stylesheet.rel = "stylesheet";
      stylesheet.href = "/vendor/leaflet/leaflet.css";
      stylesheet.dataset.owLeaflet = "true";
      document.head.appendChild(stylesheet);
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-ow-leaflet="true"]',
    );
    const script = existing ?? document.createElement("script");
    const ready = () =>
      window.L ? resolve(window.L) : reject(new Error("Leaflet did not initialize."));
    script.addEventListener("load", ready, { once: true });
    script.addEventListener(
      "error",
      () => reject(new Error("The interactive map library could not be loaded.")),
      { once: true },
    );
    if (!existing) {
      script.src = "/vendor/leaflet/leaflet.js";
      script.dataset.owLeaflet = "true";
      script.defer = true;
      document.head.appendChild(script);
    }
  });
  return leafletPromise;
}

const layerOrder = [
  "analysis_extent",
  "area_of_interest",
  "dissolved_coverage",
  "uncovered_area",
  "catchments",
  "cluster_extents",
  "whitespace",
  "overlap",
  "rejected_records",
  "cluster_assignments",
  "competitors",
  "locations",
  "top_opportunities",
];

const layerLabels: Record<string, string> = {
  locations: "Existing locations",
  competitors: "Competitor locations",
  top_opportunities: "Top opportunities",
  catchments: "Coverage catchments",
  dissolved_coverage: "Unique coverage",
  uncovered_area: "Uncovered area",
  overlap: "Catchment overlap",
  cluster_assignments: "Cluster assignments",
  cluster_extents: "Cluster extents",
  whitespace: "White-space cells",
  area_of_interest: "Area of interest",
  analysis_extent: "Analytical extent",
  rejected_records: "Rejected records",
};

const defaultVisibility: Record<string, boolean> = {
  locations: true,
  competitors: true,
  top_opportunities: true,
  catchments: true,
  dissolved_coverage: false,
  uncovered_area: true,
  overlap: false,
  cluster_assignments: false,
  cluster_extents: false,
  whitespace: true,
  area_of_interest: true,
  analysis_extent: true,
  rejected_records: false,
};

const clusterPalette = ["#213A8F", "#E5253E", "#03826F", "#A35D00", "#6F45A6", "#40798C"];

function scoreColor(score: number): string {
  if (score >= 75) return "#C9394F";
  if (score >= 50) return "#E78B3D";
  if (score >= 25) return "#E2C75C";
  return "#B9C7B5";
}

function layerColor(name: string): string {
  return (
    {
      locations: "#17213C",
      competitors: "#D94B53",
      top_opportunities: "#7753A6",
      catchments: "#5E7CC7",
      dissolved_coverage: "#213A8F",
      uncovered_area: "#C18B2E",
      overlap: "#E5253E",
      cluster_assignments: "#03826F",
      cluster_extents: "#03826F",
      whitespace: "#C18B2E",
      area_of_interest: "#171A1F",
      analysis_extent: "#6B7280",
      rejected_records: "#B85C38",
    }[name] ?? "#50606F"
  );
}

function styleFor(name: string, feature: GeoJsonFeature): Record<string, unknown> {
  const properties = feature.properties ?? {};
  if (name === "whitespace") {
    const score = Number(properties.opportunity_score ?? 0);
    return {
      color: "#FFFFFF",
      weight: 0.6,
      fillColor: scoreColor(score),
      fillOpacity: 0.58,
    };
  }
  if (name === "cluster_extents") {
    const cluster = Math.abs(Number(properties.cluster_id ?? 0));
    const color = clusterPalette[cluster % clusterPalette.length];
    return { color, weight: 1.5, fillColor: color, fillOpacity: 0.1 };
  }
  const color = layerColor(name);
  return {
    color,
    weight: name.includes("extent") || name === "area_of_interest" ? 2 : 1.2,
    dashArray: name.includes("extent") ? "6 5" : undefined,
    fillColor: color,
    fillOpacity:
      name === "catchments" ? 0.08 : name === "dissolved_coverage" ? 0.16 : 0.24,
  };
}

function pointStyle(name: string, feature: GeoJsonFeature): Record<string, unknown> {
  const properties = feature.properties ?? {};
  let color = layerColor(name);
  if (name === "cluster_assignments") {
    const cluster = Number(properties.cluster_id ?? -1);
    color = cluster < 0 ? "#6B7280" : clusterPalette[cluster % clusterPalette.length];
  }
  if (name === "top_opportunities") {
    color = scoreColor(Number(properties.opportunity_score ?? 0));
  }
  return {
    radius: name === "top_opportunities" ? 7 : name === "locations" ? 5 : 4,
    color: "#FFFFFF",
    weight: 1.5,
    fillColor: color,
    fillOpacity: 0.95,
  };
}

function escapeHtml(value: unknown): string {
  return String(value ?? "n/a")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function featureLabel(feature: GeoJsonFeature): string {
  const properties = feature.properties ?? {};
  return String(
    properties.location_name ??
      properties.location_id ??
      properties.cell_id ??
      properties.label ??
      properties.cluster_id ??
      "Map feature",
  );
}

function popupContent(feature: GeoJsonFeature): string {
  const properties = feature.properties ?? {};
  const entries = Object.entries(properties)
    .filter(([, value]) => value !== null && typeof value !== "object")
    .slice(0, 7);
  return `<div class="ow-map-popup"><strong>${escapeHtml(featureLabel(feature))}</strong>${entries
    .map(
      ([key, value]) =>
        `<div><span>${escapeHtml(key.replaceAll("_", " "))}</span><b>${escapeHtml(value)}</b></div>`,
    )
    .join("")}</div>`;
}

interface LeafletMapProps {
  layers: Record<string, GeoJsonFeatureCollection>;
}

export default function LeafletMap({ layers }: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMapInstance | null>(null);
  const renderedLayers = useRef<LeafletLayer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const availableLayers = useMemo(
    () =>
      Object.entries(layers)
        .filter(([, layer]) => layer?.type === "FeatureCollection" && layer.features?.length)
        .sort(([left], [right]) => {
          const leftIndex = layerOrder.indexOf(left);
          const rightIndex = layerOrder.indexOf(right);
          return (leftIndex < 0 ? 99 : leftIndex) - (rightIndex < 0 ? 99 : rightIndex);
        }),
    [layers],
  );
  const [visibility, setVisibility] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setVisibility((current) => {
      const next = { ...current };
      availableLayers.forEach(([name]) => {
        if (!(name in next)) next[name] = defaultVisibility[name] ?? true;
      });
      return next;
    });
  }, [availableLayers]);

  useEffect(() => {
    let cancelled = false;
    loadLeaflet()
      .then((leaflet) => {
        if (cancelled || !containerRef.current || mapRef.current) return;
        const map = leaflet.map(containerRef.current, {
          zoomControl: true,
          preferCanvas: true,
          minZoom: 2,
        });
        leaflet
          .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: "&copy; OpenStreetMap contributors",
            maxZoom: 19,
          })
          .addTo(map);
        mapRef.current = map;
        setReady(true);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "The map could not load.");
        }
      });
    return () => {
      cancelled = true;
      renderedLayers.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const leaflet = window.L;
    const map = mapRef.current;
    if (!leaflet || !map || !ready) return;

    renderedLayers.current.forEach((layer) => map.removeLayer(layer));
    renderedLayers.current = [];
    const layerBoundsList: LeafletBounds[] = [];
    const pointCount = availableLayers.reduce(
      (count, [, collection]) =>
        count +
        collection.features.filter((feature) => feature.geometry?.type === "Point").length,
      0,
    );
    const renderer = pointCount > 1_500 ? leaflet.canvas({ padding: 0.4 }) : undefined;

    availableLayers.forEach(([name, collection]) => {
      if (!visibility[name]) return;
      const layer = leaflet.geoJSON(collection, {
        style: (feature) => styleFor(name, feature),
        pointToLayer: (feature, latlng) =>
          leaflet.circleMarker(latlng, { ...pointStyle(name, feature), renderer }),
        onEachFeature: (feature, featureLayer) => {
          featureLayer.bindTooltip?.(escapeHtml(featureLabel(feature)), {
            direction: "top",
            sticky: true,
            opacity: 0.95,
          });
          featureLayer.bindPopup?.(popupContent(feature), { maxWidth: 320 });
        },
      });
      layer.addTo(map);
      renderedLayers.current.push(layer);
      const layerBounds = layer.getBounds?.();
      if (layerBounds?.isValid()) layerBoundsList.push(layerBounds);
    });
    const combinedBounds = layerBoundsList.reduce<LeafletBounds | null>(
      (combined, current) => (combined ? combined.extend(current) : current),
      null,
    );
    if (combinedBounds?.isValid()) {
      map.fitBounds(combinedBounds, { padding: [28, 28], maxZoom: 14 });
    }
  }, [availableLayers, ready, visibility]);

  if (!availableLayers.length) {
    return (
      <div className="grid h-[520px] place-items-center rounded-xl border border-black/10 bg-[#ECEBE6] px-8 text-center">
        <div>
          <p className="text-sm font-semibold">No geographic layers available</p>
          <p className="mt-2 max-w-sm text-xs leading-5 text-black/55">
            The analysis completed without renderable features. Tables and methodology remain
            available below.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-black/10 bg-[#ECEBE6]">
      <div ref={containerRef} className="h-[520px] w-full" aria-label="Interactive analysis map" />
      {!ready && !error ? (
        <div className="absolute inset-0 grid place-items-center bg-[#ECEBE6]">
          <div className="text-center text-xs font-medium text-black/55">
            <span className="spinner mx-auto mb-3 block" />
            Preparing map layers…
          </div>
        </div>
      ) : null}
      {error ? (
        <div className="absolute inset-0 grid place-items-center bg-[#ECEBE6] px-6 text-center">
          <div>
            <p className="text-sm font-semibold">Interactive map unavailable</p>
            <p className="mt-2 max-w-sm text-xs leading-5 text-black/55">{error}</p>
          </div>
        </div>
      ) : null}
      <div className="absolute right-3 top-3 z-[500] w-52 rounded-lg border border-black/10 bg-white/95 p-3 shadow-lg backdrop-blur">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-black/45">
          Map layers
        </p>
        <div className="max-h-56 space-y-1 overflow-auto">
          {availableLayers.map(([name]) => (
            <label
              key={name}
              className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-[11px] hover:bg-black/[0.04]"
            >
              <input
                type="checkbox"
                checked={visibility[name] ?? false}
                onChange={(event) =>
                  setVisibility((current) => ({ ...current, [name]: event.target.checked }))
                }
                className="h-3.5 w-3.5 accent-owblue"
              />
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{
                  background:
                    name === "whitespace"
                      ? "linear-gradient(90deg, #B9C7B5, #E2C75C, #E78B3D, #C9394F)"
                      : layerColor(name),
                }}
                aria-hidden="true"
              />
              <span className="truncate">{layerLabels[name] ?? name.replaceAll("_", " ")}</span>
            </label>
          ))}
        </div>
        {availableLayers.some(([name]) => name === "whitespace") ? (
          <div className="mt-2 border-t border-black/10 pt-2">
            <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.1em] text-black/40">
              Opportunity score
            </p>
            <div className="grid grid-cols-4 gap-1">
              {[
                ["#B9C7B5", "0-24"],
                ["#E2C75C", "25-49"],
                ["#E78B3D", "50-74"],
                ["#C9394F", "75-100"],
              ].map(([color, label]) => (
                <span key={label} className="text-center text-[8px] text-black/45">
                  <span className="mb-0.5 block h-1.5 rounded-sm" style={{ background: color }} />
                  {label}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <div className="absolute bottom-6 left-3 z-[500] rounded-md border border-black/10 bg-white/90 px-2.5 py-1.5 text-[10px] text-black/55 shadow-sm backdrop-blur">
        Hover for labels · Click for details
      </div>
    </div>
  );
}
