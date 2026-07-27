import {
  type AnalysisConfig,
  type FieldDetection,
  type FieldMapping,
  semanticFields,
  type SemanticField,
} from "@/types/api";

export const fieldLabels: Record<SemanticField, string> = {
  location_id: "Location ID",
  location_name: "Location name",
  latitude: "Latitude",
  longitude: "Longitude",
  wkt: "WKT geometry",
  address: "Street address",
  city: "City",
  state_region: "State / region",
  postal_code: "Postal code",
  country: "Country",
  weight: "Weight / demand",
};

export const fieldHints: Record<SemanticField, string> = {
  location_id: "A stable identifier for each location",
  location_name: "A readable label used in findings",
  latitude: "North-south coordinate from −90 to 90",
  longitude: "East-west coordinate from −180 to 180",
  wkt: "Optional POINT geometry when coordinates are absent",
  address: "Optional street-level context",
  city: "Optional locality field",
  state_region: "Optional region or province",
  postal_code: "Optional postal or ZIP code",
  country: "Optional country field",
  weight: "Optional revenue, visits, demand, or capacity",
};

export const emptyMapping = (): FieldMapping =>
  Object.fromEntries(semanticFields.map((field) => [field, null])) as FieldMapping;

export function completeMapping(mapping?: Partial<FieldMapping>): FieldMapping {
  return { ...emptyMapping(), ...(mapping ?? {}) };
}

export function mappingFromDetections(detections: FieldDetection[]): FieldMapping {
  const mapping = emptyMapping();
  detections.forEach((detection) => {
    mapping[detection.field] = detection.column;
  });
  return mapping;
}

export const demandProviderNames = [
  "none",
  "synthetic_demo",
  "local_spatial",
  "census_acs",
] as const;

export const optionalServiceNames = [
  "bea_regional",
  "hud_usps",
  "osm_poi",
  "openrouteservice",
] as const;

export const defaultAnalysisConfig: AnalysisConfig = {
  radiusKm: 3,
  clusterDistanceKm: 1.5,
  minClusterPoints: 3,
  mediumRiskThreshold: 35,
  highRiskThreshold: 65,
  gridSizeKm: 1,
  weightField: "",
  provider: "none",
  optionalServices: [],
  demandField: "demand_index",
  retainedEnrichmentFields: [],
  confirmLargeDataset: false,
  distanceGapWeight: 0.5,
  demandSignalWeight: 0.35,
  competitorPressureWeight: 0.15,
};

export function validateMapping(mapping: FieldMapping): string[] {
  const errors: string[] = [];
  const hasPair = Boolean(mapping.latitude && mapping.longitude);
  if (!hasPair && !mapping.wkt) {
    errors.push("Map latitude and longitude, or provide one WKT geometry field.");
  }
  if (Boolean(mapping.latitude) !== Boolean(mapping.longitude)) {
    errors.push("Latitude and longitude must be mapped together.");
  }
  if (mapping.latitude && mapping.latitude === mapping.longitude) {
    errors.push("Latitude and longitude must use different columns.");
  }
  return errors;
}

