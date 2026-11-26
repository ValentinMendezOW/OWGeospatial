"use client";

import Link from "next/link";
import {
  type DragEvent,
  type FormEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  ApiError,
  cleanDataset,
  createAnalysis,
  downloadUrl,
  formatApiError,
  getAnalysis,
  getAnalysisLayer,
  getAnalysisResults,
  getDatasetPreview,
  getProviders,
  monitorHealth,
  saveFieldMapping,
  uploadDataset,
  type AnalysisFiles,
} from "@/lib/api";
import {
  completeMapping,
  defaultAnalysisConfig,
  demandProviderNames,
  fieldHints,
  fieldLabels,
  formatBytes,
  formatCell,
  initialWorkflowState,
  mappingFromDetections,
  optionalServiceNames,
  validateAnalysisConfig,
  validateMapping,
  workflowReducer,
} from "@/lib/workflow";
import type {
  AnalysisBundle,
  AnalysisConfig,
  AnalysisJob,
  AnalysisResultsEnvelope,
  CleanResult,
  DatasetDetail,
  DatasetPreview,
  FieldDetection,
  FieldMapping,
  GeoJsonFeatureCollection,
  Provider,
  SemanticField,
} from "@/types/api";
import ResultsDashboard from "./ResultsDashboard";

const FALLBACK_MAX_UPLOAD_MB = 50;
const UPLOAD_EXTENSIONS = [".csv", ".xlsx", ".xls"];
const knownLayerNames = [
  "locations",
  "catchments",
  "dissolved_coverage",
  "analysis_extent",
  "uncovered_area",
  "cluster_assignments",
  "cluster_extents",
  "overlap",
  "whitespace",
  "competitors",
  "area_of_interest",
] as const;

const fallbackProviders: Provider[] = [
  {
    name: "none",
    category: "demand",
    description: "Run the full analysis without adding an external demand signal.",
    health: { available: true, status: "available" },
  },
  {
    name: "synthetic_demo",
    category: "demand",
    description: "Deterministic synthetic demand fields for demonstration data only.",
    health: { available: true, status: "available" },
  },
  {
    name: "local_spatial",
    category: "demand",
    description: "Spatially join a user-supplied local enrichment layer.",
    health: { available: true, status: "available" },
  },
  {
    name: "census_acs",
    category: "demand",
    description: "U.S. Census ACS demographic context when the public-data service is configured.",
    health: { available: false, status: "not configured" },
  },
  {
    name: "bea_regional",
    category: "optional",
    description: "Regional income, employment, and economic context from BEA.",
    health: { available: false, status: "not configured" },
  },
  {
    name: "hud_usps",
    category: "optional",
    description: "HUD-USPS ZIP crosswalk context for geographic linkage.",
    health: { available: false, status: "not configured" },
  },
  {
    name: "osm_poi",
    category: "optional",
    description: "Nearby OpenStreetMap point-of-interest counts through Overpass.",
    health: { available: false, status: "disabled" },
  },
  {
    name: "openrouteservice",
    category: "optional",
    description: "Optional road-network travel diagnostics from OpenRouteService.",
    health: { available: false, status: "not configured" },
  },
];

const providerLabels: Record<string, string> = {
  none: "No demand enrichment",
  synthetic_demo: "Synthetic demonstration",
  local_spatial: "Local spatial layer",
  census_acs: "U.S. Census ACS",
  bea_regional: "BEA regional economics",
  hud_usps: "HUD-USPS crosswalk",
  osm_poi: "OpenStreetMap POIs",
  openrouteservice: "OpenRouteService",
};

function providerLabel(name: string): string {
  return providerLabels[name] ?? name.replaceAll("_", " ");
}

function providerStatus(provider?: Provider): string {
  return (provider?.health?.status ?? "available").replaceAll("_", " ");
}

function mergeProviders(available: Provider[]): Provider[] {
  const merged = new Map(fallbackProviders.map((provider) => [provider.name, provider]));
  available.forEach((provider) => {
    const fallback = merged.get(provider.name);
    merged.set(provider.name, {
      ...fallback,
      ...provider,
      category: provider.category ?? fallback?.category,
      health: provider.health ?? fallback?.health,
    });
  });
  return Array.from(merged.values());
}

const workflowSteps = [
  ["Upload data", "Inspect file structure"],
  ["Detect & clean", "Validate analysis-ready rows"],
  ["Configure", "Set methods and optional inputs"],
  ["Review results", "Explore evidence and export"],
] as const;

function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

export function validateUploadFile(
  file: Pick<File, "name" | "size">,
  maxUploadMb: number,
): string | null {
  if (!UPLOAD_EXTENSIONS.includes(fileExtension(file.name))) {
    return "Choose a CSV, XLSX, or XLS file.";
  }
  if (file.size === 0) return "The selected file is empty.";
  if (file.size > maxUploadMb * 1024 * 1024) {
    return `The selected file exceeds the ${maxUploadMb} MB upload limit.`;
  }
  return null;
}

function confidenceTone(confidence: number): string {
  if (confidence >= 0.85) return "bg-[#E6F2EE] text-[#176B56]";
  if (confidence >= 0.6) return "bg-[#FBF1DB] text-[#895E12]";
  return "bg-[#F8E7E9] text-[#A63140]";
}

