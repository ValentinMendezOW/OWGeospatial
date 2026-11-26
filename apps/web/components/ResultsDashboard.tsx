"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { analysisDownloadUrl, downloadUrl } from "@/lib/api";
import { formatCell } from "@/lib/workflow";
import type {
  AnalysisBundle,
  AnalysisConfig,
  AnalysisResultsEnvelope,
  CleanResult,
  DatasetDetail,
  GeoJsonFeatureCollection,
} from "@/types/api";
import { SortableTable, type TableColumn } from "./SortableTable";

const LeafletMap = dynamic(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => (
    <div className="grid h-[520px] place-items-center rounded-xl border border-black/10 bg-[#ECEBE6]">
      <span className="spinner" aria-label="Loading interactive map" />
    </div>
  ),
});

type DashboardTab = "overview" | "network" | "opportunities" | "quality" | "methodology";

interface ResultsDashboardProps {
  analysisId: string;
  rawResults: AnalysisResultsEnvelope | AnalysisBundle;
  fetchedLayers: Record<string, GeoJsonFeatureCollection>;
  cleanResult: CleanResult;
  dataset: DatasetDetail;
  config: AnalysisConfig;
  onStartOver: () => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function normalizeResults(
  response: AnalysisResultsEnvelope | AnalysisBundle,
): AnalysisBundle {
  if (isRecord(response) && isRecord(response.results)) {
    return response.results as AnalysisBundle;
  }
  if (isRecord(response) && isRecord(response.result)) {
    return response.result as AnalysisBundle;
  }
  return response as AnalysisBundle;
}

function numberAt(record: Record<string, unknown> | undefined, key: string): number {
  const value = Number(record?.[key]);
  return Number.isFinite(value) ? value : 0;
}

function formatNumber(value: number, digits = 1): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: value > 0 && value < 10 ? Math.min(1, digits) : 0,
  }).format(value);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
    : [];
}

function collectLayers(
  bundle: AnalysisBundle,
  fetchedLayers: Record<string, GeoJsonFeatureCollection>,
): Record<string, GeoJsonFeatureCollection> {
  const layers = { ...(bundle.layers ?? {}), ...fetchedLayers };
  [
    bundle.coverage,
    bundle.clustering,
    bundle.overlap,
    bundle.cannibalization,
    bundle.whitespace,
  ].forEach((section) => Object.assign(layers, section?.layers ?? {}));

  const opportunities = bundle.whitespace?.tables?.top_opportunities ?? [];
  const features = opportunities
    .filter(
      (row) =>
        Number.isFinite(Number(row.centroid_longitude)) &&
        Number.isFinite(Number(row.centroid_latitude)),
    )
    .map((row, index) => ({
      type: "Feature" as const,
      id: String(row.cell_id ?? index),
      geometry: {
        type: "Point",
        coordinates: [Number(row.centroid_longitude), Number(row.centroid_latitude)],
      },
      properties: row,
    }));
  if (features.length) layers.top_opportunities = { type: "FeatureCollection", features };
  return layers;
}

export function deriveFindings(bundle: AnalysisBundle): string[] {
  const executive = isRecord(bundle.executive_summary) ? bundle.executive_summary : {};
  const supplied = [
    ...stringArray(executive.findings),
    ...stringArray(executive.key_findings),
    ...stringArray(bundle.findings),
  ];
  if (supplied.length) return [...new Set(supplied)].slice(0, 5);

  const coverage = bundle.coverage?.metrics;
  const clustering = bundle.clustering?.metrics;
  const risk = bundle.cannibalization?.metrics;
  const whitespace = bundle.whitespace?.metrics;
  const overlap = bundle.overlap?.metrics;
  const findings: string[] = [];
  const redundancy = numberAt(coverage, "redundancy_pct");
  findings.push(
    redundancy >= 40
      ? `${formatNumber(redundancy)}% of summed catchment area is geographically redundant, indicating material footprint duplication.`
      : `Catchment redundancy is ${formatNumber(redundancy)}%, suggesting a comparatively distributed footprint at the selected radius.`,
  );
  const highRisk = numberAt(risk, "high_risk_pair_count");
  findings.push(
    highRisk
      ? `${formatNumber(highRisk, 0)} location pair${highRisk === 1 ? "" : "s"} screen as High directional cannibalization risk.`
      : "No location pair crossed the configured High directional cannibalization threshold.",
  );
  const outlierPct = numberAt(clustering, "outlier_pct");
  if (outlierPct > 0) {
    findings.push(
      `${formatNumber(outlierPct)}% of valid locations sit outside a DBSCAN cluster and merit individual market review.`,
    );
  }
  const topScore = numberAt(whitespace, "top_score");
  if (topScore > 0) {
    const label = String(whitespace?.score_label ?? "structural coverage-gap score");
    findings.push(`The leading white-space cell scores ${formatNumber(topScore)} on the ${label}.`);
  }
  const overlapCount = numberAt(overlap, "overlapping_pair_count");
  findings.push(
    `${formatNumber(overlapCount, 0)} meaningful overlapping catchment pair${overlapCount === 1 ? " was" : "s were"} identified after spatial-index screening.`,
  );
  return findings.slice(0, 5);
}

