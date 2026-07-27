import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  ApiError,
  buildAnalysisParameters,
  formatApiError,
  monitorHealth,
} from "@/lib/api";
import {
  completeMapping,
  defaultAnalysisConfig,
  initialWorkflowState,
  validateAnalysisConfig,
  validateMapping,
  workflowReducer,
} from "@/lib/workflow";
import type {
  AnalysisBundle,
  CleanResult,
  DatasetDetail,
  FieldDetection,
} from "@/types/api";
import ResultsDashboard from "@/components/ResultsDashboard";
import Workbench, {
  ErrorBanner,
  MappingPanel,
  validateUploadFile,
} from "@/components/Workbench";

describe("upload state", () => {
  it("moves from a selected file through upload into preview", () => {
    const selected = workflowReducer(initialWorkflowState, {
      type: "file_selected",
      fileName: "stores.xlsx",
    });
    const uploading = workflowReducer(selected, { type: "upload_started" });
    const preview = workflowReducer(uploading, { type: "upload_succeeded" });

    expect(selected.fileName).toBe("stores.xlsx");
    expect(uploading.phase).toBe("uploading");
    expect(preview).toMatchObject({ step: 1, phase: "preview", error: null });
    expect(
      validateUploadFile({ name: "stores.csv", size: 2 * 1024 * 1024 }, 1),
    ).toBe("The selected file exceeds the 1 MB upload limit.");
  });

  it("offers the bundled fictional U.S. demo workflow", () => {
    const html = renderToStaticMarkup(createElement(Workbench));

    expect(html).toContain("Use bundled demo data");
    expect(html).toContain("Fictional U.S. retail network");
    expect(html).toContain("demonstration only");
  });
});

describe("field-mapping controls", () => {
  it("renders every override and explains the detected coordinate confidence", () => {
    const detections: FieldDetection[] = [
      {
        field: "latitude",
        column: "store_lat",
        confidence: 0.96,
        explanation: "Column name matched and 99.2% of values are between -90 and 90.",
        alternatives: [],
      },
      {
        field: "longitude",
        column: "store_lon",
        confidence: 0.93,
        explanation: "Column name matched and coordinates form a valid pair.",
        alternatives: [],
      },
    ];
    const mapping = completeMapping({
      latitude: "store_lat",
      longitude: "store_lon",
    });
    const html = renderToStaticMarkup(
      createElement(MappingPanel, {
        columns: ["store_id", "store_lat", "store_lon"],
        mapping,
        detections,
        onChange: () => undefined,
      }),
    );

    expect(html).toContain('name="mapping-latitude"');
    expect(html).toContain('name="mapping-longitude"');
    expect(html).toContain("96%");
    expect(html).toContain("99.2% of values");
    expect((html.match(/<select/g) ?? []).length).toBe(11);
  });

  it("blocks incomplete or conflicting coordinate mappings", () => {
    expect(validateMapping(completeMapping({ latitude: "coordinates" }))).toContain(
      "Latitude and longitude must be mapped together.",
    );
    expect(
      validateMapping(
        completeMapping({ latitude: "coordinates", longitude: "coordinates" }),
      ),
    ).toContain("Latitude and longitude must use different columns.");
  });
});

describe("analysis configuration", () => {
  it("rejects inverted risk thresholds and impossible grid parameters", () => {
    const errors = validateAnalysisConfig({
      ...defaultAnalysisConfig,
      mediumRiskThreshold: 80,
      highRiskThreshold: 60,
      gridSizeKm: 0,
    });

    expect(errors).toContain(
      "Risk thresholds must increase from Medium to High within 0 to 100.",
    );
    expect(errors).toContain("Grid size must be between 0.1 and 50 km.");
    expect(validateAnalysisConfig(defaultAnalysisConfig)).toEqual([]);
    expect(validateAnalysisConfig(defaultAnalysisConfig, 10_001)).toContain(
      "Confirm the large-dataset warning before running the analysis.",
    );
    expect(
      validateAnalysisConfig(
        { ...defaultAnalysisConfig, confirmLargeDataset: true },
        10_001,
      ),
    ).toEqual([]);
    const localSpatial = {
      ...defaultAnalysisConfig,
      provider: "local_spatial",
      demandField: "demand_index",
    };
    expect(validateAnalysisConfig(localSpatial)).toContain(
      "Retained enrichment fields must include the demand field.",
    );
    expect(
      validateAnalysisConfig({
        ...localSpatial,
        retainedEnrichmentFields: ["demand_index", "population"],
      }),
    ).toEqual([]);
    expect(
      validateAnalysisConfig({
        ...defaultAnalysisConfig,
        optionalServices: ["unknown_service"],
      }),
    ).toContain("Choose only supported optional services.");
  });

  it("serializes demand enrichment and optional services for the API", () => {
    const parameters = buildAnalysisParameters({
      ...defaultAnalysisConfig,
      provider: "census_acs",
      optionalServices: ["bea_regional", "openrouteservice"],
    });

    expect(parameters).toMatchObject({
      enrichment_provider: "census_acs",
      optional_services: ["bea_regional", "openrouteservice"],
      demand_field: null,
      enrichment_fields: [],
    });
  });
});

