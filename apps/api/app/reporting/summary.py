"""Deterministic consulting-style executive summary generation."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from jinja2 import Environment

MARKDOWN_TEMPLATE = """# {{ title }}

## Analysis objective

{{ objective }}

## Data quality

{{ data_quality_statement }}

## Headline metrics
{% for metric in headline_metrics %}
- **{{ metric.label }}:** {{ metric.value }}
{% endfor %}

## Key findings
{% for finding in findings %}
{{ loop.index }}. {{ finding }}
{% endfor %}

## Implications and recommended actions
{% for implication in implications %}
{{ loop.index }}. {{ implication }}
{% endfor %}

## Methodology
{% for item in methodology %}
- {{ item }}
{% endfor %}

## Limitations and caveats
{% for caveat in caveats %}
- {{ caveat }}
{% endfor %}
"""

HTML_TEMPLATE = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{ title }}</title>
  <style>
    :root { color: #17212b; font: 15px/1.55 Arial, sans-serif; }
    body { max-width: 960px; margin: 40px auto; padding: 0 32px; }
    h1 { border-bottom: 3px solid #007a78; padding-bottom: 12px; }
    h2 { margin-top: 30px; color: #263746; }
    .metrics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .metric { border: 1px solid #d9e0e5; border-top: 3px solid #007a78; padding: 14px; }
    .metric strong { display: block; font-size: 20px; }
    li { margin: 7px 0; }
    .caveat { color: #4e5c68; }
    img { max-width: 100%; border: 1px solid #d9e0e5; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <h1>{{ title }}</h1>
  <h2>Analysis objective</h2><p>{{ objective }}</p>
  <h2>Data quality</h2><p>{{ data_quality_statement }}</p>
  <h2>Headline metrics</h2>
  <div class="metrics">
    {% for metric in headline_metrics %}
    <div class="metric"><span>{{ metric.label }}</span><strong>{{ metric.value }}</strong></div>
    {% endfor %}
  </div>
  {% if map_image %}<h2>Analytical map</h2><img src="{{ map_image }}" alt="Static analytical map">{% endif %}
  <h2>Key findings</h2><ol>{% for finding in findings %}<li>{{ finding }}</li>{% endfor %}</ol>
  <h2>Implications and recommended actions</h2>
  <ol>{% for implication in implications %}<li>{{ implication }}</li>{% endfor %}</ol>
  <h2>Methodology</h2><ul>{% for item in methodology %}<li>{{ item }}</li>{% endfor %}</ul>
  <h2>Limitations and caveats</h2>
  <ul class="caveat">{% for caveat in caveats %}<li>{{ caveat }}</li>{% endfor %}</ul>
</body>
</html>
"""

_MARKDOWN_ENVIRONMENT = Environment(
    autoescape=False, trim_blocks=True, lstrip_blocks=True
)
_HTML_ENVIRONMENT = Environment(autoescape=True, trim_blocks=True, lstrip_blocks=True)


def generate_executive_summary(
    results: dict[str, Any],
    data_quality: dict[str, Any] | None = None,
    *,
    title: str = "GeoSpatial Capabilities — Executive Summary",
    objective: str = (
        "Assess the geographic footprint, proximity patterns, directional overlap risk, "
        "and potential white-space opportunities."
    ),
    map_image: str | None = None,
) -> dict[str, Any]:
    """Create Markdown and printable HTML grounded in calculated metrics."""
    data_quality = data_quality or {}
    coverage = _metrics(results, "coverage")
    clustering = _metrics(results, "clustering")
    overlap = _metrics(results, "overlap")
    risk = _metrics(results, "cannibalization")
    whitespace = _metrics(results, "whitespace")
    valid = int(
        data_quality.get("valid_rows", coverage.get("location_count", 0)) or 0
    )
    rejected = int(data_quality.get("rejected_rows", 0) or 0)
    quality_statement = (
        f"{valid:,} valid location records were analyzed"
        + (f"; {rejected:,} record(s) were rejected and retained for review." if rejected else ".")
    )
    headline_metrics = [
        {"label": "Valid locations", "value": f"{valid:,}"},
        {
            "label": "Unique coverage area",
            "value": f"{coverage.get('unique_coverage_area_km2', 0):,.1f} km²",
        },
        {
            "label": "Coverage redundancy",
            "value": f"{coverage.get('redundancy_pct', 0):,.1f}%",
        },
        {"label": "Clusters", "value": f"{int(clustering.get('cluster_count', 0)):,}"},
        {
            "label": "High-risk pairs",
            "value": f"{int(risk.get('high_risk_pair_count', 0)):,}",
        },
        {
            "label": "Top white-space score",
            "value": f"{whitespace.get('top_score', 0):,.1f}/100",
        },
    ]
    findings = _findings(coverage, clustering, overlap, risk, whitespace)
    implications = _implications(
        coverage, clustering, risk, whitespace, rejected=rejected
    )
    methodology = _collect_text(results, "methodology") or [
        "See the analysis configuration and module outputs for recorded parameters."
    ]
    caveats = _collect_text(results, "caveats")
    caveats = list(
        dict.fromkeys(
            caveats
            + [
                "Results are decision-support screens, not forecasts or causal estimates.",
                "Radius and straight-line distance assumptions should be validated against the use case.",
            ]
        )
    )
    context = {
        "title": title,
        "objective": objective,
        "data_quality_statement": quality_statement,
        "headline_metrics": headline_metrics,
        "findings": findings,
        "implications": implications,
        "methodology": methodology,
        "caveats": caveats,
        "map_image": map_image,
    }
    return {
        **context,
        "markdown": _MARKDOWN_ENVIRONMENT.from_string(MARKDOWN_TEMPLATE)
        .render(**context)
        .strip()
        + "\n",
        "html": _HTML_ENVIRONMENT.from_string(HTML_TEMPLATE).render(**context),
    }