export function validateAnalysisConfig(
  config: AnalysisConfig,
  validRows = 0,
): string[] {
  const errors: string[] = [];
  const within = (value: number, minimum: number, maximum: number) =>
    Number.isFinite(value) && value >= minimum && value <= maximum;

  if (!within(config.radiusKm, 0.1, 100)) {
    errors.push("Analysis radius must be between 0.1 and 100 km.");
  }
  if (!within(config.clusterDistanceKm, 0.05, 100)) {
    errors.push("Clustering distance must be between 0.05 and 100 km.");
  }
  if (!Number.isInteger(config.minClusterPoints) || !within(config.minClusterPoints, 2, 100)) {
    errors.push("Minimum cluster points must be a whole number between 2 and 100.");
  }
  if (
    !within(config.mediumRiskThreshold, 0, 99) ||
    !within(config.highRiskThreshold, 1, 100) ||
    config.mediumRiskThreshold >= config.highRiskThreshold
  ) {
    errors.push("Risk thresholds must increase from Medium to High within 0 to 100.");
  }
  if (!within(config.gridSizeKm, 0.1, 50)) {
    errors.push("Grid size must be between 0.1 and 50 km.");
  }
  const weights = [
    config.distanceGapWeight,
    config.demandSignalWeight,
    config.competitorPressureWeight,
  ];
  if (weights.some((weight) => !Number.isFinite(weight) || weight < 0)) {
    errors.push("White-space weights cannot be negative.");
  } else if (weights.reduce((sum, weight) => sum + weight, 0) === 0) {
    errors.push("At least one white-space weight must be greater than zero.");
  }
  if (!(demandProviderNames as readonly string[]).includes(config.provider)) {
    errors.push("Choose a supported demand provider.");
  }
  const invalidServices = config.optionalServices.filter(
    (service) => !(optionalServiceNames as readonly string[]).includes(service),
  );
  if (invalidServices.length) {
    errors.push("Choose only supported optional services.");
  }
  if (new Set(config.optionalServices).size !== config.optionalServices.length) {
    errors.push("Optional services cannot be selected more than once.");
  }
  if (config.provider === "local_spatial" && !config.demandField.trim()) {
    errors.push("Name the demand field to retain from the local enrichment layer.");
  } else if (
    config.provider === "local_spatial" &&
    !config.retainedEnrichmentFields.includes(config.demandField)
  ) {
    errors.push("Retained enrichment fields must include the demand field.");
  }
  if (validRows > 10_000 && !config.confirmLargeDataset) {
    errors.push("Confirm the large-dataset warning before running the analysis.");
  }
  return errors;
}

export type WorkflowPhase =
  | "idle"
  | "uploading"
  | "preview"
  | "mapping"
  | "cleaning"
  | "quality"
  | "configuring"
  | "submitting"
  | "running"
  | "results";

export interface WorkflowState {
  step: 1 | 2 | 3 | 4;
  phase: WorkflowPhase;
  fileName: string | null;
  error: string | null;
}

export const initialWorkflowState: WorkflowState = {
  step: 1,
  phase: "idle",
  fileName: null,
  error: null,
};

export type WorkflowAction =
  | { type: "file_selected"; fileName: string }
  | { type: "upload_started" }
  | { type: "upload_succeeded" }
  | { type: "mapping_started" }
  | { type: "cleaning_started" }
  | { type: "cleaning_succeeded" }
  | { type: "configuration_started" }
  | { type: "analysis_submitted" }
  | { type: "analysis_running" }
  | { type: "analysis_completed" }
  | { type: "failed"; message: string; fallback?: WorkflowPhase }
  | { type: "clear_error" }
  | { type: "reset" };

export function workflowReducer(
  state: WorkflowState,
  action: WorkflowAction,
): WorkflowState {
  switch (action.type) {
    case "file_selected":
      return { ...initialWorkflowState, fileName: action.fileName };
    case "upload_started":
      return { ...state, phase: "uploading", error: null };
    case "upload_succeeded":
      return { ...state, step: 1, phase: "preview", error: null };
    case "mapping_started":
      return { ...state, step: 2, phase: "mapping", error: null };
    case "cleaning_started":
      return { ...state, step: 2, phase: "cleaning", error: null };
    case "cleaning_succeeded":
      return { ...state, step: 2, phase: "quality", error: null };
    case "configuration_started":
      return { ...state, step: 3, phase: "configuring", error: null };
    case "analysis_submitted":
      return { ...state, step: 4, phase: "submitting", error: null };
    case "analysis_running":
      return { ...state, step: 4, phase: "running", error: null };
    case "analysis_completed":
      return { ...state, step: 4, phase: "results", error: null };
    case "failed":
      return { ...state, phase: action.fallback ?? state.phase, error: action.message };
    case "clear_error":
      return { ...state, error: null };
    case "reset":
      return initialWorkflowState;
    default:
      return state;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value.toFixed(index === 0 || value >= 10 ? 0 : 1)} ${units[index]}`;
}

export function formatCell(value: unknown): string {
  if (value === null || value === undefined || value === "") return "n/a";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
