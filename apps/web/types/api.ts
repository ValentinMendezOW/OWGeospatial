export const semanticFields = [
  "location_id",
  "location_name",
  "latitude",
  "longitude",
  "wkt",
  "address",
  "city",
  "state_region",
  "postal_code",
  "country",
  "weight",
] as const;

export type SemanticField = (typeof semanticFields)[number];
export type FieldMapping = Record<SemanticField, string | null>;

export interface FieldDetection {
  field: SemanticField;
  column: string | null;
  confidence: number;
  explanation: string;
  alternatives: string[];
}

export interface DatasetDetail {
  id: string;
  original_filename: string;
  file_extension: string;
  content_type: string | null;
  size_bytes: number;
  fingerprint: string;
  sheets: string[];
  selected_sheet: string | null;
  row_count: number;
  column_count: number;
  columns: string[];
  inferred_types: Record<string, string>;
  data_quality_issues: string[];
  detections: FieldDetection[];
  mapping: Partial<FieldMapping>;
  cleaned: boolean;
  created_at: string;
}

export interface DatasetPreview {
  dataset_id: string;
  sheet: string | null;
  row_count: number;
  column_count: number;
  columns: string[];
  inferred_types: Record<string, string>;
  rows: Array<Record<string, unknown>>;
  data_quality_issues: string[];
  detections: FieldDetection[];
}

export interface QualityReport {
  input_rows: number;
  total_rows: number;
  valid_rows: number;
  rejected_rows: number;
  blank_rows_removed: number;
  missing_coordinates: number;
  invalid_coordinates: number;
  duplicate_ids: number;
  duplicate_coordinates: number;
  duplicate_records: number;
  corrections_applied: string[];
  warnings: string[];
}

export interface CleanResult {
  dataset_id: string;
  selected_sheet: string | null;
  mapping: Partial<FieldMapping>;
  quality: QualityReport;
  valid_preview: Array<Record<string, unknown>>;
  rejected_preview: Array<Record<string, unknown>>;
  artifacts: Record<string, string>;
}

export interface Provider {
  name: string;
  description: string;
  category?: "demand" | "optional";
  supported_geography?: string;
  required_configuration?: string[];
  supported_input_geometry?: string[];
  available_fields?: string[];
  health?: {
    available?: boolean;
    status?: string;
    detail?: string | null;
  };
}

export interface AnalysisConfig {
  radiusKm: number;
  clusterDistanceKm: number;
  minClusterPoints: number;
  mediumRiskThreshold: number;
  highRiskThreshold: number;
  gridSizeKm: number;
  weightField: string;
  provider: string;
  optionalServices: string[];
  demandField: string;
  retainedEnrichmentFields: string[];
  confirmLargeDataset: boolean;
  distanceGapWeight: number;
  demandSignalWeight: number;
  competitorPressureWeight: number;
}

export type AnalysisStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | string;

export interface AnalysisJob {
  id?: string;
  analysis_id?: string;
  dataset_id?: string;
  status: AnalysisStatus;
  stage?: string | null;
  current_stage?: string | null;
  progress?: number | null;
  error?: string | null;
  error_message?: string | null;
  message?: string | null;
  warnings?: string[];
  parameters?: Record<string, unknown>;
  results_url?: string;
  download_url?: string;
  created_at?: string;
  completed_at?: string | null;
}

export interface GeoJsonGeometry {
  type: string;
  coordinates?: unknown;
  geometries?: GeoJsonGeometry[];
}

export interface GeoJsonFeature {
  type: "Feature";
  geometry: GeoJsonGeometry | null;
  properties: Record<string, unknown> | null;
  id?: string | number;
}

export interface GeoJsonFeatureCollection {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
}

export interface AnalysisSection {
  metrics?: Record<string, unknown>;
  layers?: Record<string, GeoJsonFeatureCollection>;
  tables?: Record<string, Array<Record<string, unknown>>>;
  parameters?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  methodology?: string;
  caveats?: string[];
}

export interface AnalysisBundle {
  coverage?: AnalysisSection;
  clustering?: AnalysisSection;
  overlap?: AnalysisSection;
  cannibalization?: AnalysisSection;
  whitespace?: AnalysisSection;
  methodology?: string[] | string;
  caveats?: string[];
  layers?: Record<string, GeoJsonFeatureCollection>;
  executive_summary?: Record<string, unknown>;
  findings?: string[];
  implications?: string[];
  manifest?: Record<string, unknown>;
  parameters?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface AnalysisResultsEnvelope {
  analysis_id?: string;
  dataset_id?: string;
  layers?: Record<string, string>;
  results?: AnalysisBundle;
  result?: AnalysisBundle;
  metrics?: Record<string, unknown>;
  executive_summary?: Record<string, unknown>;
  manifest?: Record<string, unknown>;
  [key: string]: unknown;
}
