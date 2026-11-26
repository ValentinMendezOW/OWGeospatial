import type {
  AnalysisBundle,
  AnalysisConfig,
  AnalysisJob,
  AnalysisResultsEnvelope,
  CleanResult,
  DatasetDetail,
  DatasetPreview,
  FieldMapping,
  GeoJsonFeatureCollection,
  Provider,
} from "@/types/api";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api"
).replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function apiUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  if (path.startsWith("/api/")) {
    try {
      return new URL(path, API_BASE_URL).toString();
    } catch {
      return path;
    }
  }
  return `${API_BASE_URL}/${path.replace(/^\/+/, "")}`;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 30_000,
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(apiUrl(path), {
      ...options,
      headers: {
        Accept: "application/json",
        ...options.headers,
      },
      signal: options.signal ?? controller.signal,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const detail =
        body && typeof body === "object" && "detail" in body
          ? String(body.detail)
          : `Request failed with status ${response.status}.`;
      throw new ApiError(detail, response.status, body);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("The request timed out. Check the API and try again.", 0);
    }
    throw new ApiError(
      error instanceof Error
        ? `Could not reach the GeoSpatial Capabilities API: ${error.message}`
        : "Could not reach the GeoSpatial Capabilities API.",
      0,
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export function formatApiError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

export interface HealthCheck {
  online: boolean;
  maxUploadMb: number | null;
}

export async function getHealth(): Promise<HealthCheck> {
  try {
    const health = await request<{ status: string; max_upload_mb?: number }>(
      "health",
      {},
      5_000,
    );
    const maxUploadMb = Number(health.max_upload_mb);
    return {
      online: true,
      maxUploadMb:
        Number.isFinite(maxUploadMb) && maxUploadMb > 0 ? maxUploadMb : null,
    };
  } catch {
    return { online: false, maxUploadMb: null };
  }
}

export function monitorHealth(
  onHealth: (health: HealthCheck) => void,
  check: () => Promise<HealthCheck> = getHealth,
): () => void {
  let stopped = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const run = async () => {
    const health = await check();
    if (stopped) return;
    onHealth(health);
    const delay = health.online ? 30_000 : Math.min(1_000 * 2 ** failures++, 8_000);
    if (health.online) failures = 0;
    timer = globalThis.setTimeout(run, delay);
  };

  void run();
  return () => {
    stopped = true;
    if (timer !== undefined) globalThis.clearTimeout(timer);
  };
}

export function uploadDataset(file: File): Promise<DatasetDetail> {
  const form = new FormData();
  form.append("file", file);
  return request<DatasetDetail>("datasets/upload", { method: "POST", body: form }, 120_000);
}

export function getDatasetPreview(
  datasetId: string,
  sheet?: string | null,
): Promise<DatasetPreview> {
  const search = new URLSearchParams({ limit: "30" });
  if (sheet) search.set("sheet", sheet);
  return request<DatasetPreview>(`datasets/${datasetId}/preview?${search}`);
}

export function saveFieldMapping(
  datasetId: string,
  mapping: FieldMapping,
  selectedSheet?: string | null,
): Promise<unknown> {
  return request(`datasets/${datasetId}/field-mapping`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mapping, selected_sheet: selectedSheet ?? null }),
  });
}

export function cleanDataset(
  datasetId: string,
  mapping: FieldMapping,
  selectedSheet?: string | null,
): Promise<CleanResult> {
  return request<CleanResult>(
    `datasets/${datasetId}/clean`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mapping,
        selected_sheet: selectedSheet ?? null,
        auto_swap_coordinates: true,
      }),
    },
    120_000,
  );
}

export async function getProviders(): Promise<Provider[]> {
  const response = await request<Provider[] | { providers: Provider[] }>("providers");
  return Array.isArray(response) ? response : response.providers;
}

export interface AnalysisFiles {
  competitor?: File | null;
  boundary?: File | null;
  enrichment?: File | null;
}

export function buildAnalysisParameters(config: AnalysisConfig) {
  return {
    radius_km: config.radiusKm,
    cluster_distance_km: config.clusterDistanceKm,
    min_cluster_points: config.minClusterPoints,
    risk_thresholds: [config.mediumRiskThreshold, config.highRiskThreshold],
    grid_size_km: config.gridSizeKm,
    weight_field: config.weightField || null,
    enrichment_provider: config.provider,
    optional_services: config.optionalServices,
    demand_field: config.provider === "local_spatial" ? config.demandField : null,
    enrichment_fields:
      config.provider === "local_spatial" ? config.retainedEnrichmentFields : [],
    confirm_large_dataset: config.confirmLargeDataset,
    whitespace_weights: {
      distance_gap: config.distanceGapWeight,
      demand_signal: config.demandSignalWeight,
      competitor_pressure: config.competitorPressureWeight,
    },
  };
}

export function createAnalysis(
  datasetId: string,
  config: AnalysisConfig,
  files: AnalysisFiles,
): Promise<AnalysisJob> {
  const form = new FormData();
  form.append("dataset_id", datasetId);
  form.append("parameters_json", JSON.stringify(buildAnalysisParameters(config)));
  if (files.competitor) form.append("competitor_file", files.competitor);
  if (files.boundary) form.append("boundary_file", files.boundary);
  if (config.provider === "local_spatial" && files.enrichment) {
    form.append("enrichment_file", files.enrichment);
  }
  return request<AnalysisJob>("analyses", { method: "POST", body: form }, 120_000);
}

export function getAnalysis(analysisId: string): Promise<AnalysisJob> {
  return request<AnalysisJob>(`analyses/${analysisId}`);
}

export function getAnalysisResults(
  analysisId: string,
): Promise<AnalysisResultsEnvelope | AnalysisBundle> {
  return request(`analyses/${analysisId}/results`, {}, 120_000);
}

export function getAnalysisLayer(
  analysisId: string,
  layerName: string,
): Promise<GeoJsonFeatureCollection> {
  return request<GeoJsonFeatureCollection>(
    `analyses/${analysisId}/layers/${encodeURIComponent(layerName)}`,
    {},
    120_000,
  );
}

export function downloadUrl(path: string): string {
  return apiUrl(path);
}

export function analysisDownloadUrl(analysisId: string): string {
  return apiUrl(`analyses/${analysisId}/download`);
}