function friendlyStage(stage?: string | null): string {
  if (!stage) return "Preparing analytical workflow";
  return stage
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function normalizeProgress(progress?: number | null): number {
  if (!Number.isFinite(Number(progress))) return 0;
  const numeric = Number(progress);
  return Math.max(0, Math.min(100, numeric <= 1 ? numeric * 100 : numeric));
}

function jobId(job: AnalysisJob): string {
  return String(job.analysis_id ?? job.id ?? "");
}

interface ErrorBannerProps {
  message: string;
  onDismiss?: () => void;
  title?: string;
}

export function ErrorBanner({
  message,
  onDismiss,
  title = "We couldn’t complete that action",
}: ErrorBannerProps) {
  return (
    <div role="alert" className="mb-6 flex gap-3 rounded-lg border border-[#D5606E]/30 bg-[#FBEEF0] p-4">
      <span
        aria-hidden="true"
        className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#B93B4B] text-xs font-bold text-white"
      >
        !
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[#812936]">{title}</p>
        <p className="mt-1 text-xs leading-5 text-[#812936]/80">{message}</p>
      </div>
      {onDismiss ? (
        <button
          type="button"
          aria-label="Dismiss error"
          onClick={onDismiss}
          className="self-start text-lg leading-none text-[#812936]/50 hover:text-[#812936]"
        >
          ×
        </button>
      ) : null}
    </div>
  );
}

interface PreviewTableProps {
  rows: Array<Record<string, unknown>>;
  columns: string[];
  types?: Record<string, string>;
  emptyMessage?: string;
}

function PreviewTable({
  rows,
  columns,
  types = {},
  emptyMessage = "No rows are available to preview.",
}: PreviewTableProps) {
  if (!rows.length) {
    return (
      <div className="grid min-h-40 place-items-center border-t border-black/10 px-5 text-center text-sm text-black/50">
        {emptyMessage}
      </div>
    );
  }
  return (
    <div className="max-h-[360px] overflow-auto border-t border-black/10">
      <table className="min-w-full border-collapse text-left text-xs">
        <thead className="sticky top-0 z-10 bg-[#F7F7F4]">
          <tr>
            <th className="border-b border-r border-black/10 px-3 py-2.5 font-semibold text-black/40">
              #
            </th>
            {columns.map((column) => (
              <th
                key={column}
                className="min-w-36 whitespace-nowrap border-b border-r border-black/10 px-3 py-2.5"
              >
                <span className="block font-semibold text-black/70">{column}</span>
                <span className="mt-0.5 block text-[9px] font-medium uppercase tracking-wide text-black/35">
                  {types[column] ?? "unknown"}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="hover:bg-black/[0.025]">
              <td className="border-b border-r border-black/[0.07] px-3 py-2.5 text-black/35">
                {index + 1}
              </td>
              {columns.map((column) => (
                <td
                  key={column}
                  className="max-w-64 truncate border-b border-r border-black/[0.07] px-3 py-2.5"
                  title={formatCell(row[column])}
                >
                  {formatCell(row[column])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface MappingPanelProps {
  columns: string[];
  mapping: FieldMapping;
  detections: FieldDetection[];
  onChange: (field: SemanticField, column: string | null) => void;
}

export function MappingPanel({
  columns,
  mapping,
  detections,
  onChange,
}: MappingPanelProps) {
  const coreFields: SemanticField[] = [
    "location_id",
    "location_name",
    "latitude",
    "longitude",
    "wkt",
    "weight",
  ];
  const contextFields: SemanticField[] = [
    "address",
    "city",
    "state_region",
    "postal_code",
    "country",
  ];
  const renderField = (field: SemanticField) => {
    const detection = detections.find((item) => item.field === field);
    const confidence = detection?.confidence ?? 0;
    return (
      <label key={field} className="rounded-lg border border-black/10 bg-white p-4">
        <span className="flex items-start justify-between gap-3">
          <span>
            <span className="block text-sm font-semibold">{fieldLabels[field]}</span>
            <span className="mt-1 block text-[11px] leading-4 text-black/45">
              {fieldHints[field]}
            </span>
          </span>
          {detection?.column ? (
            <span
              className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${confidenceTone(
                confidence,
              )}`}
              title={detection.explanation}
            >
              {Math.round(confidence * 100)}%
            </span>
          ) : null}
        </span>
        <select
          name={`mapping-${field}`}
          aria-label={`${fieldLabels[field]} column`}
          value={mapping[field] ?? ""}
          onChange={(event) => onChange(field, event.target.value || null)}
          className="field mt-3"
        >
          <option value="">Not mapped</option>
          {columns.map((column) => (
            <option key={column} value={column}>
              {column}
            </option>
          ))}
        </select>
        <span className="mt-2 block min-h-8 text-[10px] leading-4 text-black/45">
          {detection?.explanation ?? "No reliable automatic match; select a column if available."}
        </span>
      </label>
    );
  };

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Core geographic fields</h3>
            <p className="mt-1 text-xs text-black/50">
              Latitude + longitude or WKT geometry is required. Every suggestion can be changed.
            </p>
          </div>
          <span className="status-pill status-info">Automatic suggestions with confidence scores</span>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {coreFields.map(renderField)}
        </div>
      </section>
      <section>
        <h3 className="mb-3 text-sm font-semibold">Optional business context</h3>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {contextFields.map(renderField)}
        </div>
      </section>
    </div>
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  hint: string;
}

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  suffix,
  hint,
}: NumberFieldProps) {
  return (
    <label>
      <span className="label-text">
        {label}
        <span title={hint} className="info-dot" aria-label={hint}>
          i
        </span>
      </span>
      <span className="relative mt-2 block">
        <input
          className="field pr-12"
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(event) => onChange(event.target.valueAsNumber)}
        />
        {suffix ? (
          <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-xs text-black/40">
            {suffix}
          </span>
        ) : null}
      </span>
      <span className="help-text">{hint}</span>
    </label>
  );
}

interface OptionalFileProps {
  label: string;
  hint: string;
  accept: string;
  file: File | null;
  onChange: (file: File | null) => void;
}

function OptionalFile({ label, hint, accept, file, onChange }: OptionalFileProps) {
  return (
    <label className="block rounded-lg border border-black/10 bg-[#FAFAF8] p-4">
      <span className="text-xs font-semibold">{label}</span>
      <span className="mt-1 block text-[11px] leading-4 text-black/45">{hint}</span>
      {file ? (
        <span className="mt-3 flex items-center justify-between gap-3 rounded-md border border-[#80B19E]/40 bg-[#EDF7F3] px-3 py-2 text-xs">
          <span className="min-w-0 truncate font-medium">{file.name}</span>
          <button
            type="button"
            className="shrink-0 font-semibold text-[#176B56] hover:underline"
            onClick={(event) => {
              event.preventDefault();
              onChange(null);
            }}
          >
            Remove
          </button>
        </span>
      ) : (
        <span className="mt-3 block">
          <span className="btn-secondary inline-flex">Choose file</span>
          <input
            className="sr-only"
            type="file"
            accept={accept}
            onChange={(event) => onChange(event.target.files?.[0] ?? null)}
          />
        </span>
      )}
    </label>
  );
}

function SectionHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="page-title">{title}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-black/58">{description}</p>
      </div>
      {action}
    </div>
  );
}

export default function Workbench() {
  const [workflow, dispatch] = useReducer(workflowReducer, initialWorkflowState);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dataset, setDataset] = useState<DatasetDetail | null>(null);
  const [preview, setPreview] = useState<DatasetPreview | null>(null);
  const [mapping, setMapping] = useState<FieldMapping>(completeMapping());
  const [cleanResult, setCleanResult] = useState<CleanResult | null>(null);
  const [config, setConfig] = useState<AnalysisConfig>(defaultAnalysisConfig);
  const [providers, setProviders] = useState<Provider[]>(fallbackProviders);
  const [files, setFiles] = useState<AnalysisFiles>({});
  const [enrichmentFields, setEnrichmentFields] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [qualityPreview, setQualityPreview] = useState<"valid" | "rejected">("valid");
  const [apiHealth, setApiHealth] = useState<"checking" | "online" | "offline">("checking");
  const [maxUploadMb, setMaxUploadMb] = useState(FALLBACK_MAX_UPLOAD_MB);
  const [analysisId, setAnalysisId] = useState("");
  const [analysisJob, setAnalysisJob] = useState<AnalysisJob | null>(null);
  const [analysisResults, setAnalysisResults] = useState<
    AnalysisResultsEnvelope | AnalysisBundle | null
  >(null);
  const [fetchedLayers, setFetchedLayers] = useState<
    Record<string, GeoJsonFeatureCollection>
  >({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    const loadProviders = () =>
      getProviders()
        .then((available) => {
          if (cancelled || !available.length) return;
          const merged = mergeProviders(available);
          setProviders(merged);
          setConfig((current) => ({
            ...current,
            optionalServices: current.optionalServices.filter(
              (name) =>
                merged.find((provider) => provider.name === name)?.health?.available !== false,
            ),
          }));
        })
        .catch(() => {
          // Provider discovery is supplementary; offline core options remain visible.
        });
    const stopHealthMonitor = monitorHealth((health) => {
      if (cancelled) return;
      setApiHealth(health.online ? "online" : "offline");
      setMaxUploadMb(health.maxUploadMb ?? FALLBACK_MAX_UPLOAD_MB);
      if (health.online) void loadProviders();
    });
    return () => {
      cancelled = true;
      stopHealthMonitor();
    };
  }, []);

  useEffect(() => {
    if (!analysisId || analysisResults) return;
    let cancelled = false;
    let timer: number | undefined;
    let transientFailures = 0;

    const poll = async () => {
      try {
        const job = await getAnalysis(analysisId);
        if (cancelled) return;
        transientFailures = 0;
        setAnalysisJob(job);
        const status = String(job.status ?? "").toLowerCase();
        if (["completed", "complete", "succeeded", "success"].includes(status)) {
          const result = await getAnalysisResults(analysisId);
          const layerEntries = await Promise.all(
            knownLayerNames.map(async (name) => {
              try {
                return [name, await getAnalysisLayer(analysisId, name)] as const;
              } catch (error) {
                if (error instanceof ApiError && error.status === 404) return null;
                return null;
              }
            }),
          );
          if (cancelled) return;
          const loadedLayers: Record<string, GeoJsonFeatureCollection> = {};
          layerEntries.forEach((entry) => {
            if (entry) loadedLayers[entry[0]] = entry[1];
          });
          setFetchedLayers(loadedLayers);
          setAnalysisResults(result);
          dispatch({ type: "analysis_completed" });
          return;
        }
        if (["failed", "error"].includes(status)) {
          dispatch({
            type: "failed",
            fallback: "running",
            message:
              job.error ?? job.error_message ?? job.message ?? "The analysis job failed.",
          });
          return;
        }
        dispatch({ type: "analysis_running" });
        timer = window.setTimeout(poll, 1_250);
      } catch (error) {
        transientFailures += 1;
        if (transientFailures < 3) {
          timer = window.setTimeout(poll, 2_000);
          return;
        }
        if (!cancelled) {
          dispatch({
            type: "failed",
            fallback: "running",
            message: formatApiError(error),
          });
        }
      }
    };
    poll();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [analysisId, analysisResults]);

  const selectFile = (file: File | null): boolean => {
    if (!file) return false;
    const error = validateUploadFile(file, maxUploadMb);
    if (error) {
      dispatch({ type: "failed", message: error, fallback: "idle" });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return false;
    }
    setSelectedFile(file);
    setDataset(null);
    setPreview(null);
    setCleanResult(null);
    dispatch({ type: "file_selected", fileName: file.name });
    return true;
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    selectFile(event.dataTransfer.files?.[0] ?? null);
  };

  const handleUpload = async (file = selectedFile) => {
    if (!file) {
      dispatch({ type: "failed", message: "Choose a location file before uploading." });
      return;
    }
    dispatch({ type: "upload_started" });
    try {
      const uploaded = await uploadDataset(file);
      const nextPreview = await getDatasetPreview(uploaded.id, uploaded.selected_sheet);
      setDataset(uploaded);
      setPreview(nextPreview);
      setMapping(
        Object.values(uploaded.mapping ?? {}).some(Boolean)
          ? completeMapping(uploaded.mapping)
          : mappingFromDetections(nextPreview.detections),
      );
      setApiHealth("online");
      dispatch({ type: "upload_succeeded" });
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) {
        setApiHealth("offline");
        setMaxUploadMb(FALLBACK_MAX_UPLOAD_MB);
      }
      dispatch({ type: "failed", fallback: "idle", message: formatApiError(error) });
    }
  };

  const handleDemoUpload = async () => {
    setDemoLoading(true);
    dispatch({ type: "clear_error" });
    try {
      const response = await fetch("/demo/stores_messy.csv", { cache: "no-store" });
      if (!response.ok) throw new Error("Demo asset unavailable");
      const file = new File([await response.blob()], "stores_messy.csv", {
        type: "text/csv",
      });
      if (selectFile(file)) await handleUpload(file);
    } catch {
      dispatch({
        type: "failed",
        fallback: "idle",
        message:
          "The bundled demo file could not be loaded. Check the web build and try again.",
      });
    } finally {
      setDemoLoading(false);
    }
  };

  const changeSheet = async (sheet: string) => {
    if (!dataset) return;
    setPreviewLoading(true);
    dispatch({ type: "clear_error" });
    try {
      const nextPreview = await getDatasetPreview(dataset.id, sheet);
      setPreview(nextPreview);
      setDataset((current) => (current ? { ...current, selected_sheet: sheet } : current));
      setMapping(mappingFromDetections(nextPreview.detections));
    } catch (error) {
      dispatch({ type: "failed", message: formatApiError(error) });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleClean = async () => {
    if (!dataset || !preview) return;
    const errors = validateMapping(mapping);
    if (errors.length) {
      dispatch({ type: "failed", message: errors.join(" ") });
      return;
    }
    dispatch({ type: "cleaning_started" });
    try {
      await saveFieldMapping(dataset.id, mapping, preview.sheet);
      const cleaned = await cleanDataset(dataset.id, mapping, preview.sheet);
      setCleanResult(cleaned);
      if (mapping.weight) {
        setConfig((current) => ({ ...current, weightField: "weight" }));
      }
      dispatch({ type: "cleaning_succeeded" });
    } catch (error) {
      dispatch({ type: "failed", fallback: "mapping", message: formatApiError(error) });
    }
  };

  const handleRunAnalysis = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!dataset || !cleanResult) return;
    const errors = validateAnalysisConfig(config, cleanResult.quality.valid_rows);
    if (config.provider === "local_spatial" && !files.enrichment) {
      errors.push("Upload a local enrichment layer for the Local spatial provider.");
    }
    if (!cleanResult.quality.valid_rows) {
      errors.push("At least one valid cleaned row is required before analysis.");
    }
    if (errors.length) {
      dispatch({ type: "failed", message: errors.join(" "), fallback: "configuring" });
      return;
    }
    setAnalysisResults(null);
    setFetchedLayers({});
    setAnalysisJob(null);
    dispatch({ type: "analysis_submitted" });
    try {
      const job = await createAnalysis(dataset.id, config, files);
      const id = jobId(job);
      if (!id) throw new Error("The API did not return an analysis ID.");
      setAnalysisJob(job);
      setAnalysisId(id);
    } catch (error) {
      dispatch({ type: "failed", fallback: "configuring", message: formatApiError(error) });
    }
  };

  const setEnrichmentFile = (file: File | null) => {
    setFiles((current) => ({ ...current, enrichment: file }));
    setEnrichmentFields([]);
    setConfig((current) => ({ ...current, retainedEnrichmentFields: [] }));
    if (!file || ![".geojson", ".json"].includes(fileExtension(file.name))) return;
    file
      .text()
      .then((text) => {
        const parsed = JSON.parse(text) as {
          features?: Array<{ properties?: Record<string, unknown> | null }>;
        };
        const fields = Array.from(
          new Set(
            (parsed.features ?? [])
              .slice(0, 20)
              .flatMap((feature) => Object.keys(feature.properties ?? {})),
          ),
        );
        setEnrichmentFields(fields);
        setConfig((current) => {
          const demandField = fields.includes(current.demandField)
            ? current.demandField
            : (fields[0] ?? current.demandField);
          return {
            ...current,
            demandField,
            retainedEnrichmentFields: demandField ? [demandField] : [],
          };
        });
      })
      .catch(() => {
        // The backend remains the trust-boundary validator for malformed GeoJSON.
      });
  };

  const reset = () => {
    dispatch({ type: "reset" });
    setSelectedFile(null);
    setDataset(null);
    setPreview(null);
    setMapping(completeMapping());
    setCleanResult(null);
    setConfig(defaultAnalysisConfig);
    setFiles({});
    setEnrichmentFields([]);
    setAnalysisId("");
    setAnalysisJob(null);
    setAnalysisResults(null);
    setFetchedLayers({});
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const activeStep = workflow.step;
  const uploadReady = workflow.phase === "preview" && dataset && preview;
  const mappingErrors = validateMapping(mapping);
  const configErrors = validateAnalysisConfig(
    config,
    cleanResult?.quality.valid_rows ?? 0,
  );
  const demandProviders = providers.filter(
    (provider) =>
      provider.category === "demand" &&
      (demandProviderNames as readonly string[]).includes(provider.name),
  );
  const optionalProviders = optionalServiceNames
    .map((name) => providers.find((provider) => provider.name === name))
    .filter((provider): provider is Provider => Boolean(provider));
  const selectedProvider =
    demandProviders.find((provider) => provider.name === config.provider) ?? demandProviders[0];
  const providerUnavailable = selectedProvider?.health?.available === false;
  const unavailableOptionalServices = config.optionalServices.filter(
    (name) =>
      optionalProviders.find((provider) => provider.name === name)?.health?.available === false,
  );

  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-50 flex h-16 items-center justify-between border-b border-black/10 bg-white/95 px-5 backdrop-blur lg:px-9">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-4"
          aria-label="Return to GeoSpatial Capabilities overview"
        >
          <img src="/geospatial-mark.svg" alt="" className="h-8 w-8 shrink-0" />
          <span className="h-6 w-px bg-black/15" />
          <div className="min-w-0">
            <span className="block truncate text-sm font-semibold tracking-tight">GeoSpatial Capabilities</span>
            <span className="hidden text-[10px] uppercase tracking-[0.12em] text-black/40 sm:block">
              Location intelligence workbench
            </span>
          </div>
        </Link>
        <div className="flex items-center gap-3">
          <span
            className={`hidden items-center gap-2 rounded-full border px-2.5 py-1 text-[10px] font-semibold sm:flex ${
              apiHealth === "online"
                ? "border-[#7FB6A1]/30 bg-[#EDF7F3] text-[#176B56]"
                : apiHealth === "offline"
                  ? "border-[#D5606E]/30 bg-[#FBEEF0] text-[#983343]"
                  : "border-black/10 bg-black/[0.03] text-black/45"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                apiHealth === "online"
                  ? "bg-[#24906F]"
                  : apiHealth === "offline"
                    ? "bg-[#C13D50]"
                    : "animate-pulse bg-black/30"
              }`}
            />
            {apiHealth === "online"
              ? "API connected"
              : apiHealth === "offline"
                ? "API unavailable"
                : "Checking API"}
          </span>
          <Link href="/" className="btn-quiet hidden sm:inline-flex">
            Overview
          </Link>
          <Link href="/analysis-library" className="btn-quiet hidden lg:inline-flex">
            Analysis library
          </Link>
          <Link href="/data-catalog" className="btn-quiet hidden md:inline-flex">
            Data catalog
          </Link>
          {dataset ? (
            <button type="button" className="btn-quiet" onClick={reset}>
              Start over
            </button>
          ) : (
            <span className="rounded-full border border-black/10 px-3 py-1 text-[10px] font-semibold text-black/45">
              Analysis workbench
            </span>
          )}
        </div>
      </header>

      <div className="mx-auto grid max-w-[1600px] gap-7 px-5 py-7 lg:grid-cols-[224px_minmax(0,1fr)] lg:px-9 lg:py-10">
        <aside>
          <p className="mb-4 hidden text-[10px] font-bold uppercase tracking-[0.16em] text-black/40 lg:block">
            Analysis workflow
          </p>
          <nav aria-label="Analysis workflow">
            <ol className="grid grid-cols-4 gap-1 lg:grid-cols-1 lg:gap-1.5">
            {workflowSteps.map(([title, detail], index) => {
              const number = (index + 1) as 1 | 2 | 3 | 4;
              const current = number === activeStep;
              const complete = number < activeStep;
              return (
                <li
                  key={title}
                  className={`relative flex min-w-0 items-start gap-3 rounded-lg px-2 py-2.5 lg:px-3 ${
                    current ? "bg-white shadow-sm ring-1 ring-black/[0.06]" : ""
                  }`}
                >
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[10px] font-bold ${
                      complete
                        ? "bg-[#DDEFE8] text-[#176B56]"
                        : current
                          ? "bg-ink text-white"
                          : "border border-black/15 text-black/35"
                    }`}
                  >
                    {complete ? "✓" : String(number).padStart(2, "0")}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={`block truncate text-[11px] font-semibold lg:text-sm ${
                        current || complete ? "text-black" : "text-black/35"
                      }`}
                    >
                      {title}
                    </span>
                    <span className="mt-0.5 hidden text-[11px] leading-4 text-black/40 lg:block">
                      {detail}
                    </span>
                  </span>
                </li>
              );
            })}
            </ol>
          </nav>
          <div className="mt-6 hidden rounded-lg border border-black/10 bg-white p-4 lg:block">
            <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-black/40">
              Working assumptions
            </p>
            <p className="mt-2 text-[11px] leading-5 text-black/55">
              Optimized for a compact market and up to 10,000 point locations. All distance
              outputs use a locally appropriate projected CRS.
            </p>
          </div>
        </aside>

        <main className="min-w-0">
          {workflow.error ? (
            <ErrorBanner
              message={workflow.error}
              onDismiss={() => dispatch({ type: "clear_error" })}
            />
          ) : null}

          {activeStep === 1 ? (
            <section>
              <SectionHeader
                eyebrow="Step 1 of 4 · Upload"
                title="Start with your location data"
                description="Add a CSV or Excel workbook to inspect its structure before any data is changed. Files remain local to this GeoSpatial Capabilities environment."
              />

              {!uploadReady ? (
                <div className="panel max-w-5xl overflow-hidden">
                  <div
                    onDragEnter={(event) => {
                      event.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDragLeave={(event) => {
                      if (event.currentTarget === event.target) setIsDragging(false);
                    }}
                    onDrop={handleDrop}
                    className={`m-5 rounded-lg border border-dashed px-6 py-14 text-center transition sm:m-7 sm:py-20 ${
                      isDragging
                        ? "border-primary bg-[#F0F3FC]"
                        : selectedFile
                          ? "border-[#68A990] bg-[#F4FAF7]"
                          : "border-black/20 bg-[#FAFAF8] hover:border-primary/50"
                    }`}
                  >
                    <div
                      className={`mx-auto mb-5 grid h-12 w-12 place-items-center rounded-full ${
                        selectedFile ? "bg-[#DCEFE7] text-[#176B56]" : "bg-primary/10 text-primary"
                      }`}
                    >
                      {selectedFile ? (
                        <span className="text-lg font-bold">✓</span>
                      ) : (
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          className="h-5 w-5 fill-none stroke-current stroke-2"
                        >
                          <path d="M12 16V4m0 0L8 8m4-4 4 4M5 15v4h14v-4" />
                        </svg>
                      )}
                    </div>
                    {selectedFile ? (
                      <>
                        <h2 className="text-base font-semibold">{selectedFile.name}</h2>
                        <p className="mt-2 text-sm text-black/50">
                          {formatBytes(selectedFile.size)} · Ready to inspect
                        </p>
                      </>
                    ) : (
                      <>
                        <h2 className="text-lg font-semibold">Drop a dataset here</h2>
                        <p className="mt-2 text-sm text-black/50">
                          CSV, XLSX, or XLS · maximum {maxUploadMb} MB
                        </p>
                      </>
                    )}
                    <div className="mt-6 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        className="btn-secondary bg-white"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={workflow.phase === "uploading"}
                      >
                        {selectedFile ? "Choose another file" : "Choose file"}
                      </button>
                      {!selectedFile ? (
                        <button
                          type="button"
                          className="btn-secondary bg-white"
                          onClick={handleDemoUpload}
                          disabled={demoLoading || workflow.phase === "uploading"}
                        >
                          {demoLoading ? (
                            <>
                              <span className="spinner" />
                              Loading demo…
                            </>
                          ) : (
                            "Use bundled demo data"
                          )}
                        </button>
                      ) : null}
                      {selectedFile ? (
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => void handleUpload()}
                          disabled={workflow.phase === "uploading"}
                        >
                          {workflow.phase === "uploading" ? (
                            <>
                              <span className="spinner spinner-light" />
                              Uploading & inspecting…
                            </>
                          ) : (
                            <>
                              Upload & inspect
                              <span aria-hidden="true">→</span>
                            </>
                          )}
                        </button>
                      ) : null}
                    </div>
                    {!selectedFile ? (
                      <p className="mt-3 text-[10px] font-medium text-black/40">
                        Fictional U.S. retail network · demonstration only
                      </p>
                    ) : null}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      className="sr-only"
                      onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
                    />
                  </div>
                  <div className="grid gap-4 border-t border-black/10 bg-[#FAFAF8] px-5 py-4 text-[11px] text-black/50 sm:grid-cols-3 sm:px-7">
                    <span>
                      <b className="block text-black/70">Coordinates</b>
                      Latitude / longitude or WKT points
                    </span>
                    <span>
                      <b className="block text-black/70">Safe handling</b>
                      Uploaded content is parsed, never executed
                    </span>
                    <span>
                      <b className="block text-black/70">Address-only files</b>
                      Require a configured geocoding provider
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <section className="panel overflow-hidden">
                    <div className="flex flex-col justify-between gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-6">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#EAF0FC] text-xs font-bold text-primary">
                          {dataset.file_extension.replace(".", "").toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <h2 className="truncate text-sm font-semibold">{dataset.original_filename}</h2>
                          <p className="mt-1 text-xs text-black/45">
                            {formatBytes(dataset.size_bytes)} · {preview.row_count.toLocaleString()} rows ·{" "}
                            {preview.column_count} columns
                          </p>
                        </div>
                      </div>
                      {dataset.sheets.length > 1 ? (
                        <label className="flex items-center gap-2 text-xs font-semibold">
                          Worksheet
                          <select
                            className="field min-w-44"
                            value={preview.sheet ?? ""}
                            onChange={(event) => changeSheet(event.target.value)}
                            disabled={previewLoading}
                          >
                            {dataset.sheets.map((sheet) => (
                              <option key={sheet} value={sheet}>
                                {sheet}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : (
                        <span className="status-pill status-success">File parsed successfully</span>
                      )}
                    </div>
                    <div className="grid border-y border-black/10 bg-[#FAFAF8] sm:grid-cols-3">
                      {[
                        ["Rows detected", preview.row_count.toLocaleString()],
                        ["Columns detected", String(preview.column_count)],
                        ["Fingerprint", dataset.fingerprint.slice(0, 12)],
                      ].map(([label, value]) => (
                        <div key={label} className="border-b border-black/10 px-5 py-4 last:border-0 sm:border-b-0 sm:border-r">
                          <p className="text-[10px] font-bold uppercase tracking-[0.11em] text-black/40">
                            {label}
                          </p>
                          <p className="mt-1 text-sm font-semibold">{value}</p>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-3 px-5 py-3">
                      <div>
                        <h3 className="text-xs font-semibold">Data preview</h3>
                        <p className="mt-0.5 text-[10px] text-black/40">
                          First {preview.rows.length} rows · inferred types shown under each field
                        </p>
                      </div>
                      {previewLoading ? <span className="spinner" /> : null}
                    </div>
                    <PreviewTable
                      rows={preview.rows}
                      columns={preview.columns}
                      types={preview.inferred_types}
                    />
                  </section>

                  {preview.data_quality_issues.length ? (
                    <section className="rounded-lg border border-[#D7A44A]/35 bg-[#FCF8EE] p-4">
                      <div className="flex gap-3">
                        <span className="font-bold text-[#A56A12]">!</span>
                        <div>
                          <h3 className="text-sm font-semibold">Early quality signals</h3>
                          <ul className="mt-2 space-y-1 text-xs leading-5 text-black/60">
                            {preview.data_quality_issues.map((issue) => (
                              <li key={issue}>• {issue}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </section>
                  ) : (
                    <section className="rounded-lg border border-[#7FB6A1]/30 bg-[#EDF7F3] p-4 text-sm text-[#176B56]">
                      No immediate structural issues were detected in the preview.
                    </section>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => dispatch({ type: "mapping_started" })}
                    >
                      Review detected fields
                      <span aria-hidden="true">→</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          ) : null}

          {activeStep === 2 && dataset && preview ? (
            <section>
              {workflow.phase !== "quality" || !cleanResult ? (
                <>
                  <SectionHeader
                    eyebrow="Step 2 of 4 · Detect & clean"
                    title="Confirm how fields should be used"
                    description="GeoSpatial Capabilities combined field names, data types, coordinate ranges, valid-value shares, and latitude and longitude pairing. Correct any suggestion before cleaning."
                    action={
                      <button
                        type="button"
                        className="btn-quiet"
                        onClick={() => dispatch({ type: "upload_succeeded" })}
                      >
                        ← Back to preview
                      </button>
                    }
                  />
                  <MappingPanel
                    columns={preview.columns}
                    mapping={mapping}
                    detections={preview.detections}
                    onChange={(field, column) =>
                      setMapping((current) => ({ ...current, [field]: column }))
                    }
                  />
                  {mappingErrors.length ? (
                    <div className="mt-5 rounded-lg border border-[#D7A44A]/35 bg-[#FCF8EE] px-4 py-3 text-xs leading-5 text-black/65">
                      <b>Mapping needed:</b> {mappingErrors.join(" ")}
                    </div>
                  ) : (
                    <div className="mt-5 flex items-center gap-2 text-xs font-medium text-[#176B56]">
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-[#DDEFE8]">✓</span>
                      Geographic mapping is ready for validation.
                    </div>
                  )}
                  <div className="mt-6 flex justify-end">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={handleClean}
                      disabled={workflow.phase === "cleaning" || mappingErrors.length > 0}
                    >
                      {workflow.phase === "cleaning" ? (
                        <>
                          <span className="spinner spinner-light" />
                          Cleaning & validating…
                        </>
                      ) : (
                        <>
                          Clean and validate data
                          <span aria-hidden="true">→</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <SectionHeader
                    eyebrow="Step 2 of 4 · Quality report"
                    title="Data is ready for analysis"
                    description="Every source row is accounted for. Valid records will move into the analysis; rejected records remain available for correction and download."
                    action={<span className="status-pill status-success">Cleaning complete</span>}
                  />
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                      ["Total rows", cleanResult.quality.total_rows, "All non-blank source rows"],
                      ["Valid rows", cleanResult.quality.valid_rows, "Included in analysis"],
                      ["Rejected rows", cleanResult.quality.rejected_rows, "Retained for review"],
                      [
                        "Corrections applied",
                        cleanResult.quality.corrections_applied.length,
                        "Documented transformations",
                      ],
                    ].map(([label, value, note], index) => (
                      <article key={String(label)} className="panel relative overflow-hidden p-5">
                        <span
                          className={`absolute inset-x-0 top-0 h-0.5 ${
                            index === 2 ? "bg-[#D7A44A]" : "bg-primary"
                          }`}
                        />
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-black/40">
                          {label}
                        </p>
                        <p className="mt-3 text-3xl font-semibold tracking-[-0.04em] tabular-nums">
                          {String(value)}
                        </p>
                        <p className="mt-2 text-[11px] text-black/45">{note}</p>
                      </article>
                    ))}
                  </div>

                  <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
                    <section className="panel overflow-hidden">
                      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <div>
                          <h2 className="text-sm font-semibold">Cleaned data preview</h2>
                          <p className="mt-1 text-[11px] text-black/45">
                            Original values are retained where corrections were useful.
                          </p>
                        </div>
                        <div className="rounded-md bg-black/[0.04] p-1">
                          {(["valid", "rejected"] as const).map((option) => (
                            <button
                              key={option}
                              type="button"
                              onClick={() => setQualityPreview(option)}
                              className={`rounded px-3 py-1.5 text-[11px] font-semibold capitalize ${
                                qualityPreview === option
                                  ? "bg-white text-black shadow-sm"
                                  : "text-black/45"
                              }`}
                            >
                              {option} (
                              {option === "valid"
                                ? cleanResult.quality.valid_rows
                                : cleanResult.quality.rejected_rows}
                              )
                            </button>
                          ))}
                        </div>
                      </div>
                      <PreviewTable
                        rows={
                          qualityPreview === "valid"
                            ? cleanResult.valid_preview
                            : cleanResult.rejected_preview
                        }
                        columns={Array.from(
                          new Set(
                            (qualityPreview === "valid"
                              ? cleanResult.valid_preview
                              : cleanResult.rejected_preview
                            ).flatMap((row) => Object.keys(row)),
                          ),
                        ).slice(0, 14)}
                        emptyMessage={
                          qualityPreview === "valid"
                            ? "No valid rows are available."
                            : "No rows were rejected."
                        }
                      />
                    </section>

                    <aside className="space-y-4">
                      <section className="panel p-5">
                        <h2 className="text-sm font-semibold">Quality diagnostics</h2>
                        <dl className="mt-3 divide-y divide-black/[0.07]">
                          {[
                            ["Missing coordinates", cleanResult.quality.missing_coordinates],
                            ["Invalid coordinates", cleanResult.quality.invalid_coordinates],
                            ["Duplicate IDs", cleanResult.quality.duplicate_ids],
                            ["Duplicate coordinates", cleanResult.quality.duplicate_coordinates],
                            ["Blank rows removed", cleanResult.quality.blank_rows_removed],
                          ].map(([label, value]) => (
                            <div key={String(label)} className="flex justify-between gap-3 py-2.5 text-xs">
                              <dt className="text-black/55">{label}</dt>
                              <dd className="font-semibold tabular-nums">{String(value)}</dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                      {cleanResult.quality.corrections_applied.length ||
                      cleanResult.quality.warnings.length ? (
                        <section className="rounded-lg border border-[#D7A44A]/30 bg-[#FCF8EE] p-4">
                          <h3 className="text-xs font-semibold">Corrections & warnings</h3>
                          <ul className="mt-2 space-y-1.5 text-[11px] leading-4 text-black/60">
                            {[
                              ...cleanResult.quality.corrections_applied,
                              ...cleanResult.quality.warnings,
                            ].map((item) => (
                              <li key={item}>• {item}</li>
                            ))}
                          </ul>
                        </section>
                      ) : null}
                      <div className="flex flex-col gap-2">
                        {cleanResult.artifacts.cleaned_csv ? (
                          <a
                            href={downloadUrl(cleanResult.artifacts.cleaned_csv)}
                            className="btn-secondary justify-center"
                          >
                            Download cleaned CSV
                          </a>
                        ) : null}
                        {cleanResult.artifacts.rejected_csv &&
                        cleanResult.quality.rejected_rows > 0 ? (
                          <a
                            href={downloadUrl(cleanResult.artifacts.rejected_csv)}
                            className="btn-secondary justify-center"
                          >
                            Download rejected rows
                          </a>
                        ) : null}
                      </div>
                    </aside>
                  </div>
                  <div className="mt-6 flex justify-end">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => dispatch({ type: "configuration_started" })}
                      disabled={!cleanResult.quality.valid_rows}
                    >
                      Configure analysis
                      <span aria-hidden="true">→</span>
                    </button>
                  </div>
                </>
              )}
            </section>
          ) : null}

          {activeStep === 3 && dataset && cleanResult ? (
            <section>
              <SectionHeader
                eyebrow="Step 3 of 4 · Configure"
                title="Set the analytical lens"
                description="Defaults are calibrated for a compact metropolitan network. Adjust them when the client question or market scale calls for a different screening lens."
                action={
                  <button
                    type="button"
                    className="btn-quiet"
                    onClick={() => dispatch({ type: "cleaning_succeeded" })}
                  >
                    ← Back to quality
                  </button>
                }
              />
              <form onSubmit={handleRunAnalysis} className="space-y-5">
                <section className="panel p-5 sm:p-6">
                  <div className="mb-5">
                    <p className="eyebrow">Footprint & clustering</p>
                    <h2 className="mt-1 text-base font-semibold">Core geographic parameters</h2>
                  </div>
                  <div className="grid gap-x-5 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
                    <NumberField
                      label="Analysis radius"
                      value={config.radiusKm}
                      onChange={(value) => setConfig((current) => ({ ...current, radiusKm: value }))}
                      min={0.1}
                      max={100}
                      step={0.1}
                      suffix="km"
                      hint="Straight-line radius used for location catchments and overlap."
                    />
                    <NumberField
                      label="DBSCAN distance"
                      value={config.clusterDistanceKm}
                      onChange={(value) =>
                        setConfig((current) => ({ ...current, clusterDistanceKm: value }))
                      }
                      min={0.05}
                      max={100}
                      step={0.05}
                      suffix="km"
                      hint="Maximum haversine distance for points in the same proximity cluster."
                    />
                    <NumberField
                      label="Minimum cluster points"
                      value={config.minClusterPoints}
                      onChange={(value) =>
                        setConfig((current) => ({ ...current, minClusterPoints: value }))
                      }
                      min={2}
                      max={100}
                      step={1}
                      hint="Locations below this density are labeled as geographic outliers."
                    />
                    <NumberField
                      label="Medium-risk threshold"
                      value={config.mediumRiskThreshold}
                      onChange={(value) =>
                        setConfig((current) => ({ ...current, mediumRiskThreshold: value }))
                      }
                      min={0}
                      max={99}
                      step={1}
                      suffix="/100"
                      hint="Risk scores at or above this value screen as Medium."
                    />
                    <NumberField
                      label="High-risk threshold"
                      value={config.highRiskThreshold}
                      onChange={(value) =>
                        setConfig((current) => ({ ...current, highRiskThreshold: value }))
                      }
                      min={1}
                      max={100}
                      step={1}
                      suffix="/100"
                      hint="Risk scores at or above this value screen as High."
                    />
                    <label>
                      <span className="label-text">
                        Optional weight / demand field
                        <span
                          className="info-dot"
                          title="Adds business context without implying causal sales impact."
                        >
                          i
                        </span>
                      </span>
                      <select
                        className="field mt-2"
                        value={config.weightField}
                        onChange={(event) =>
                          setConfig((current) => ({
                            ...current,
                            weightField: event.target.value,
                          }))
                        }
                      >
                        <option value="">No weight field</option>
                        {mapping.weight ? (
                          <option value="weight">Mapped field · {mapping.weight}</option>
                        ) : null}
                      </select>
                      <span className="help-text">
                        Revenue, visits, customers, capacity, or another context measure.
                      </span>
                    </label>
                  </div>
                </section>

                <section className="panel p-5 sm:p-6">
                  <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
                    <div>
                      <p className="eyebrow">White-space screen</p>
                      <h2 className="mt-1 text-base font-semibold">Grid and scoring weights</h2>
                      <p className="mt-2 max-w-lg text-xs leading-5 text-black/50">
                        Components are normalized from 0 to 1. Unavailable optional components are
                        automatically redistributed proportionally.
                      </p>
                      <div className="mt-5 grid gap-5 sm:grid-cols-2">
                        <NumberField
                          label="Hex grid size"
                          value={config.gridSizeKm}
                          onChange={(value) =>
                            setConfig((current) => ({ ...current, gridSizeKm: value }))
                          }
                          min={0.1}
                          max={50}
                          step={0.1}
                          suffix="km"
                          hint="Side length of each white-space hexagon."
                        />
                        <div className="rounded-lg border border-black/10 bg-[#FAFAF8] p-4 text-xs">
                          <p className="font-semibold">Score interpretation</p>
                          <p className="mt-2 leading-5 text-black/55">
                            Without demand enrichment, results are labeled a structural coverage-gap
                            score, not a market-demand score.
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="grid gap-5 sm:grid-cols-3">
                      <NumberField
                        label="Distance gap"
                        value={config.distanceGapWeight}
                        onChange={(value) =>
                          setConfig((current) => ({ ...current, distanceGapWeight: value }))
                        }
                        min={0}
                        max={1}
                        step={0.05}
                        hint="Rewards cells farther from the existing network."
                      />
                      <NumberField
                        label="Demand signal"
                        value={config.demandSignalWeight}
                        onChange={(value) =>
                          setConfig((current) => ({ ...current, demandSignalWeight: value }))
                        }
                        min={0}
                        max={1}
                        step={0.05}
                        hint="Rewards cells with stronger available demand measures."
                      />
                      <NumberField
                        label="Competitor pressure"
                        value={config.competitorPressureWeight}
                        onChange={(value) =>
                          setConfig((current) => ({ ...current, competitorPressureWeight: value }))
                        }
                        min={0}
                        max={1}
                        step={0.05}
                        hint="Penalizes cells with more nearby competitors."
                      />
                    </div>
                  </div>
                </section>

                <section className="panel p-5 sm:p-6">
                  <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
                    <div>
                      <p className="eyebrow">Optional enrichment</p>
                      <h2 className="mt-1 text-base font-semibold">Demand context provider</h2>
                      <label className="mt-5 block">
                        <span className="label-text">Provider</span>
                        <select
                          className="field mt-2"
                          value={config.provider}
                          onChange={(event) =>
                            setConfig((current) => ({ ...current, provider: event.target.value }))
                          }
                        >
                          {demandProviders.map((provider) => (
                            <option
                              key={provider.name}
                              value={provider.name}
                              disabled={provider.health?.available === false}
                            >
                              {providerLabel(provider.name)}
                              {provider.health?.available === false ? ": unavailable" : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div
                        className={`mt-3 rounded-lg border p-4 ${
                          providerUnavailable
                            ? "border-[#D5606E]/25 bg-[#FBEEF0]"
                            : "border-black/10 bg-[#FAFAF8]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-xs font-semibold">
                            {providerLabel(selectedProvider?.name ?? config.provider)}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                              providerUnavailable
                                ? "bg-[#F8E7E9] text-[#A63140]"
                                : "bg-[#E6F2EE] text-[#176B56]"
                            }`}
                          >
                            {providerStatus(selectedProvider)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-5 text-black/55">
                          {selectedProvider?.description}
                        </p>
                        {config.provider === "synthetic_demo" ? (
                          <p className="mt-2 text-[10px] font-bold uppercase tracking-wide text-[#A45D19]">
                            Synthetic demonstration values · not for business decisions
                          </p>
                        ) : null}
                      </div>
                      {config.provider === "local_spatial" ? (
                        <div className="mt-4">
                          <label className="block">
                            <span className="label-text">Demand field to retain</span>
                            <input
                              className="field mt-2"
                              list="enrichment-field-options"
                              value={config.demandField}
                              onChange={(event) => {
                                const demandField = event.target.value;
                                setConfig((current) => ({
                                  ...current,
                                  demandField,
                                  retainedEnrichmentFields: demandField
                                    ? Array.from(
                                        new Set([
                                          ...current.retainedEnrichmentFields,
                                          demandField,
                                        ]),
                                      )
                                    : current.retainedEnrichmentFields,
                                }));
                              }}
                              placeholder="demand_index"
                            />
                            <datalist id="enrichment-field-options">
                              {enrichmentFields.map((field) => (
                                <option key={field} value={field} />
                              ))}
                            </datalist>
                            <span className="help-text">
                              {enrichmentFields.length
                                ? `${enrichmentFields.length} properties detected in the uploaded layer.`
                                : "Upload a GeoJSON layer to detect its available properties."}
                            </span>
                          </label>
                          {enrichmentFields.length ? (
                            <fieldset className="mt-3 rounded-md border border-black/10 bg-white p-3">
                              <legend className="px-1 text-[11px] font-semibold">
                                Properties to retain
                              </legend>
                              <p
                                id="retained-enrichment-help"
                                className="mb-2 text-[10px] leading-4 text-black/45"
                              >
                                The demand field is required; select any additional fields needed
                                in the output.
                              </p>
                              <div className="grid max-h-32 gap-1.5 overflow-y-auto sm:grid-cols-2">
                                {enrichmentFields.map((field) => {
                                  const isDemandField = field === config.demandField;
                                  const checked =
                                    isDemandField ||
                                    config.retainedEnrichmentFields.includes(field);
                                  return (
                                    <label
                                      key={field}
                                      className="flex min-w-0 items-center gap-2 rounded px-2 py-1.5 text-[11px] hover:bg-black/[0.03]"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={isDemandField}
                                        aria-describedby="retained-enrichment-help"
                                        onChange={(event) =>
                                          setConfig((current) => ({
                                            ...current,
                                            retainedEnrichmentFields: event.target.checked
                                              ? Array.from(
                                                  new Set([
                                                    ...current.retainedEnrichmentFields,
                                                    field,
                                                  ]),
                                                )
                                              : current.retainedEnrichmentFields.filter(
                                                  (selected) => selected !== field,
                                                ),
                                          }))
                                        }
                                        className="h-3.5 w-3.5 shrink-0 accent-primary"
                                      />
                                      <span className="min-w-0 truncate" title={field}>
                                        {field}
                                      </span>
                                      {isDemandField ? (
                                        <span className="ml-auto shrink-0 text-[9px] font-bold uppercase tracking-wide text-primary">
                                          Demand
                                        </span>
                                      ) : null}
                                    </label>
                                  );
                                })}
                              </div>
                            </fieldset>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <div>
                      <p className="eyebrow">Optional geographic inputs</p>
                      <div
                        className={`mt-4 grid gap-3 ${
                          config.provider === "local_spatial"
                            ? "md:grid-cols-3"
                            : "md:grid-cols-2"
                        }`}
                      >
                        <OptionalFile
                          label="Competitor locations"
                          hint="CSV or Excel point locations"
                          accept=".csv,.xlsx,.xls"
                          file={files.competitor ?? null}
                          onChange={(file) => setFiles((current) => ({ ...current, competitor: file }))}
                        />
                        <OptionalFile
                          label="Area boundary"
                          hint="GeoJSON market or study area"
                          accept=".geojson,.json,application/geo+json"
                          file={files.boundary ?? null}
                          onChange={(file) => setFiles((current) => ({ ...current, boundary: file }))}
                        />
                        {config.provider === "local_spatial" ? (
                          <OptionalFile
                            label="Enrichment layer"
                            hint="Local GeoJSON demand attributes"
                            accept=".geojson,.json,application/geo+json"
                            file={files.enrichment ?? null}
                            onChange={setEnrichmentFile}
                          />
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <fieldset className="mt-6 border-t border-black/10 pt-5">
                    <legend className="px-1 text-sm font-semibold">
                      Optional supporting services
                    </legend>
                    <p className="mt-1 max-w-3xl text-[11px] leading-5 text-black/50">
                      Add supporting public-data or routing signals when configured. Core analysis
                      remains available without them.
                    </p>
                    <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                      {optionalProviders.map((provider) => {
                        const available = provider.health?.available !== false;
                        const checked = config.optionalServices.includes(provider.name);
                        return (
                          <label
                            key={provider.name}
                            title={provider.health?.detail ?? undefined}
                            className={`rounded-lg border p-3 ${
                              available
                                ? "cursor-pointer border-black/10 bg-white hover:border-primary/30"
                                : "cursor-not-allowed border-black/[0.07] bg-black/[0.025] text-black/45"
                            }`}
                          >
                            <span className="flex items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!available}
                                onChange={(event) =>
                                  setConfig((current) => ({
                                    ...current,
                                    optionalServices: event.target.checked
                                      ? Array.from(
                                          new Set([
                                            ...current.optionalServices,
                                            provider.name,
                                          ]),
                                        )
                                      : current.optionalServices.filter(
                                          (service) => service !== provider.name,
                                        ),
                                  }))
                                }
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-primary"
                              />
                              <span className="min-w-0">
                                <span className="flex flex-wrap items-center justify-between gap-1">
                                  <span className="text-[11px] font-semibold">
                                    {providerLabel(provider.name)}
                                  </span>
                                  <span
                                    className={`text-[8px] font-bold uppercase tracking-wide ${
                                      available ? "text-[#176B56]" : "text-[#983343]"
                                    }`}
                                  >
                                    {providerStatus(provider)}
                                  </span>
                                </span>
                                <span className="mt-1 block text-[10px] leading-4 text-black/50">
                                  {provider.description}
                                </span>
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                </section>

                {cleanResult.quality.valid_rows > 10_000 ? (
                  <label className="flex cursor-pointer gap-3 rounded-lg border border-[#D7A44A]/40 bg-[#FCF8EE] p-4">
                    <input
                      type="checkbox"
                      checked={config.confirmLargeDataset}
                      onChange={(event) =>
                        setConfig((current) => ({
                          ...current,
                          confirmLargeDataset: event.target.checked,
                        }))
                      }
                      required
                      className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                    />
                    <span>
                      <span className="block text-sm font-semibold">
                        Confirm large-dataset analysis
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-black/60">
                        This analysis contains{" "}
                        {cleanResult.quality.valid_rows.toLocaleString()} valid locations and may
                        require substantially more processing time. Continue with the configured
                        radius, overlap, and white-space calculations.
                      </span>
                    </span>
                  </label>
                ) : null}

                {configErrors.length ||
                providerUnavailable ||
                unavailableOptionalServices.length ? (
                  <div className="rounded-lg border border-[#D7A44A]/35 bg-[#FCF8EE] px-4 py-3 text-xs leading-5 text-black/65">
                    <b>Configuration review:</b>{" "}
                    {providerUnavailable
                      ? "The selected provider is currently unavailable. "
                      : ""}
                    {unavailableOptionalServices.length
                      ? `Disable unavailable optional services: ${unavailableOptionalServices
                          .map(providerLabel)
                          .join(", ")}. `
                      : ""}
                    {configErrors.join(" ")}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs font-medium text-[#176B56]">
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-[#DDEFE8]">✓</span>
                    Parameters are valid and ready to run.
                  </div>
                )}
                <div className="flex flex-col justify-between gap-4 border-t border-black/10 pt-5 sm:flex-row sm:items-center">
                  <p className="max-w-xl text-[11px] leading-5 text-black/45">
                    Analyses run as a background job. Every parameter, CRS, score weight, dataset
                    fingerprint, and generated artifact is recorded for reproducibility.
                  </p>
                  <button
                    type="submit"
                    className="btn-primary shrink-0"
                    disabled={
                      configErrors.length > 0 ||
                      providerUnavailable ||
                      unavailableOptionalServices.length > 0
                    }
                  >
                    Run full analysis
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          {activeStep === 4 && dataset && cleanResult ? (
            analysisResults ? (
              <ResultsDashboard
                analysisId={analysisId}
                rawResults={analysisResults}
                fetchedLayers={fetchedLayers}
                cleanResult={cleanResult}
                dataset={dataset}
                config={config}
                onStartOver={reset}
              />
            ) : (
              <section className="mx-auto max-w-4xl py-4 lg:py-10">
                <SectionHeader
                  eyebrow="Step 4 of 4 · Analysis in progress"
                  title={
                    String(analysisJob?.status ?? "").toLowerCase() === "failed"
                      ? "Analysis needs attention"
                      : "Building the geographic evidence"
                  }
                  description="GeoSpatial Capabilities is calculating coverage, DBSCAN clusters, exact overlap, directional risk, white-space cells, and the deterministic executive summary."
                />
                <div className="panel overflow-hidden">
                  <div className="bg-ink px-6 py-7 text-white sm:px-8">
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/45">
                          Current stage
                        </p>
                        <h2 className="mt-2 text-xl font-semibold">
                          {friendlyStage(analysisJob?.stage ?? analysisJob?.current_stage)}
                        </h2>
                      </div>
                      <p className="text-sm font-semibold tabular-nums">
                        {normalizeProgress(analysisJob?.progress).toFixed(0)}%
                      </p>
                    </div>
                    <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full rounded-full bg-white transition-all duration-500"
                        style={{
                          width: `${Math.max(
                            normalizeProgress(analysisJob?.progress),
                            workflow.phase === "submitting" ? 4 : 8,
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="p-6 sm:p-8">
                    <ol className="grid gap-3 md:grid-cols-5">
                      {[
                        ["1", "Prepare data"],
                        ["2", "Measure coverage"],
                        ["3", "Screen overlap"],
                        ["4", "Rank white space"],
                        ["5", "Package results"],
                      ].map(([number, label], index) => {
                        const progress = normalizeProgress(analysisJob?.progress);
                        const complete = progress >= (index + 1) * 20;
                        const active = !complete && progress >= index * 20;
                        return (
                          <li
                            key={number}
                            className={`rounded-lg border px-3 py-4 ${
                              complete
                                ? "border-[#80B19E]/35 bg-[#EDF7F3]"
                                : active
                                  ? "border-primary/25 bg-[#F0F3FC]"
                                  : "border-black/10 bg-[#FAFAF8]"
                            }`}
                          >
                            <span
                              className={`grid h-6 w-6 place-items-center rounded-full text-[10px] font-bold ${
                                complete
                                  ? "bg-[#D7ECE4] text-[#176B56]"
                                  : active
                                    ? "bg-primary text-white"
                                    : "border border-black/15 text-black/35"
                              }`}
                            >
                              {complete ? "✓" : number}
                            </span>
                            <p className="mt-3 text-xs font-semibold">{label}</p>
                          </li>
                        );
                      })}
                    </ol>
                    {workflow.error ? (
                      <div className="mt-6 flex flex-col justify-between gap-4 rounded-lg border border-[#D5606E]/30 bg-[#FBEEF0] p-4 sm:flex-row sm:items-center">
                        <p className="text-xs leading-5 text-[#812936]">
                          {workflow.error}
                        </p>
                        <button
                          type="button"
                          className="btn-secondary shrink-0"
                          onClick={() => {
                            setAnalysisId("");
                            setAnalysisJob(null);
                            dispatch({ type: "configuration_started" });
                          }}
                        >
                          Return to configuration
                        </button>
                      </div>
                    ) : (
                      <div className="mt-6 flex items-center gap-3 rounded-lg border border-black/10 bg-[#FAFAF8] p-4">
                        <span className="spinner" />
                        <p className="text-xs leading-5 text-black/55" aria-live="polite">
                          The job is running in the background. This screen refreshes automatically;
                          no manual reload is needed.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )
          ) : null}
        </main>
      </div>
    </div>
  );
}
