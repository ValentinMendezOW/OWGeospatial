"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { dataCatalog, dataCatalogUpdated } from "@/lib/dataCatalog";

const regionFilters = ["All", "Americas", "Europe and EMEA", "Asia and global"] as const;

export default function DataCatalogPage() {
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<(typeof regionFilters)[number]>("All");

  const totalSources = dataCatalog.reduce(
    (total, geography) => total + geography.sources.length,
    0,
  );

  const visibleCatalog = useMemo(() => {
    const term = query.trim().toLowerCase();

    return dataCatalog
      .filter((geography) => region === "All" || geography.region === region)
      .map((geography) => ({
        ...geography,
        sources: geography.sources.filter((source) => {
          if (!term) return true;
          return [
            geography.name,
            geography.region,
            source.need,
            source.name,
            source.coverage,
            source.access,
            source.guardrail,
          ]
            .join(" ")
            .toLowerCase()
            .includes(term);
        }),
      }))
      .filter((geography) => geography.sources.length > 0);
  }, [query, region]);

  const visibleSourceCount = visibleCatalog.reduce(
    (total, geography) => total + geography.sources.length,
    0,
  );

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
              <span className="block text-[9px] uppercase tracking-[0.16em] text-black/40">
                Public data catalog
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/" className="btn-quiet hidden sm:inline-flex">
              Overview
            </Link>
            <Link href="/analysis-library" className="btn-quiet hidden md:inline-flex">
              Analysis library
            </Link>
            <Link href="/workbench" className="btn-primary">
              Open workbench
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="border-b border-black/10 bg-white">
          <div className="mx-auto grid max-w-[1440px] gap-10 px-6 py-16 lg:grid-cols-[1fr_0.7fr] lg:px-10 lg:py-20">
            <div>
              <p className="eyebrow">Source library</p>
              <h1 className="mt-4 max-w-4xl text-5xl font-semibold leading-[0.98] tracking-[-0.06em] sm:text-6xl">
                Public data by country and geography.
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-7 text-black/55">
                Official and public sources for population, business, transport,
                hazards, land, health, environment, imagery, and boundaries.
              </p>
            </div>
            <dl className="grid grid-cols-3 self-end border-y border-black/10 py-5">
              <div className="border-r border-black/10 pr-4">
                <dt className="text-2xl font-semibold">{dataCatalog.length}</dt>
                <dd className="mt-1 text-[9px] uppercase tracking-[0.12em] text-black/40">
                  Geographies
                </dd>
              </div>
              <div className="border-r border-black/10 px-4">
                <dt className="text-2xl font-semibold">{totalSources}</dt>
                <dd className="mt-1 text-[9px] uppercase tracking-[0.12em] text-black/40">
                  Source links
                </dd>
              </div>
              <div className="pl-4">
                <dt className="text-2xl font-semibold">Public</dt>
                <dd className="mt-1 text-[9px] uppercase tracking-[0.12em] text-black/40">
                  First choice
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="sticky top-0 z-20 border-b border-black/10 bg-[#F3F2EE]/95 backdrop-blur">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-6 py-4 lg:flex-row lg:items-center lg:justify-between lg:px-10">
            <label className="relative block w-full max-w-xl">
              <span className="sr-only">Search data sources</span>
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
                placeholder="Search country, source, layer, or access method"
                className="field h-11 pl-10"
              />
            </label>
            <div className="flex gap-2 overflow-x-auto pb-1 lg:pb-0" aria-label="Filter by region">
              {regionFilters.map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setRegion(filter)}
                  aria-pressed={region === filter}
                  className={`min-h-9 shrink-0 rounded-full border px-4 text-[10px] font-bold uppercase tracking-[0.08em] transition ${
                    region === filter
                      ? "border-primary bg-primary text-white"
                      : "border-black/15 bg-white text-black/55 hover:border-black/30"
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-[1440px] gap-10 px-6 py-12 lg:grid-cols-[220px_1fr] lg:px-10 lg:py-16">
          <aside className="hidden lg:block">
            <div className="sticky top-28">
              <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-black/35">
                {visibleSourceCount} sources shown
              </p>
              <nav className="mt-5 border-l border-black/15" aria-label="Catalog geographies">
                {visibleCatalog.map((geography) => (
                  <a
                    key={geography.id}
                    href={`#${geography.id}`}
                    className="block border-l-2 border-transparent py-1.5 pl-4 text-xs text-black/50 transition hover:border-accent hover:text-black"
                  >
                    {geography.name}
                    <span className="ml-1 text-black/25">{geography.sources.length}</span>
                  </a>
                ))}
              </nav>
            </div>
          </aside>

          <div className="min-w-0 space-y-10">
            {visibleCatalog.length === 0 ? (
              <div className="border border-black/10 bg-white p-10">
                <p className="text-xl font-semibold">No matching source</p>
                <p className="mt-2 text-sm text-black/50">
                  Try a country, agency, data type, or access method.
                </p>
              </div>
            ) : (
              visibleCatalog.map((geography) => (
                <section
                  key={geography.id}
                  id={geography.id}
                  className="scroll-mt-32 overflow-hidden border border-black/10 bg-white"
                >
                  <header className="flex flex-col gap-3 border-b border-black/10 px-5 py-5 sm:flex-row sm:items-end sm:justify-between sm:px-7">
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-primary">
                        {geography.region}
                      </p>
                      <h2 className="mt-2 text-2xl font-semibold tracking-[-0.035em]">
                        {geography.name}
                      </h2>
                      {geography.note ? (
                        <p className="mt-2 max-w-3xl text-xs leading-5 text-black/45">
                          {geography.note}
                        </p>
                      ) : null}
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-black/35">
                      {geography.sources.length} sources
                    </span>
                  </header>

                  <div className="hidden grid-cols-[0.8fr_1fr_1.35fr_1fr_1.3fr] gap-5 border-b border-black/10 bg-[#F7F7F4] px-7 py-3 text-[9px] font-bold uppercase tracking-[0.11em] text-black/35 xl:grid">
                    <span>Need</span>
                    <span>Official source</span>
                    <span>Coverage</span>
                    <span>Access</span>
                    <span>Watch before use</span>
                  </div>

                  <div className="divide-y divide-black/10">
                    {geography.sources.map((source, index) => (
                      <article
                        key={`${source.name}-${index}`}
                        className="grid gap-4 px-5 py-6 sm:px-7 xl:grid-cols-[0.8fr_1fr_1.35fr_1fr_1.3fr] xl:gap-5"
                      >
                        <div>
                          <p className="catalog-label xl:hidden">Need</p>
                          <p className="text-xs font-semibold leading-5">{source.need}</p>
                        </div>
                        <div>
                          <p className="catalog-label xl:hidden">Official source</p>
                          <a
                            href={source.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-start gap-1.5 text-xs font-semibold leading-5 text-primary underline decoration-primary/25 underline-offset-4 hover:decoration-primary"
                          >
                            {source.name}
                            <span aria-hidden="true" className="text-[10px]">
                              ↗
                            </span>
                          </a>
                        </div>
                        <div>
                          <p className="catalog-label xl:hidden">Coverage</p>
                          <p className="text-xs leading-5 text-black/55">{source.coverage}</p>
                        </div>
                        <div>
                          <p className="catalog-label xl:hidden">Access</p>
                          <p className="text-xs leading-5 text-black/55">{source.access}</p>
                        </div>
                        <div>
                          <p className="catalog-label xl:hidden">Watch before use</p>
                          <p className="text-xs leading-5 text-black/55">{source.guardrail}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>
        </section>

        <section className="border-t border-black/10 bg-white">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-6 py-8 text-xs leading-5 text-black/45 sm:flex-row sm:justify-between lg:px-10">
            <p>
              Source list checked against official documentation on{" "}
              {new Date(`${dataCatalogUpdated}T00:00:00`).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
              .
            </p>
            <p>Recheck vintage, endpoint status, access, and dataset terms before use.</p>
          </div>
        </section>
      </main>
    </div>
  );
}
