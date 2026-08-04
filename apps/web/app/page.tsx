import Link from "next/link";

const workflow = [
  {
    number: "01",
    title: "Frame the decision",
    copy: "Set the decision, geography, unit of analysis and acceptance criteria.",
  },
  {
    number: "02",
    title: "Assemble the evidence",
    copy: "Combine case data with official population, economy, mobility and risk layers.",
  },
  {
    number: "03",
    title: "Test the network",
    copy: "Measure coverage, overlap, access, clustering and white space.",
  },
  {
    number: "04",
    title: "Package the result",
    copy: "Export maps, metrics, methods, sources and limitations.",
  },
];

const projectPlays = [
  {
    title: "Growth strategy",
    question: "Which local markets warrant investment?",
    output: "Ranked micro-markets by demand, competition, access and risk.",
  },
  {
    title: "Network redesign",
    question: "Where should the footprint grow, shrink or move?",
    output: "Site actions based on coverage, overlap, economics and service.",
  },
  {
    title: "Due diligence",
    question: "What local risks sit beneath the target averages?",
    output: "Market upside, concentration risks and questions for management.",
  },
  {
    title: "Supply network",
    question: "Which facilities and lanes constrain service or cost?",
    output: "Facility and corridor priorities with quantified service impact.",
  },
  {
    title: "Asset resilience",
    question: "Which assets require action, insurance or deeper study?",
    output: "Asset triage by hazard, exposure, criticality and confidence.",
  },
  {
    title: "Location strategy",
    question: "Which locations offer the best talent-cost trade-off?",
    output: "Shortlist by talent, cost, access and operating risk.",
  },
];

const regions = [
  {
    label: "Americas",
    countries: "United States · Mexico · Canada · Brazil · Chile",
    coverage: "Census, establishments, labor, transport, hazards, health and environment",
  },
  {
    label: "Eurozone",
    countries: "Germany · France · Italy · Spain · Netherlands · Belgium · Austria · Ireland · Portugal · Finland · Greece",
    coverage: "Comparable Eurostat foundations plus official national detail",
  },
  {
    label: "Middle East",
    countries: "United Arab Emirates · Saudi Arabia",
    coverage: "National statistics, geospatial portals, planning, mobility and environment",
  },
  {
    label: "North Asia",
    countries: "Japan · South Korea",
    coverage: "Population meshes, business, transport, land, buildings and national base maps",
  },
];