describe("completed results rendering", () => {
  it("renders calculated KPIs and evidence-led findings", () => {
    const dataset: DatasetDetail = {
      id: "dataset-1",
      original_filename: "stores.csv",
      file_extension: ".csv",
      content_type: "text/csv",
      size_bytes: 1024,
      fingerprint: "abc123def456",
      sheets: [],
      selected_sheet: null,
      row_count: 43,
      column_count: 4,
      columns: ["id", "name", "latitude", "longitude"],
      inferred_types: {},
      data_quality_issues: [],
      detections: [],
      mapping: {},
      cleaned: true,
      created_at: "2026-07-27T12:00:00Z",
    };
    const cleanResult: CleanResult = {
      dataset_id: dataset.id,
      selected_sheet: null,
      mapping: {},
      quality: {
        input_rows: 43,
        total_rows: 43,
        valid_rows: 42,
        rejected_rows: 1,
        blank_rows_removed: 0,
        missing_coordinates: 1,
        invalid_coordinates: 0,
        duplicate_ids: 0,
        duplicate_coordinates: 0,
        duplicate_records: 0,
        corrections_applied: [],
        warnings: [],
      },
      valid_preview: [],
      rejected_preview: [],
      artifacts: {},
    };
    const results: AnalysisBundle = {
      coverage: {
        metrics: {
          location_count: 42,
          unique_coverage_area_km2: 120.4,
          redundancy_pct: 46.2,
          area_covered_pct: 72,
        },
      },
      clustering: { metrics: { cluster_count: 4, outlier_pct: 7.1 }, tables: { clusters: [] } },
      overlap: { metrics: { overlapping_pair_count: 8 }, tables: { overlap_pairs: [] } },
      cannibalization: {
        metrics: { high_risk_pair_count: 2 },
        tables: { cannibalization_risks: [] },
      },
      whitespace: {
        metrics: { top_score: 81.4, score_label: "structural coverage-gap score" },
        tables: { top_opportunities: [] },
      },
      findings: ["Two network pairs account for the strongest proximity concern."],
      caveats: ["Directional screening is not a sales forecast."],
    };

    const html = renderToStaticMarkup(
      createElement(ResultsDashboard, {
        analysisId: "analysis-1",
        rawResults: results,
        fetchedLayers: {},
        cleanResult,
        dataset,
        config: defaultAnalysisConfig,
        onStartOver: () => undefined,
      }),
    );

    expect(html).toContain("Decision-ready footprint review");
    expect(html).toContain("Valid locations");
    expect(html).toContain(">42<");
    expect(html).toContain("Two network pairs account for the strongest proximity concern.");
  });
});

describe("API failure state", () => {
  it("turns a structured API error into a user-readable alert", () => {
    const error = new ApiError("Dataset coordinates could not be validated.", 422);
    const message = formatApiError(error);
    const html = renderToStaticMarkup(
      createElement(ErrorBanner, { message, title: "Upload failed" }),
    );

    expect(message).toBe("Dataset coordinates could not be validated.");
    expect(html).toContain('role="alert"');
    expect(html).toContain("Upload failed");
    expect(html).toContain("Dataset coordinates could not be validated.");
  });

  it("retries an offline health check and stops after cleanup", async () => {
    vi.useFakeTimers();
    const states: boolean[] = [];
    const check = vi
      .fn()
      .mockResolvedValueOnce({ online: false, maxUploadMb: null })
      .mockResolvedValue({ online: true, maxUploadMb: 25 });
    const stop = monitorHealth((health) => states.push(health.online), check);

    await vi.advanceTimersByTimeAsync(0);
    expect(states).toEqual([false]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(states).toEqual([false, true]);
    expect(check).toHaveBeenCalledTimes(2);

    stop();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});
