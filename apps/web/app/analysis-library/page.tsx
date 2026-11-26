"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import {
  analysisCategories,
  analysisLibrary,
  analysisLibraryUpdated,
  type AnalysisAvailability,
  type AnalysisVisual as AnalysisVisualKind,
} from "@/lib/analysisLibrary";

const categoryFilters = ["All", ...analysisCategories] as const;

function availabilityClass(availability: AnalysisAvailability): string {
  if (availability === "Ready in workbench") {
    return "border-primary/25 bg-primary/[0.06] text-primary";
  }
  if (availability === "Ready with supporting data") {
    return "border-black/15 bg-white text-black/70";
  }
  return "border-accent/25 bg-accent/[0.06] text-accent";
}

function AnalysisVisual({
  kind,
  title,
}: {
  kind: AnalysisVisualKind;
  title: string;
}) {
  const grid = (
    <g stroke="#171A1F" strokeOpacity="0.07" strokeWidth="1">
      <path d="M0 55H480M0 110H480M0 165H480" />
      <path d="M80 0V220M160 0V220M240 0V220M320 0V220M400 0V220" />
    </g>
  );

  const content = (() => {
    switch (kind) {
      case "coverage":
        return (
          <>
            <path
              d="M52 44L211 27L400 58L438 174L283 202L76 170Z"
              fill="#213A8F"
              fillOpacity="0.08"
              stroke="#213A8F"
              strokeWidth="2"
            />
            <g fill="#E5253E" fillOpacity="0.09" stroke="#E5253E" strokeWidth="2">
              <circle cx="151" cy="91" r="42" />
              <circle cx="229" cy="124" r="42" />
              <circle cx="327" cy="84" r="42" />
            </g>
            <g fill="#171A1F" stroke="white" strokeWidth="4">
              <circle cx="151" cy="91" r="7" />
              <circle cx="229" cy="124" r="7" />
              <circle cx="327" cy="84" r="7" />
            </g>
            <ellipse
              cx="357"
              cy="162"
              rx="43"
              ry="25"
              fill="none"
              stroke="#213A8F"
              strokeDasharray="6 5"
              strokeWidth="2"
            />
            <text x="337" y="166" fill="#213A8F" fontSize="10" fontWeight="700">
              GAP
            </text>
          </>
        );
      case "access":
        return (
          <>
            <g fill="none" stroke="white" strokeWidth="8">
              <path d="M-20 165C95 100 153 155 256 86S402 56 505 25" />
              <path d="M95-15C134 58 110 145 167 235" />
              <path d="M365-20C321 58 377 137 335 235" />
            </g>
            <path
              d="M160 110C160 57 205 37 249 50C300 30 347 68 335 116C359 165 311 196 261 183C208 205 156 166 160 110Z"
              fill="#213A8F"
              fillOpacity="0.06"
              stroke="#213A8F"
              strokeOpacity="0.35"
              strokeWidth="2"
            />
            <path
              d="M193 111C192 75 221 60 251 70C284 58 311 84 304 114C316 145 287 166 254 157C221 170 190 145 193 111Z"
              fill="#213A8F"
              fillOpacity="0.1"
              stroke="#213A8F"
              strokeOpacity="0.55"
              strokeWidth="2"
            />
            <circle cx="250" cy="113" r="9" fill="#171A1F" stroke="white" strokeWidth="4" />
            <g fill="#213A8F" fontSize="9" fontWeight="700">
              <text x="314" y="70">30 MIN</text>
              <text x="288" y="98">15 MIN</text>
            </g>
          </>
        );
      case "overlap":
        return (
          <>
            <circle cx="170" cy="112" r="72" fill="#213A8F" fillOpacity="0.12" stroke="#213A8F" strokeWidth="2" />
            <circle cx="270" cy="112" r="72" fill="#E5253E" fillOpacity="0.12" stroke="#E5253E" strokeWidth="2" />
            <path
              d="M220 58A72 72 0 0 1 220 166A72 72 0 0 1 220 58Z"
              fill="#171A1F"
              fillOpacity="0.1"
            />
            <g fill="#171A1F" stroke="white" strokeWidth="4">
              <circle cx="170" cy="112" r="8" />
              <circle cx="270" cy="112" r="8" />
            </g>
            <text x="203" y="116" fill="#171A1F" fontSize="10" fontWeight="700">
              38%
            </text>
            <text x="190" y="198" fill="#171A1F" fillOpacity="0.48" fontSize="9" fontWeight="700">
              SHARED AREA
            </text>
          </>
        );
      case "cannibalization":
        return (
          <>
            <g fill="none" stroke="white" strokeWidth="9">
              <path d="M-20 183C95 139 183 147 278 89S411 47 500 54" />
              <path d="M92-15C105 67 162 110 146 235" />
            </g>
            <g fill="#213A8F" fillOpacity="0.08" stroke="#213A8F" strokeWidth="2">
              <circle cx="121" cy="70" r="42" />
              <circle cx="137" cy="164" r="38" />
            </g>
            <circle
              cx="342"
              cy="111"
              r="55"
              fill="#E5253E"
              fillOpacity="0.08"
              stroke="#E5253E"
              strokeDasharray="6 5"
              strokeWidth="3"
            />
            <path d="M334 106L130 72" stroke="#E5253E" strokeWidth="3" />
            <path d="M334 117L145 160" stroke="#213A8F" strokeWidth="2" />
            <g fill="#171A1F" stroke="white" strokeWidth="4">
              <circle cx="121" cy="70" r="8" />
              <circle cx="137" cy="164" r="8" />
            </g>
            <circle cx="342" cy="111" r="10" fill="#E5253E" stroke="white" strokeWidth="4" />
            <g fontSize="9" fontWeight="700">
              <rect x="205" y="55" width="62" height="25" fill="white" stroke="#E5253E" />
              <text x="216" y="71" fill="#E5253E">
                HIGH 72
              </text>
              <rect x="205" y="139" width="62" height="25" fill="white" stroke="#213A8F" />
              <text x="218" y="155" fill="#213A8F">
                MED 44
              </text>
              <text x="306" y="190" fill="#E5253E">
                CANDIDATE
              </text>
            </g>
          </>
        );
      case "whitespace":
        return (
          <>
            <g stroke="#F7F7F4" strokeWidth="4">
              {[
                [72, 39, 0.14],
                [132, 39, 0.22],
                [192, 39, 0.42],
                [252, 39, 0.6],
                [312, 39, 0.78],
                [72, 99, 0.22],
                [132, 99, 0.35],
                [192, 99, 0.55],
                [252, 99, 0.82],
                [312, 99, 0.95],
              ].map(([x, y, opacity]) => (
                <rect
                  key={`${x}-${y}`}
                  x={x}
                  y={y}
                  width="60"
                  height="60"
                  fill="#213A8F"
                  fillOpacity={opacity}
                />
              ))}
            </g>
            <g fill="#171A1F" stroke="white" strokeWidth="4">
              <circle cx="112" cy="69" r="7" />
              <circle cx="203" cy="145" r="7" />
            </g>
            <circle cx="342" cy="129" r="22" fill="none" stroke="#E5253E" strokeWidth="4" />
            <path d="M342 117V141M330 129H354" stroke="#E5253E" strokeWidth="3" />
          </>
        );
      case "ranking":
        return (
          <>
            {[
              ["A", 324, "#213A8F"],
              ["B", 270, "#213A8F"],
              ["C", 215, "#E5253E"],
              ["D", 158, "#171A1F"],
            ].map(([label, width, color], index) => (
              <g key={label}>
                <text x="54" y={57 + index * 42} fill="#171A1F" fontSize="11" fontWeight="700">
                  {label}
                </text>
                <rect x="79" y={43 + index * 42} width="328" height="19" fill="#171A1F" fillOpacity="0.07" />
                <rect x="79" y={43 + index * 42} width={Number(width)} height="19" fill={String(color)} fillOpacity="0.9" />
              </g>
            ))}
          </>
        );
      case "consolidation":
        return (
          <>
            <g fill="#213A8F">
              <circle cx="72" cy="57" r="7" />
              <circle cx="122" cy="105" r="7" />
              <circle cx="72" cy="159" r="7" />
            </g>
            <g fill="#E5253E">
              <circle cx="143" cy="54" r="7" />
              <circle cx="165" cy="126" r="7" />
              <circle cx="134" cy="174" r="7" />
            </g>
            <path d="M202 111H282" stroke="#171A1F" strokeOpacity="0.3" strokeWidth="2" />
            <path d="M282 111L267 102V120Z" fill="#171A1F" fillOpacity="0.3" />
            <path d="M315 42L412 70L399 172L305 184L286 100Z" fill="#213A8F" fillOpacity="0.08" stroke="#213A8F" strokeWidth="2" />
            <g fill="#171A1F" stroke="white" strokeWidth="3">
              <circle cx="333" cy="78" r="7" />
              <circle cx="377" cy="105" r="7" />
              <circle cx="329" cy="151" r="7" />
            </g>
            <circle cx="405" cy="70" r="9" fill="#E5253E" stroke="white" strokeWidth="3" />
          </>
        );
      case "competitors":
        return (
          <>
            <circle cx="240" cy="111" r="67" fill="#213A8F" fillOpacity="0.07" stroke="#213A8F" strokeDasharray="5 5" strokeWidth="2" />
            <circle cx="240" cy="111" r="10" fill="#171A1F" stroke="white" strokeWidth="4" />
            <g fill="#E5253E" stroke="white" strokeWidth="3">
              <circle cx="153" cy="62" r="8" />
              <circle cx="317" cy="71" r="8" />
              <circle cx="336" cy="155" r="8" />
              <circle cx="173" cy="169" r="8" />
            </g>
            <g fill="#213A8F" stroke="white" strokeWidth="3">
              <rect x="105" y="108" width="15" height="15" />
              <rect x="373" y="107" width="15" height="15" />
            </g>
            <path d="M240 111L317 71" stroke="#E5253E" strokeDasharray="4 4" strokeWidth="2" />
            <text x="265" y="85" fill="#E5253E" fontSize="9" fontWeight="700">
              1.8 KM
            </text>
          </>
        );
      case "curve":
        return (
          <>
            <path d="M69 28V181H427" fill="none" stroke="#171A1F" strokeOpacity="0.25" strokeWidth="2" />
            <path
              d="M82 172C150 169 170 149 201 112C234 72 264 47 411 42"
              fill="none"
              stroke="#213A8F"
              strokeWidth="4"
            />
            <path d="M267 177V73" stroke="#E5253E" strokeDasharray="5 4" strokeWidth="2" />
            <circle cx="267" cy="73" r="8" fill="#E5253E" stroke="white" strokeWidth="3" />
            <g fill="#171A1F" fillOpacity="0.45" fontSize="9" fontWeight="700">
              <text x="55" y="25">VALUE</text>
              <text x="360" y="202">PRESENCE</text>
            </g>
            <text x="281" y="68" fill="#E5253E" fontSize="9" fontWeight="700">
              CURRENT
            </text>
          </>
        );
      case "clusters":
        return (
          <>
            <g fill="#213A8F" fillOpacity="0.08" stroke="#213A8F" strokeWidth="2">
              <ellipse cx="141" cy="89" rx="70" ry="52" />
              <ellipse cx="327" cy="132" rx="73" ry="55" />
            </g>
            <g fill="#213A8F">
              {[101, 132, 161, 184].map((x, index) => (
                <circle key={x} cx={x} cy={[76, 112, 65, 105][index]} r="7" />
              ))}
            </g>
            <g fill="#E5253E">
              {[287, 319, 350, 372].map((x, index) => (
                <circle key={x} cx={x} cy={[126, 158, 103, 145][index]} r="7" />
              ))}
            </g>
            <circle cx="226" cy="183" r="7" fill="#171A1F" fillOpacity="0.45" />
            <text x="205" y="205" fill="#171A1F" fillOpacity="0.45" fontSize="9" fontWeight="700">
              OUTLIER
            </text>
          </>
        );
      case "flows":
        return (
          <>
            <g stroke="#213A8F" strokeOpacity="0.42" strokeWidth="2">
              <path d="M73 52L254 113M104 171L254 113M191 42L254 113M390 53L254 113M402 165L254 113M319 189L254 113" />
            </g>
            <g fill="#213A8F">
              <circle cx="73" cy="52" r="6" />
              <circle cx="104" cy="171" r="9" />
              <circle cx="191" cy="42" r="5" />
              <circle cx="390" cy="53" r="8" />
              <circle cx="402" cy="165" r="6" />
              <circle cx="319" cy="189" r="7" />
            </g>
            <circle cx="254" cy="113" r="14" fill="#171A1F" stroke="white" strokeWidth="5" />
            <path d="M254 58C315 61 352 91 349 123C347 157 306 174 254 168C205 175 163 154 163 117C163 82 203 60 254 58Z" fill="#E5253E" fillOpacity="0.06" stroke="#E5253E" strokeDasharray="5 4" strokeWidth="2" />
          </>
        );
      case "territories":
        return (
          <>
            <path d="M48 35L199 30L219 112L171 196L55 172Z" fill="#213A8F" fillOpacity="0.13" stroke="white" strokeWidth="4" />
            <path d="M199 30L430 47L411 123L219 112Z" fill="#213A8F" fillOpacity="0.26" stroke="white" strokeWidth="4" />
            <path d="M219 112L411 123L397 193L171 196Z" fill="#E5253E" fillOpacity="0.12" stroke="white" strokeWidth="4" />
            <g fill="#171A1F" stroke="white" strokeWidth="4">
              <circle cx="128" cy="104" r="8" />
              <circle cx="315" cy="76" r="8" />
              <circle cx="302" cy="157" r="8" />
            </g>
            <g fill="#171A1F" fillOpacity="0.45" fontSize="9" fontWeight="700">
              <text x="102" y="54">NORTH</text>
              <text x="296" y="48">EAST</text>
              <text x="276" y="188">SOUTH</text>
            </g>
          </>
        );
      case "risk":
        return (
          <>
            <path d="M0 151C83 111 134 185 219 144S376 107 480 151V220H0Z" fill="#213A8F" fillOpacity="0.18" />
            <path d="M0 177C83 137 134 211 219 170S376 133 480 177" fill="none" stroke="#213A8F" strokeOpacity="0.45" strokeWidth="3" />
            <path d="M0 47C90 18 156 69 246 40S394 24 480 55" fill="none" stroke="#E5253E" strokeOpacity="0.55" strokeDasharray="7 5" strokeWidth="3" />
            <g fill="#171A1F" stroke="white" strokeWidth="4">
              <circle cx="105" cy="101" r="8" />
              <circle cx="217" cy="163" r="8" />
              <circle cx="338" cy="129" r="8" />
              <circle cx="394" cy="78" r="8" />
            </g>
            <circle cx="217" cy="163" r="17" fill="none" stroke="#E5253E" strokeWidth="3" />
            <circle cx="338" cy="129" r="17" fill="none" stroke="#E5253E" strokeWidth="3" />
          </>
        );
    }
  })();

  return (
    <svg
      viewBox="0 0 480 220"
      role="img"
      aria-label={`${title} illustrative output`}
      data-visual-kind={kind}
      className="block h-full w-full"
    >
      <rect width="480" height="220" fill="#F4F4F0" />
      {grid}
      {content}
    </svg>
  );
}