def write_executive_summary(
    results: dict[str, Any],
    output_directory: str | Path,
    data_quality: dict[str, Any] | None = None,
    **kwargs,
) -> dict[str, str]:
    """Write the two stable report filenames and return their paths."""
    output = Path(output_directory)
    output.mkdir(parents=True, exist_ok=True)
    report = generate_executive_summary(results, data_quality, **kwargs)
    markdown_path = output / "executive_summary.md"
    html_path = output / "executive_summary.html"
    markdown_path.write_text(report["markdown"], encoding="utf-8")
    html_path.write_text(report["html"], encoding="utf-8")
    return {"markdown": str(markdown_path), "html": str(html_path)}


def _metrics(results: dict, name: str) -> dict:
    value = results.get(name, {})
    return value.get("metrics", {}) if isinstance(value, dict) else {}


def _collect_text(results: dict, key: str) -> list[str]:
    collected = []
    direct = results.get(key, [])
    collected.extend(direct if isinstance(direct, list) else ([direct] if direct else []))
    for name, value in results.items():
        if name == key or not isinstance(value, dict):
            continue
        text = value.get(key, [])
        collected.extend(text if isinstance(text, list) else ([text] if text else []))
    return list(dict.fromkeys(str(item) for item in collected if item))


def _findings(
    coverage: dict,
    clustering: dict,
    overlap: dict,
    risk: dict,
    whitespace: dict,
) -> list[str]:
    redundancy = float(coverage.get("redundancy_pct", 0) or 0)
    redundancy_tone = (
        "high"
        if redundancy >= 40
        else ("material" if redundancy >= 20 else "limited")
    )
    findings = [
        f"Catchment duplication is {redundancy_tone}: {redundancy:.1f}% of summed individual catchment area is redundant.",
        (
            f"The proximity analysis identified {int(clustering.get('cluster_count', 0))} cluster(s); "
            f"{float(clustering.get('outlier_pct', 0) or 0):.1f}% of locations are geographic outliers."
        ),
        (
            f"{int(overlap.get('overlapping_pair_count', 0))} location pair(s) have intersecting catchments, "
            f"with a maximum smaller-catchment overlap of {float(overlap.get('highest_overlap_pct', 0) or 0):.1f}%."
        ),
        (
            f"{int(risk.get('high_risk_pair_count', 0))} pair(s) fall in the High directional "
            "cannibalization-risk category."
        ),
        (
            f"{int(whitespace.get('top_cells_outside_coverage', 0))} of the highest-ranked "
            f"white-space cells sit outside current radius coverage; the top score is "
            f"{float(whitespace.get('top_score', 0) or 0):.1f}/100."
        ),
    ]
    return findings


def _implications(
    coverage: dict,
    clustering: dict,
    risk: dict,
    whitespace: dict,
    *,
    rejected: int,
) -> list[str]:
    implications = []
    if float(coverage.get("redundancy_pct", 0) or 0) >= 20:
        implications.append(
            "Prioritize the highest-overlap pairs for customer-origin and performance review before changing the network."
        )
    else:
        implications.append(
            "Preserve the broadly differentiated footprint while monitoring the few highest-overlap pairs."
        )
    if int(risk.get("high_risk_pair_count", 0) or 0):
        implications.append(
            "Treat High-risk pairs as a diligence queue; test customer transfer and unit economics rather than assuming revenue loss."
        )
    if int(whitespace.get("top_cells_outside_coverage", 0) or 0):
        implications.append(
            "Validate the leading uncovered cells with demand, access, real-estate, and competitor evidence before site selection."
        )
    if whitespace.get("score_label") == "structural coverage-gap score":
        implications.append(
            "Add credible demand enrichment before interpreting structural gaps as market opportunities."
        )
    if rejected:
        implications.append(
            f"Resolve the {rejected:,} rejected record(s) before using the output as a complete network view."
        )
    return implications[:4]