const caseStudies = [
  {
    status: "Delivered",
    sector: "Retail banking",
    title: "Branch footprint strategy",
    description:
      "Designed a branch network plan for a leading Mexican retail bank, identifying closure candidates, priority openings and coverage gaps.",
  },
  {
    status: "Delivered",
    sector: "Banking M&A",
    title: "Post-acquisition consolidation",
    description:
      "Assessed branch overlap and consolidation options for a global bank acquiring a smaller regional institution, shaping the future combined network.",
  },
  {
    status: "Delivered",
    sector: "Banking real estate",
    title: "Real estate portfolio divestment",
    description:
      "Built a real-estate divestment strategy for a bank, estimating asset-level NPV and potential cash proceeds, grouping buildings into divestment portfolios and mapping them to support regional sequencing.",
  },
  {
    status: "Delivered",
    sector: "Telecommunications",
    title: "Competitive footprint diligence",
    description:
      "Built map-based views for a telecommunications due diligence, comparing a partner footprint with leading competitors across priority markets.",
  },
  {
    status: "Proposal",
    sector: "Nonprofit financial services",
    title: "Phased network reopening",
    description:
      "Proposed a phased reopening plan for a Mexican nonprofit pawn lender and private-assistance institution following operational disruption.",
  },
  {
    status: "Proposal",
    sector: "Cinema exhibition",
    title: "Location performance diagnostic",
    description:
      "Assessed underperforming cinema locations, isolating external sociodemographic factors that could be reducing local demand.",
  },
  {
    status: "Proposal",
    sector: "Competitive intelligence",
    title: "Digital competitor footprint",
    description:
      "Mapped competitor locations across Brazil using public website information collected through compliant web extraction.",
  },
  {
    status: "Proposal",
    sector: "UAE financial services",
    title: "One-day competitor scan",
    description:
      "Turned around an RFP response in one day, mapping nearby competitors for a UAE financial institution and packaging the analysis in a Streamlit app.",
  },
  {
    status: "Asset",
    sector: "US retail banking",
    title: "Branch growth visualizer",
    description:
      "Built a US branch network visualizer combining drive-time isochrones, branch deposits and S-curve analysis to assess local growth prospects.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[#F3F2EE] text-ink">
      <div className="h-1 bg-[linear-gradient(90deg,#E5253E_0_18%,#213A8F_18%_62%,#171A1F_62%)]" />
      <header className="mx-auto flex h-20 max-w-[1440px] items-center justify-between px-6 lg:px-10">
        <Link href="/" className="flex items-center gap-4" aria-label="OW GeoSpatial home">
          <img src="/ow-geospatial-mark.svg" alt="" className="h-9 w-9" />
          <span className="h-7 w-px bg-black/15" />
          <span>
            <span className="block text-sm font-semibold tracking-tight">OW GeoSpatial</span>
            <span className="block text-[9px] uppercase tracking-[0.16em] text-black/40">
              Internal decision platform
            </span>
          </span>
        </Link>
        <nav className="hidden items-center gap-7 text-xs font-semibold text-black/55 lg:flex" aria-label="Primary">
          <a className="transition hover:text-black" href="#approach">
            How it works
          </a>
          <a className="transition hover:text-black" href="#how-it-helps">
            Applications
          </a>
          <Link className="transition hover:text-black" href="/analysis-library">
            Analysis library
          </Link>
          <Link className="transition hover:text-black" href="/data-catalog">
            Data catalog
          </Link>
          <a className="transition hover:text-black" href="#experience">
            Experience
          </a>
        </nav>
        <div className="flex items-center gap-3">
          <span className="hidden rounded-full border border-black/10 bg-white/70 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-black/45 sm:block">
            Oliver Wyman internal
          </span>
          <Link
            href="/workbench"
            className="inline-flex min-h-10 items-center gap-2 rounded-md border border-black/10 bg-white/60 px-4 text-xs font-semibold text-black/55 transition hover:border-black/20 hover:bg-white hover:text-black"
          >
            Open workbench
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </header>

      <main>
        <section className="mx-auto grid min-h-[calc(100vh-84px)] max-w-[1440px] items-center gap-12 px-6 py-14 lg:grid-cols-[0.9fr_1.1fr] lg:px-10 lg:py-20">
          <div className="max-w-3xl">
            <p className="eyebrow">OW GeoSpatial | Internal platform</p>
            <h1 className="mt-5 text-[3.15rem] font-semibold leading-[0.98] tracking-[-0.06em] sm:text-[4.35rem] lg:text-[5rem]">
              Location evidence
              <span className="block text-owblue">built for the case.</span>
            </h1>
            <p className="mt-7 max-w-2xl text-base leading-7 text-black/60 sm:text-lg sm:leading-8">
              Clean location data, test coverage and overlap, identify gaps, and
              package the result with methods and source lineage.
            </p>
            <div className="mt-9 grid max-w-2xl gap-3 sm:grid-cols-2">
              <Link
                href="/data-catalog"
                className="inline-flex min-h-20 items-center justify-between rounded-md border border-owblue bg-owblue px-6 text-base font-semibold text-white transition hover:bg-[#182F7A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-owblue"
              >
                Data catalog
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/analysis-library"
                className="inline-flex min-h-20 items-center justify-between rounded-md border border-ink bg-ink px-6 text-base font-semibold text-white transition hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                Analysis library
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/workbench"
                className="inline-flex min-h-12 items-center justify-between rounded-md border border-black/10 bg-black/[0.035] px-6 text-sm font-semibold text-black/55 transition hover:border-black/20 hover:bg-black/[0.06] hover:text-black sm:col-span-2"
              >
                Open analysis workbench
                <span aria-hidden="true">→</span>
              </Link>
            </div>
            <dl className="mt-12 grid max-w-2xl grid-cols-3 border-y border-black/10 py-5">
              {[
                ["Public first", "Official data"],
                ["Case ready", "Repeatable methods"],
                ["Traceable", "Sources and caveats"],
              ].map(([value, label]) => (
                <div key={value} className="border-r border-black/10 px-4 first:pl-0 last:border-0">
                  <dt className="text-lg font-semibold tracking-tight">{value}</dt>
                  <dd className="mt-1 text-[10px] uppercase tracking-[0.11em] text-black/40">
                    {label}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative mx-auto w-full max-w-[650px]">
            <div className="relative overflow-hidden rounded-xl border border-black/15 bg-white shadow-[0_24px_70px_rgba(23,26,31,0.14)]">
              <div className="h-1 bg-owblue" />
              <div className="flex items-center justify-between border-b border-black/10 bg-white px-5 py-4 sm:px-6">
                <div>
                  <p className="text-sm font-semibold">Dallas footprint review</p>
                  <p className="mt-0.5 text-[9px] uppercase tracking-[0.12em] text-black/35">
                    76 locations | 3 km screen | Demo data
                  </p>
                </div>
                <span className="border border-owblue/25 bg-owblue/[0.05] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.08em] text-owblue">
                  Illustrative
                </span>
              </div>
              <svg
                viewBox="0 0 700 500"
                role="img"
                aria-label="Illustrative location portfolio map"
                className="block h-auto w-full"
              >
                <rect width="700" height="500" fill="#ECECE7" />
                <g fill="#E2E3DD" stroke="#D2D4CD" strokeWidth="1">
                  <path d="M0 0H180L155 115L0 145Z" />
                  <path d="M180 0H390L360 105L155 115Z" />
                  <path d="M390 0H700V110L540 135L360 105Z" />
                  <path d="M0 145L155 115L250 235L130 310L0 285Z" />
                  <path d="M155 115L360 105L430 225L250 235Z" />
                  <path d="M360 105L540 135L590 275L430 225Z" />
                  <path d="M540 135L700 110V305L590 275Z" />
                  <path d="M0 285L130 310L190 500H0Z" />
                  <path d="M130 310L250 235L430 225L400 390L190 500Z" />
                  <path d="M430 225L590 275L540 425L400 390Z" />
                  <path d="M590 275L700 305V500H540L540 425Z" />
                </g>
                <g stroke="#FFFFFF" strokeWidth="10" fill="none" opacity="0.95">
                  <path d="M-20 140C120 170 225 115 355 165S540 235 735 155" />
                  <path d="M10 455C145 365 245 345 330 265S520 125 720 45" />
                  <path d="M125-20C125 115 195 210 170 330S110 435 115 520" />
                  <path d="M545-20C500 115 555 210 535 320S470 435 465 520" />
                </g>
                <path
                  d="M175 95L405 62L588 170L560 388L340 458L132 340Z"
                  fill="#213A8F"
                  fillOpacity="0.09"
                  stroke="#213A8F"
                  strokeWidth="4"
                />
                <g fill="#E5253E" fillOpacity="0.1" stroke="#E5253E" strokeWidth="3">
                  <circle cx="225" cy="188" r="58" />
                  <circle cx="342" cy="231" r="58" />
                  <circle cx="470" cy="176" r="58" />
                  <circle cx="471" cy="325" r="58" />
                  <circle cx="267" cy="349" r="58" />
                </g>
                <g fill="#171A1F" stroke="#FFFFFF" strokeWidth="6">
                  <circle cx="225" cy="188" r="9" />
                  <circle cx="342" cy="231" r="9" />
                  <circle cx="470" cy="176" r="9" />
                  <circle cx="471" cy="325" r="9" />
                  <circle cx="267" cy="349" r="9" />
                </g>
                <g fill="#213A8F" stroke="#FFFFFF" strokeWidth="6">
                  <circle cx="557" cy="245" r="11" />
                  <circle cx="166" cy="279" r="11" />
                </g>
                <g fill="#171A1F" fontFamily="Arial, sans-serif" fontSize="10" fontWeight="700" letterSpacing="1.4" opacity="0.42">
                  <text x="40" y="55">NORTH</text>
                  <text x="595" y="450">SOUTH</text>
                </g>
              </svg>
              <dl className="grid grid-cols-3 border-t border-black/10 bg-white">
                {[
                  ["7", "Clusters"],
                  ["31%", "Coverage overlap"],
                  ["82.4", "Top gap score"],
                ].map(([value, label], index) => (
                  <div
                    key={label}
                    className={`px-4 py-4 sm:px-5 ${index < 2 ? "border-r border-black/10" : ""}`}
                  >
                    <dt className={`text-xl font-semibold ${index === 2 ? "text-owred" : "text-ink"}`}>
                      {value}
                    </dt>
                    <dd className="mt-1 text-[9px] uppercase tracking-[0.11em] text-black/40">
                      {label}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        <section id="approach" className="bg-white">
          <div className="mx-auto max-w-[1440px] px-6 py-24 lg:px-10 lg:py-32">
            <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:gap-20">
              <div>
                <p className="eyebrow">Analysis workflow</p>
                <h2 className="mt-4 max-w-xl text-4xl font-semibold leading-[1.03] tracking-[-0.05em] sm:text-5xl">
                  From question to recommendation.
                </h2>
                <p className="mt-6 max-w-lg text-sm leading-6 text-black/55">
                  Define the decision, source the data, run the analysis and record its
                  limits.
                </p>
              </div>
              <ol className="grid gap-px overflow-hidden rounded-2xl border border-black/10 bg-black/10 sm:grid-cols-2">
                {workflow.map((step) => (
                  <li key={step.number} className="min-h-56 bg-[#F8F8F5] p-7 sm:p-8">
                    <span className="block text-[2.75rem] font-semibold leading-none tracking-[-0.06em] text-owred">
                      {step.number}
                    </span>
                    <h3 className="mt-10 text-xl font-semibold tracking-[-0.03em]">
                      {step.title}
                    </h3>
                    <p className="mt-3 max-w-xs text-sm leading-6 text-black/50">{step.copy}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section id="how-it-helps" className="mx-auto max-w-[1440px] px-6 py-24 lg:px-10 lg:py-32">
          <div className="flex flex-col justify-between gap-6 border-b border-black/15 pb-9 lg:flex-row lg:items-end">
            <div>
              <p className="eyebrow">Project applications</p>
              <h2 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.03] tracking-[-0.05em] sm:text-5xl">
                Six recurring decisions. One analytical workflow.
              </h2>
            </div>
            <p className="max-w-md text-sm leading-6 text-black/55">
              Each application links a management question to a specific output.
            </p>
          </div>

          <div className="mt-10 grid gap-px overflow-hidden border border-black/10 bg-black/10 md:grid-cols-2 lg:grid-cols-3">
            {projectPlays.map((play, index) => (
              <article
                key={play.title}
                className="group flex min-h-[310px] flex-col bg-[#F8F8F5] p-7 transition hover:bg-white sm:p-8"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-owblue">
                    0{index + 1}
                  </span>
                  <span className="h-2 w-2 bg-owred" aria-hidden="true" />
                </div>
                <h3 className="mt-10 text-xl font-semibold tracking-[-0.035em]">{play.title}</h3>
                <p className="mt-4 text-xl font-medium leading-7 tracking-[-0.025em]">
                  {play.question}
                </p>
                <div className="mt-auto border-t border-black/10 pt-5">
                  <p className="text-[9px] font-bold uppercase tracking-[0.13em] text-black/35">
                    Decision output
                  </p>
                  <p className="mt-2 text-sm leading-6 text-black/60">{play.output}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="coverage" className="bg-ink text-white">
          <div className="mx-auto max-w-[1440px] px-6 py-24 lg:px-10 lg:py-32">
            <div className="grid gap-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-24">
              <div className="lg:sticky lg:top-12 lg:self-start">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9FB1F1]">
                  Geospatial data advisor
                </p>
                <h2 className="mt-5 max-w-xl text-4xl font-semibold leading-[1.03] tracking-[-0.05em] sm:text-5xl">
                  Find the right data for the map.
                </h2>
                <p className="mt-6 max-w-xl text-sm leading-6 text-white/55">
                  Describe the decision and geography. The companion ChatGPT skill
                  returns the map design, official sources, join keys, access
                  requirements and limits.
                </p>
                <Link
                  href="/data-catalog"
                  className="mt-7 inline-flex min-h-10 items-center gap-2 border border-white/25 px-4 text-xs font-semibold text-white transition hover:border-white/50 hover:bg-white/[0.05]"
                >
                  Open the full data catalog
                  <span aria-hidden="true">→</span>
                </Link>
                <div className="mt-9 rounded-xl border border-white/15 bg-white/[0.04] p-6">
                  <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-white/40">
                    Example prompt
                  </p>
                  <p className="mt-3 text-base leading-7 text-white/85">
                    “Show where a Brazilian healthcare network can expand while keeping
                    drive-time access equitable and avoiding flood exposure.”
                  </p>
                  <p className="mt-5 text-xs leading-5 text-white/45">
                    Output: primary map specification, source-by-source acquisition plan,
                    analysis sequence, rights and decision caveats.
                  </p>
                </div>
              </div>

              <div className="divide-y divide-white/15 border-y border-white/15">
                {regions.map((region, index) => (
                  <article key={region.label} className="grid gap-4 py-8 sm:grid-cols-[56px_1fr] sm:py-9">
                    <span className="text-[10px] font-bold tracking-[0.14em] text-[#9FB1F1]">
                      0{index + 1}
                    </span>
                    <div>
                      <h3 className="text-2xl font-semibold tracking-[-0.03em]">{region.label}</h3>
                      <p className="mt-3 text-sm leading-6 text-white/75">{region.countries}</p>
                      <p className="mt-3 max-w-2xl text-xs leading-5 text-white/40">
                        {region.coverage}
                      </p>
                    </div>
                  </article>
                ))}
                <article className="grid gap-4 py-8 sm:grid-cols-[56px_1fr] sm:py-9">
                  <span className="text-[10px] font-bold tracking-[0.14em] text-[#9FB1F1]">05</span>
                  <div>
                    <h3 className="text-2xl font-semibold tracking-[-0.03em]">Global fallback</h3>
                    <p className="mt-3 text-sm leading-6 text-white/75">
                      OpenStreetMap · GHSL · World Bank · Copernicus · NASA · Landsat · WorldPop
                    </p>
                    <p className="mt-3 max-w-2xl text-xs leading-5 text-white/40">
                      Harmonized screening layers when comparability matters, always
                      separated from official local evidence.
                    </p>
                  </div>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-white">
          <div className="mx-auto max-w-[1440px] px-6 py-24 lg:px-10 lg:py-32">
            <div className="grid gap-14 lg:grid-cols-[1fr_1fr] lg:items-end">
              <div>
                <p className="eyebrow">Built for the working team</p>
                <h2 className="mt-4 max-w-2xl text-4xl font-semibold leading-[1.03] tracking-[-0.05em] sm:text-5xl">
                  Repeatable analysis with recorded assumptions.
                </h2>
              </div>
              <p className="max-w-xl text-sm leading-6 text-black/55 lg:justify-self-end">
                The workbench handles recurring steps. The case team owns the
                recommendation.
              </p>
            </div>

            <div className="mt-16 grid gap-px overflow-hidden rounded-2xl border border-black/10 bg-black/10 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Source record", "Source, vintage, CRS, transformations and assumptions stay with the output."],
                ["Public sources", "Paid inputs are requested only when public data leaves a named gap."],
                ["Evidence limits", "Screening, modeled and legal evidence are labeled separately."],
                ["Export package", "Maps, metrics and methods leave the workbench in one package."],
              ].map(([title, copy]) => (
                <article key={title} className="bg-[#F8F8F5] p-7 lg:min-h-52 lg:p-8">
                  <div className="h-1 w-8 bg-owred" />
                  <h3 className="mt-9 text-lg font-semibold tracking-[-0.025em]">{title}</h3>
                  <p className="mt-3 text-xs leading-5 text-black/50">{copy}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="experience" className="mx-auto max-w-[1440px] px-6 py-24 lg:px-10 lg:py-32">
          <div className="flex flex-col justify-between gap-6 border-b border-black/15 pb-9 lg:flex-row lg:items-end">
            <div>
              <p className="eyebrow">Selected experience</p>
              <h2 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.03] tracking-[-0.05em] sm:text-5xl">
                Geospatial analysis applied to live client questions.
              </h2>
            </div>
            <p className="max-w-md text-sm leading-6 text-black/55">
              Anonymized examples from delivered work and proposal development.
            </p>
          </div>

          <div className="mt-10 grid gap-px overflow-hidden border border-black/10 bg-black/10 md:grid-cols-2 lg:grid-cols-3">
            {caseStudies.map((caseStudy, index) => (
              <article
                key={caseStudy.title}
                className="flex min-h-[285px] flex-col bg-white p-7 sm:p-8"
              >
                <div className="flex items-center justify-between gap-4">
                  <span
                    className={`px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.1em] ${
                      caseStudy.status === "Delivered"
                        ? "bg-owblue text-white"
                        : caseStudy.status === "Asset"
                          ? "bg-owred text-white"
                          : "border border-black/15 text-black/45"
                    }`}
                  >
                    {caseStudy.status}
                  </span>
                  <span className="text-[10px] font-semibold tracking-[0.12em] text-black/25">
                    0{index + 1}
                  </span>
                </div>
                <p className="mt-10 text-[9px] font-bold uppercase tracking-[0.13em] text-owred">
                  {caseStudy.sector}
                </p>
                <h3 className="mt-3 text-2xl font-semibold tracking-[-0.04em]">
                  {caseStudy.title}
                </h3>
                <p className="mt-auto border-t border-black/10 pt-5 text-sm leading-6 text-black/55">
                  {caseStudy.description}
                </p>
              </article>
            ))}
          </div>

          <p className="mt-5 text-[10px] leading-5 text-black/40">
            Client references are anonymized. Proposal work is labeled separately from
            delivered engagements. Asset identifies a reusable internal analytical tool.
          </p>
        </section>

        <section className="px-6 py-6 lg:px-10">
          <div className="relative mx-auto max-w-[1360px] overflow-hidden rounded-[1.5rem] bg-owblue px-7 py-16 text-white sm:px-12 lg:px-16 lg:py-20">
            <div
              aria-hidden="true"
              className="absolute -right-20 -top-36 h-[420px] w-[420px] rounded-full border-[80px] border-white/[0.05]"
            />
            <div className="relative flex flex-col justify-between gap-10 lg:flex-row lg:items-end">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">
                  Start an analysis
                </p>
                <h2 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.04] tracking-[-0.05em] sm:text-5xl">
                  Upload the footprint and test a decision.
                </h2>
              </div>
              <Link
                href="/workbench"
                className="inline-flex min-h-12 shrink-0 items-center justify-center gap-3 rounded-md bg-white px-6 text-sm font-semibold text-owblue transition hover:bg-[#F3F2EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Open the workbench
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-[1440px] flex-col gap-4 px-6 py-10 text-[10px] uppercase tracking-[0.12em] text-black/35 sm:flex-row sm:items-center sm:justify-between lg:px-10">
        <span>OW GeoSpatial · Internal Oliver Wyman capability</span>
        <span>Screening evidence · Validate before client use</span>
      </footer>
    </div>
  );
}