export default function AnalysisLibraryPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] =
    useState<(typeof categoryFilters)[number]>("All");

  const visibleAnalyses = useMemo(() => {
    const term = query.trim().toLowerCase();

    return analysisLibrary.filter((analysis) => {
      if (category !== "All" && analysis.category !== category) return false;
      if (!term) return true;
      return [
        analysis.title,
        analysis.category,
        analysis.availability,
        analysis.plainEnglish,
        analysis.question,
        analysis.definition,
        analysis.inputs.join(" "),
        analysis.outputs.join(" "),
        analysis.example,
        analysis.limitation,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [category, query]);

  const readyCount = analysisLibrary.filter(
    (analysis) => analysis.availability === "Ready in workbench",
  ).length;

  return (
    <div className="min-h-screen bg-[#F3F2EE] text-ink">
      <div className="h-1 bg-[linear-gradient(90deg,#E5253E_0_22%,#213A8F_22%_66%,#171A1F_66%)]" />
      <header className="border-b border-black/10 bg-white">
        <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between px-6 lg:px-10">
          <Link href="/" className="flex items-center gap-4" aria-label="GeoSpatial Capabilities home">
            <img src="/geospatial-mark.svg" alt="" className="h-9 w-9" />
            <span className="h-7 w-px bg-black/15" />
            <span>
              <span className="block text-sm font-semibold tracking-tight">GeoSpatial Capabilities</span>
              <span className="block text-[9px] uppercase tracking-[0.16em] text-black/60">
                Analysis library
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/" className="btn-quiet hidden sm:inline-flex">
              Overview
            </Link>
            <Link href="/data-catalog" className="btn-quiet hidden md:inline-flex">
              Data catalog
            </Link>
            <Link href="/workbench" className="btn-primary">
              Open workbench
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="overflow-hidden border-b border-black/10 bg-white">
          <div className="mx-auto grid max-w-[1440px] items-center gap-12 px-6 py-16 lg:grid-cols-[0.85fr_1.15fr] lg:px-10 lg:py-20">
            <div>
              <p className="eyebrow">Method library</p>
              <h1 className="mt-4 max-w-4xl text-5xl font-semibold leading-[0.98] tracking-[-0.06em] sm:text-6xl">
                Know what to run and why.
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-7 text-black/65">
                Start with a management question. Each method explains the analysis in
                plain English, the evidence it needs, the output it produces and the
                limitation to carry into the recommendation.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#library" className="btn-primary min-h-11 px-5">
                  Browse analyses
                </a>
                <Link href="/data-catalog" className="btn-secondary min-h-11 px-5">
                  Find supporting data
                </Link>
              </div>
              <dl className="mt-10 grid max-w-2xl grid-cols-3 border-y border-black/10 py-5">
                <div className="border-r border-black/10 pr-4">
                  <dt className="text-3xl font-semibold tracking-[-0.04em]">
                    {analysisLibrary.length}
                  </dt>
                  <dd className="mt-1 text-[9px] uppercase tracking-[0.12em] text-black/60 sm:text-[10px]">
                    Methods in library
                  </dd>
                </div>
                <div className="border-r border-black/10 px-4">
                  <dt className="text-3xl font-semibold tracking-[-0.04em]">
                    {analysisCategories.length}
                  </dt>
                  <dd className="mt-1 text-[9px] uppercase tracking-[0.12em] text-black/60 sm:text-[10px]">
                    Decision categories
                  </dd>
                </div>
                <div className="pl-4">
                  <dt className="text-3xl font-semibold tracking-[-0.04em]">{readyCount}</dt>
                  <dd className="mt-1 text-[9px] uppercase tracking-[0.12em] text-black/60 sm:text-[10px]">
                    Available in workbench
                  </dd>
                </div>
              </dl>
              <p className="mt-3 max-w-2xl text-[11px] leading-5 text-black/50">
                The other {analysisLibrary.length - readyCount} methods are documented
                playbooks that require supporting project or third-party data.
              </p>
            </div>

            <div className="relative">
              <div className="absolute -right-16 -top-16 h-40 w-40 rounded-full border-[32px] border-primary/[0.04]" />
              <div className="relative overflow-hidden rounded-2xl border border-black/10 bg-[#F4F4F0] shadow-[0_24px_70px_rgba(23,26,31,0.12)]">
                <div className="flex items-center justify-between border-b border-black/10 bg-white px-5 py-4 sm:px-6">
                  <div>
                    <p className="text-sm font-semibold">White-space identification</p>
                    <p className="mt-1 text-[9px] uppercase tracking-[0.12em] text-black/60">
                      Illustrative method output
                    </p>
                  </div>
                  <span className="border border-primary/25 bg-primary/[0.06] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.08em] text-primary">
                    Ready now
                  </span>
                </div>
                <div className="h-[285px] sm:h-[330px]">
                  <AnalysisVisual kind="whitespace" title="White-space identification" />
                </div>
                <div className="grid grid-cols-3 border-t border-black/10 bg-white">
                  {[
                    ["42", "Areas screened"],
                    ["8", "Priority gaps"],
                    ["86.1", "Top score"],
                  ].map(([value, label], index) => (
                    <div
                      key={label}
                      className={`px-4 py-4 sm:px-5 ${index < 2 ? "border-r border-black/10" : ""}`}
                    >
                      <p className={`text-xl font-semibold ${index === 2 ? "text-accent" : ""}`}>
                        {value}
                      </p>
                      <p className="mt-1 text-[9px] uppercase tracking-[0.1em] text-black/60">
                        {label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="library"
          className="sticky top-0 z-20 scroll-mt-0 border-b border-black/10 bg-[#F3F2EE]/95 backdrop-blur"
        >
          <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-6 py-4 lg:px-10">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <label className="relative block w-full max-w-xl">
                <span className="sr-only">Search analyses</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 fill-none stroke-black/45"
                >
                  <circle cx="11" cy="11" r="6.5" strokeWidth="1.8" />
                  <path d="m16 16 4 4" strokeWidth="1.8" />
                </svg>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search a question, method, input, or output"
                  className="field h-11 pl-10"
                />
              </label>
              <p
                className="text-[10px] font-bold uppercase tracking-[0.12em] text-black/60"
                aria-live="polite"
              >
                {visibleAnalyses.length} analyses shown
              </p>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filter by decision group">
              {categoryFilters.map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setCategory(filter)}
                  aria-pressed={category === filter}
                  className={`min-h-9 shrink-0 rounded-full border px-4 text-[10px] font-bold uppercase tracking-[0.08em] transition ${
                    category === filter
                      ? "border-primary bg-primary text-white"
                      : "border-black/15 bg-white text-black/65 hover:border-black/30"
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1440px] px-6 py-12 lg:px-10 lg:py-16">
          <div className="mb-8 grid gap-px overflow-hidden rounded-xl border border-black/10 bg-black/10 md:grid-cols-3">
            {[
              ["Start with the question", "Choose the decision the team needs to support, not the map type."],
              ["Match the evidence", "Use the minimum inputs first, then add paid data only where it changes the decision."],
              ["Carry the limitation", "Keep the method, assumptions and caveat next to every output."],
            ].map(([title, copy], index) => (
              <article key={title} className="bg-white p-6">
                <span className="text-[10px] font-bold uppercase tracking-[0.13em] text-accent">
                  0{index + 1}
                </span>
                <h2 className="mt-5 text-lg font-semibold tracking-[-0.025em]">{title}</h2>
                <p className="mt-2 text-xs leading-5 text-black/65">{copy}</p>
              </article>
            ))}
          </div>

          {visibleAnalyses.length === 0 ? (
            <div className="border border-black/10 bg-white p-10">
              <h2 className="text-xl font-semibold">No matching analysis</h2>
              <p className="mt-2 text-sm text-black/65">
                Try a business question, input, output or another decision group.
              </p>
            </div>
          ) : (
            <div className="grid items-stretch gap-5 lg:grid-cols-2">
              {visibleAnalyses.map((analysis, index) => (
                <article
                  key={analysis.id}
                  id={analysis.id}
                  className="flex h-full scroll-mt-40 flex-col overflow-hidden rounded-xl border border-black/10 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
                >
                  <div className="relative h-[210px] overflow-hidden border-b border-black/10">
                    <AnalysisVisual kind={analysis.visual} title={analysis.title} />
                    <span className="absolute left-4 top-4 border border-black/10 bg-white/90 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.1em] text-black/65 backdrop-blur">
                      {analysis.visualLabel}
                    </span>
                    <span className="absolute right-4 top-4 text-[10px] font-bold tracking-[0.14em] text-black/25">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-6 sm:p-7">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-[9px] font-bold uppercase tracking-[0.13em] text-primary">
                        {analysis.category}
                      </p>
                      <span
                        className={`border px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.08em] ${availabilityClass(
                          analysis.availability,
                        )}`}
                      >
                        {analysis.availability}
                      </span>
                    </div>
                    <h2 className="mt-5 text-2xl font-semibold tracking-[-0.04em]">
                      {analysis.title}
                    </h2>
                    <div className="mt-5 border-l-2 border-accent pl-4">
                      <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-black/60">
                        In plain English
                      </p>
                      <p className="mt-2 text-base font-medium leading-6">
                        {analysis.plainEnglish}
                      </p>
                    </div>
                    <div className="mt-6">
                      <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-black/60">
                        Business question
                      </p>
                      <p className="mt-2 text-sm leading-6 text-black/65">
                        {analysis.question}
                      </p>
                    </div>

                    <details className="group mt-auto border-t border-black/10 pt-1">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 text-xs font-semibold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                        Definition, example and requirements
                        <span
                          aria-hidden="true"
                          className="grid h-7 w-7 place-items-center rounded-full border border-black/10 text-base font-normal text-black/60 transition group-open:rotate-45"
                        >
                          +
                        </span>
                      </summary>
                      <div className="grid gap-6 border-t border-black/10 pt-6 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.11em] text-black/60">
                            Definition
                          </p>
                          <p className="text-xs leading-5 text-black/65">{analysis.definition}</p>
                        </div>
                        <div>
                          <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.11em] text-black/60">
                            Minimum inputs
                          </p>
                          <ul className="space-y-2">
                            {analysis.inputs.map((input) => (
                              <li key={input} className="flex gap-2 text-xs leading-5 text-black/65">
                                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />
                                {input}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.11em] text-black/60">
                            Key outputs
                          </p>
                          <ul className="space-y-2">
                            {analysis.outputs.map((output) => (
                              <li key={output} className="flex gap-2 text-xs leading-5 text-black/65">
                                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" />
                                {output}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="sm:col-span-2">
                          <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.11em] text-black/60">
                            Example
                          </p>
                          <p className="text-xs leading-5 text-black/65">{analysis.example}</p>
                        </div>
                        <div className="border border-accent/15 bg-accent/[0.035] p-4 sm:col-span-2">
                          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-accent">
                            Important limitation
                          </p>
                          <p className="mt-2 text-xs leading-5 text-black/65">
                            {analysis.limitation}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2 sm:col-span-2">
                          <Link href="/data-catalog" className="btn-secondary">
                            Find the data
                          </Link>
                          {analysis.availability === "Ready in workbench" ? (
                            <Link href="/workbench" className="btn-primary">
                              Open workbench
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    </details>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="px-6 pb-8 lg:px-10">
          <div className="relative mx-auto max-w-[1360px] overflow-hidden rounded-[1.5rem] bg-primary px-7 py-14 text-white sm:px-12 lg:px-16 lg:py-16">
            <div
              aria-hidden="true"
              className="absolute -right-20 -top-36 h-[420px] w-[420px] rounded-full border-[80px] border-white/[0.05]"
            />
            <div className="relative flex flex-col justify-between gap-10 lg:flex-row lg:items-end">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/80">
                  Move from method to evidence
                </p>
                <h2 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.04] tracking-[-0.05em] sm:text-5xl">
                  Choose the analysis, then assemble the right data.
                </h2>
                <p className="mt-5 max-w-2xl text-sm leading-6 text-white/80">
                  Use the data catalog to locate official and commercial inputs, or open
                  the workbench for methods available today.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-3">
                <Link
                  href="/data-catalog"
                  className="inline-flex min-h-12 items-center justify-center rounded-md border border-white/30 px-5 text-sm font-semibold text-white transition hover:bg-white/[0.06]"
                >
                  Data catalog
                </Link>
                <Link
                  href="/workbench"
                  className="inline-flex min-h-12 items-center justify-center rounded-md bg-white px-5 text-sm font-semibold text-primary transition hover:bg-[#F3F2EE]"
                >
                  Open workbench
                </Link>
              </div>
            </div>
          </div>
        </section>

        <footer className="mx-auto flex max-w-[1440px] flex-col gap-4 px-6 py-9 text-[10px] uppercase tracking-[0.11em] text-black/60 sm:flex-row sm:justify-between lg:px-10">
          <span>
            Analysis library updated{" "}
            {new Date(`${analysisLibraryUpdated}T00:00:00`).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
          <span>Methods support decisions; case teams own recommendations</span>
        </footer>
      </main>
    </div>
  );
}