function deriveImplications(bundle: AnalysisBundle): string[] {
  const executive = isRecord(bundle.executive_summary) ? bundle.executive_summary : {};
  const supplied = [
    ...stringArray(executive.implications),
    ...stringArray(executive.recommended_actions),
    ...stringArray(bundle.implications),
  ];
  if (supplied.length) return [...new Set(supplied)].slice(0, 4);
  return [
    "Prioritize field validation for the highest-overlap pairs before changing network coverage.",
    "Use leading white-space cells as a shortlist for access, customer, economics, and site-feasibility diligence.",
    "Treat proximity scores as directional screening evidence, not as a forecast of sales transfer or returns.",
  ];
}

function collectMethodology(bundle: AnalysisBundle): string[] {
  const topLevel = Array.isArray(bundle.methodology)
    ? bundle.methodology
    : bundle.methodology
      ? [bundle.methodology]
      : [];
  return [
    ...topLevel,
    bundle.coverage?.methodology,
    bundle.clustering?.methodology,
    bundle.overlap?.methodology,
    bundle.cannibalization?.methodology,
    bundle.whitespace?.methodology,
  ].filter((item): item is string => Boolean(item));
}

function collectCaveats(bundle: AnalysisBundle): string[] {
  return [
    ...(bundle.caveats ?? []),
    ...(bundle.coverage?.caveats ?? []),
    ...(bundle.clustering?.caveats ?? []),
    ...(bundle.overlap?.caveats ?? []),
    ...(bundle.cannibalization?.caveats ?? []),
    ...(bundle.whitespace?.caveats ?? []),
  ].filter((item, index, all) => Boolean(item) && all.indexOf(item) === index);
}

const clusterColumns: TableColumn[] = [
  { key: "cluster_id", label: "Cluster" },
  { key: "location_count", label: "Locations", align: "right" },
  {
    key: "extent_area_km2",
    label: "Extent km²",
    align: "right",
    format: (value) => formatNumber(Number(value)),
  },
  {
    key: "density_locations_per_km2",
    label: "Density / km²",
    align: "right",
    format: (value) => formatNumber(Number(value), 2),
  },
  {
    key: "average_weight",
    label: "Avg. weight",
    align: "right",
    format: (value) => (value == null ? "n/a" : formatNumber(Number(value), 2)),
  },
];

const overlapColumns: TableColumn[] = [
  { key: "location_a_name", label: "Location A" },
  { key: "location_b_name", label: "Location B" },
  {
    key: "distance_km",
    label: "Distance km",
    align: "right",
    format: (value) => formatNumber(Number(value), 2),
  },
  {
    key: "overlap_pct_smaller",
    label: "Overlap %",
    align: "right",
    format: (value) => `${formatNumber(Number(value))}%`,
  },
  {
    key: "intersection_area_km2",
    label: "Intersection km²",
    align: "right",
    format: (value) => formatNumber(Number(value), 2),
  },
];

const riskColumns: TableColumn[] = [
  { key: "location_a_name", label: "Location A" },
  { key: "location_b_name", label: "Location B" },
  {
    key: "cannibalization_score",
    label: "Risk score",
    align: "right",
    format: (value) => formatNumber(Number(value)),
  },
  { key: "risk_category", label: "Category" },
  {
    key: "distance_km",
    label: "Distance km",
    align: "right",
    format: (value) => formatNumber(Number(value), 2),
  },
];

const opportunityColumns: TableColumn[] = [
  { key: "cell_id", label: "Cell" },
  {
    key: "opportunity_score",
    label: "Score",
    align: "right",
    format: (value) => formatNumber(Number(value)),
  },
  {
    key: "nearest_location_km",
    label: "Nearest km",
    align: "right",
    format: (value) => formatNumber(Number(value), 2),
  },
  { key: "nearest_location_name", label: "Nearest location" },
  { key: "outside_current_coverage", label: "Outside coverage" },
  { key: "nearby_competitor_locations", label: "Competitors", align: "right" },
  { key: "explanation", label: "Why it ranked" },
];

export default function ResultsDashboard({
  analysisId,
  rawResults,
  fetchedLayers,
  cleanResult,
  dataset,
  config,
  onStartOver,
}: ResultsDashboardProps) {
  const [tab, setTab] = useState<DashboardTab>("overview");
  const bundle = useMemo(() => normalizeResults(rawResults), [rawResults]);
  const layers = useMemo(() => collectLayers(bundle, fetchedLayers), [bundle, fetchedLayers]);
  const findings = useMemo(() => deriveFindings(bundle), [bundle]);
  const implications = useMemo(() => deriveImplications(bundle), [bundle]);
  const methodology = useMemo(() => collectMethodology(bundle), [bundle]);
  const caveats = useMemo(() => collectCaveats(bundle), [bundle]);

  const coverageMetrics = bundle.coverage?.metrics ?? {};
  const clusterMetrics = bundle.clustering?.metrics ?? {};
  const riskMetrics = bundle.cannibalization?.metrics ?? {};
  const whitespaceMetrics = bundle.whitespace?.metrics ?? {};
  const kpis = [
    {
      label: "Valid locations",
      value: formatNumber(numberAt(coverageMetrics, "location_count"), 0),
      note: `${cleanResult.quality.rejected_rows} rejected during cleaning`,
    },
    {
      label: "Unique coverage",
      value: `${formatNumber(numberAt(coverageMetrics, "unique_coverage_area_km2"))} km²`,
      note: `${formatNumber(numberAt(coverageMetrics, "area_covered_pct"))}% of analytical extent`,
    },
    {
      label: "Coverage redundancy",
      value: `${formatNumber(numberAt(coverageMetrics, "redundancy_pct"))}%`,
      note: "Share of summed catchment area",
    },
    {
      label: "Clusters",
      value: formatNumber(numberAt(clusterMetrics, "cluster_count"), 0),
      note: `${formatNumber(numberAt(clusterMetrics, "outlier_pct"))}% outliers`,
    },
    {
      label: "High-risk pairs",
      value: formatNumber(numberAt(riskMetrics, "high_risk_pair_count"), 0),
      note: "Directional screening proxy",
    },
    {
      label: "Top white-space score",
      value: formatNumber(numberAt(whitespaceMetrics, "top_score")),
      note: String(whitespaceMetrics.score_label ?? "Structural coverage-gap score"),
    },
  ];

  const clusters = bundle.clustering?.tables?.clusters ?? [];
  const overlaps = bundle.overlap?.tables?.overlap_pairs ?? [];
  const risks = bundle.cannibalization?.tables?.cannibalization_risks ?? [];
  const opportunities = bundle.whitespace?.tables?.top_opportunities ?? [];
  const availableEnrichmentColumns: TableColumn[] = [
    {
      key: "acs_population_density_km2",
      label: "Population / km²",
      align: "right",
      format: (value: unknown) => formatNumber(Number(value), 0),
    },
    {
      key: "acs_median_household_income",
      label: "Median HH income",
      align: "right",
      format: (value: unknown) => `$${formatNumber(Number(value), 0)}`,
    },
    {
      key: "bea_per_capita_personal_income",
      label: "BEA income / capita",
      align: "right",
      format: (value: unknown) => `$${formatNumber(Number(value), 0)}`,
    },
    {
      key: "ors_nearest_drive_minutes",
      label: "Nearest drive min",
      align: "right",
      format: (value: unknown) => formatNumber(Number(value), 1),
    },
    {
      key: "ors_nearest_drive_km",
      label: "Road km",
      align: "right",
      format: (value: unknown) => formatNumber(Number(value), 1),
    },
  ];
  const enrichmentColumns = availableEnrichmentColumns.filter((column) =>
    opportunities.some((row) => row[column.key] !== null && row[column.key] !== undefined),
  );
  const displayedOpportunityColumns = [
    ...opportunityColumns.slice(0, -1),
    ...enrichmentColumns,
    opportunityColumns.at(-1)!,
  ];
  const qualityIssueRows = cleanResult.rejected_preview.map((row, index) => ({
    row: index + 1,
    ...row,
  }));
  const issueColumns: TableColumn[] = [
    { key: "row", label: "Preview row" },
    {
      key: "row_status",
      label: "Status",
      format: (value) => formatCell(value),
    },
    {
      key: "issue_description",
      label: "Issue",
      format: (value, row) => formatCell(value ?? row.issues ?? row.issue),
    },
    { key: "location_id", label: "Location ID" },
    { key: "latitude", label: "Latitude" },
    { key: "longitude", label: "Longitude" },
  ];
  const tabs: Array<{ id: DashboardTab; label: string }> = [
    { id: "overview", label: "Executive view" },
    { id: "network", label: "Network diagnostics" },
    { id: "opportunities", label: "White space" },
    { id: "quality", label: "Data quality" },
    { id: "methodology", label: "Methodology" },
  ];
  const actualWeights = isRecord(
    bundle.whitespace?.parameters?.actual_weights,
  )
    ? bundle.whitespace?.parameters?.actual_weights
    : undefined;
  const weightValue = (key: string, fallback: number) => {
    const value = Number(actualWeights?.[key]);
    return Number.isFinite(value) ? value : fallback;
  };
  const resultParameters = isRecord(bundle.parameters) ? bundle.parameters : {};
  const retainedFields = Array.isArray(resultParameters.retained_enrichment_fields)
    ? resultParameters.retained_enrichment_fields.map(String)
    : config.retainedEnrichmentFields;
  const serviceProvenance = isRecord(resultParameters.service_provenance)
    ? resultParameters.service_provenance
    : {};
  const sourceSummary =
    Object.entries(serviceProvenance)
      .map(([provider, details]) => {
        const record = isRecord(details) ? details : {};
        return `${provider}: ${String(record.dataset ?? record.source ?? "configured source")}`;
      })
      .join("; ") || "No external source used";

  const metadataRows = [
    ["Analysis ID", analysisId],
    ["Dataset fingerprint", dataset.fingerprint],
    [
      "Calculation CRS",
      String(bundle.coverage?.metadata?.calculation_crs ?? "Recorded in result manifest"),
    ],
    ["Source CRS", "EPSG:4326 (WGS84)"],
    ["Analysis radius", `${config.radiusKm} km`],
    ["DBSCAN settings", `${config.clusterDistanceKm} km · minimum ${config.minClusterPoints}`],
    ["Risk thresholds", `Medium ${config.mediumRiskThreshold} · High ${config.highRiskThreshold}`],
    [
      "White-space weights",
      `Distance ${weightValue("distance_gap", config.distanceGapWeight)} · Demand ${weightValue("demand_signal", config.demandSignalWeight)} · Competitor ${weightValue("competitor_pressure", config.competitorPressureWeight)}`,
    ],
    ["Enrichment provider", config.provider.replaceAll("_", " ")],
    [
      "Optional services",
      config.optionalServices.length
        ? config.optionalServices.map((service) => service.replaceAll("_", " ")).join(", ")
        : "None",
    ],
    [
      "Retained enrichment fields",
      retainedFields.join(", ") || "None",
    ],
    ["External source record", sourceSummary],
    [
      "Analysis timestamp",
      String(bundle.manifest?.completed_at ?? bundle.metadata?.completed_at ?? "Available in manifest"),
    ],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div>
          <p className="eyebrow">Analysis complete</p>
          <h1 className="page-title">Decision-ready footprint review</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-black/58">
            Results combine geographic coverage, proximity clustering, overlap screening, and
            ranked structural gaps. Review the assumptions before using outputs in a client
            discussion.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button type="button" className="btn-secondary" onClick={onStartOver}>
            New analysis
          </button>
          <a className="btn-primary" href={analysisDownloadUrl(analysisId)}>
            Download results ZIP
            <span aria-hidden="true">↓</span>
          </a>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {kpis.map((kpi, index) => (
          <article key={kpi.label} className="panel relative min-h-32 overflow-hidden p-4">
            <span
              className={`absolute inset-x-0 top-0 h-0.5 ${
                index === 4 ? "bg-accent" : index === 5 ? "bg-[#8F6CAE]" : "bg-primary"
              }`}
            />
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-black/45">
              {kpi.label}
            </p>
            <p className="mt-4 text-2xl font-semibold tracking-[-0.04em] tabular-nums">
              {kpi.value}
            </p>
            <p className="mt-2 text-[11px] leading-4 text-black/45">{kpi.note}</p>
          </article>
        ))}
      </div>

      <div className="border-b border-black/10">
        <nav className="-mb-px flex gap-6 overflow-x-auto" aria-label="Results sections">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`whitespace-nowrap border-b-2 px-0.5 pb-3 text-sm font-semibold transition ${
                tab === item.id
                  ? "border-primary text-primary"
                  : "border-transparent text-black/45 hover:text-black"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      {tab === "overview" ? (
        <div className="space-y-6">
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(310px,0.7fr)]">
            <LeafletMap layers={layers} />
            <aside className="panel overflow-hidden">
              <div className="border-b border-black/10 px-5 py-4">
                <p className="eyebrow">Executive brief</p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight">What the analysis says</h2>
              </div>
              <div className="space-y-6 p-5">
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-black/45">
                    Evidence-led findings
                  </h3>
                  <ol className="mt-3 space-y-3">
                    {findings.map((finding, index) => (
                      <li key={finding} className="flex gap-3 text-sm leading-5">
                        <span className="mt-0.5 text-[10px] font-bold text-primary">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span>{finding}</span>
                      </li>
                    ))}
                  </ol>
                </section>
                <section className="border-t border-black/10 pt-5">
                  <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-black/45">
                    Implications
                  </h3>
                  <ul className="mt-3 space-y-2">
                    {implications.map((item) => (
                      <li key={item} className="flex gap-2 text-xs leading-5 text-black/65">
                        <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </aside>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="panel p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <p className="eyebrow">Coverage summary</p>
                  <h2 className="mt-1 text-base font-semibold">Footprint geometry</h2>
                </div>
                <span className="status-pill status-info">Radius {config.radiusKm} km</span>
              </div>
              <dl className="divide-y divide-black/[0.07]">
                {[
                  ["Individual catchment area", "total_individual_catchment_area_km2", "km²"],
                  ["Unique coverage area", "unique_coverage_area_km2", "km²"],
                  ["Redundant coverage area", "redundant_coverage_area_km2", "km²"],
                  ["Average nearest neighbor", "average_nearest_neighbor_km", "km"],
                  ["Uncovered analytical area", "uncovered_area_within_aoi_km2", "km²"],
                ].map(([label, key, unit]) => (
                  <div key={key} className="flex items-center justify-between gap-4 py-3 text-sm">
                    <dt className="text-black/55">{label}</dt>
                    <dd className="font-semibold tabular-nums">
                      {formatNumber(numberAt(coverageMetrics, key), 2)} {unit}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
            <SortableTable
              title="Highest-overlap pairs"
              description="Ranked by overlap against the smaller catchment."
              rows={overlaps.slice(0, 8)}
              columns={overlapColumns}
              emptyMessage="No overlapping catchments were identified."
              initialSort={{ key: "overlap_pct_smaller", direction: "desc" }}
            />
          </div>
        </div>
      ) : null}

      {tab === "network" ? (
        <div className="grid gap-5">
          <SortableTable
            title="Cluster summary"
            description="Deterministic DBSCAN clusters using WGS84 haversine distance."
            rows={clusters}
            columns={clusterColumns}
            emptyMessage="No multi-location clusters were identified."
            initialSort={{ key: "location_count", direction: "desc" }}
          />
          <SortableTable
            title="Cannibalization-risk proxy"
            description="Directional proximity screen only; it is not a sales-loss forecast."
            rows={risks}
            columns={riskColumns}
            emptyMessage="No nearby pairs were available for risk screening."
            initialSort={{ key: "cannibalization_score", direction: "desc" }}
          />
          <SortableTable
            title="Catchment overlap detail"
            rows={overlaps}
            columns={overlapColumns}
            emptyMessage="No overlapping catchments were identified."
            initialSort={{ key: "overlap_pct_smaller", direction: "desc" }}
          />
        </div>
      ) : null}

      {tab === "opportunities" ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#CFAE65]/40 bg-[#FBF7EC] px-5 py-4">
            <p className="text-sm font-semibold">
              {String(
                whitespaceMetrics.score_label ?? "Structural coverage-gap score",
              ).replace(/^./, (letter) => letter.toUpperCase())}
            </p>
            <p className="mt-1 text-xs leading-5 text-black/60">
              Higher scores indicate stronger geographic gaps after available demand and competitor
              signals. Rankings still require commercial, access, and site-level diligence.
            </p>
          </div>
          <SortableTable
            title="Highest-scoring white-space opportunities"
            description="Top 20 cells with component-level reasons for their rank."
            rows={opportunities}
            columns={displayedOpportunityColumns}
            emptyMessage="No white-space cells were returned for this analytical extent."
            initialSort={{ key: "opportunity_score", direction: "desc" }}
          />
        </div>
      ) : null}

      {tab === "quality" ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Input rows", cleanResult.quality.input_rows],
              ["Valid rows", cleanResult.quality.valid_rows],
              ["Rejected rows", cleanResult.quality.rejected_rows],
              ["Duplicate records", cleanResult.quality.duplicate_records],
              ["Missing coordinates", cleanResult.quality.missing_coordinates],
              ["Invalid coordinates", cleanResult.quality.invalid_coordinates],
              ["Duplicate IDs", cleanResult.quality.duplicate_ids],
              ["Blank rows removed", cleanResult.quality.blank_rows_removed],
            ].map(([label, value]) => (
              <article key={String(label)} className="panel p-4">
                <p className="text-xs text-black/50">{label}</p>
                <p className="mt-2 text-xl font-semibold tabular-nums">{String(value)}</p>
              </article>
            ))}
          </div>
          <SortableTable
            title="Rejected-record preview"
            description="Records remain available for correction and are never silently discarded."
            rows={qualityIssueRows}
            columns={issueColumns}
            emptyMessage="No rejected records. All cleaned rows were analysis-ready."
          />
          <div className="flex flex-wrap gap-2">
            {cleanResult.artifacts.cleaned_csv ? (
              <a className="btn-secondary" href={downloadUrl(cleanResult.artifacts.cleaned_csv)}>
                Download cleaned CSV
              </a>
            ) : null}
            {cleanResult.artifacts.rejected_csv ? (
              <a className="btn-secondary" href={downloadUrl(cleanResult.artifacts.rejected_csv)}>
                Download rejected CSV
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === "methodology" ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
          <section className="panel overflow-hidden">
            <div className="border-b border-black/10 px-5 py-4">
              <p className="eyebrow">Reproducible method</p>
              <h2 className="mt-1 text-base font-semibold">Analytical approach</h2>
            </div>
            <div className="divide-y divide-black/[0.07]">
              {methodology.length ? (
                methodology.map((item, index) => (
                  <div key={`${index}-${item}`} className="px-5 py-4">
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.13em] text-black/40">
                      Method {String(index + 1).padStart(2, "0")}
                    </p>
                    <p className="text-sm leading-6 text-black/70">{item}</p>
                  </div>
                ))
              ) : (
                <p className="px-5 py-8 text-sm text-black/50">
                  Methodology text was not returned by the analysis service.
                </p>
              )}
            </div>
            <div className="border-t border-black/10 bg-[#FAFAF8] p-5">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-black/45">
                Directional risk formula
              </p>
              <code className="mt-3 block overflow-x-auto rounded-md bg-ink px-4 py-3 text-xs text-white">
                score = 100 × (0.70 × overlap ratio + 0.30 × exp(−distance ÷ radius))
              </code>
            </div>
          </section>
          <div className="space-y-5">
            <section className="panel p-5">
              <p className="eyebrow">Analysis record</p>
              <dl className="mt-4 divide-y divide-black/[0.07]">
                {metadataRows.map(([label, value]) => (
                  <div key={label} className="py-3">
                    <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-black/40">
                      {label}
                    </dt>
                    <dd className="mt-1 break-words text-xs leading-5 text-black/70">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="rounded-xl border border-[#D7A44A]/35 bg-[#FCF8EE] p-5">
              <h3 className="text-sm font-semibold">Caveats and limitations</h3>
              <ul className="mt-3 space-y-2">
                {caveats.map((caveat) => (
                  <li key={caveat} className="flex gap-2 text-xs leading-5 text-black/65">
                    <span aria-hidden="true" className="font-bold text-[#A56A12]">
                      !
                    </span>
                    {caveat}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
