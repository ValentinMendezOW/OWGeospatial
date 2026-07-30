export const analysisCategories = [
  "Coverage and access",
  "Network optimization",
  "Growth and site selection",
  "Competitive intelligence",
  "Customers and territories",
  "Risk and resilience",
] as const;

export type AnalysisCategory = (typeof analysisCategories)[number];

export type AnalysisAvailability =
  | "Ready in workbench"
  | "Ready with supporting data"
  | "Decision playbook";

export type AnalysisVisual =
  | "coverage"
  | "access"
  | "overlap"
  | "cannibalization"
  | "whitespace"
  | "ranking"
  | "consolidation"
  | "competitors"
  | "curve"
  | "clusters"
  | "flows"
  | "territories"
  | "risk";

export interface AnalysisMethod {
  id: string;
  title: string;
  category: AnalysisCategory;
  availability: AnalysisAvailability;
  visual: AnalysisVisual;
  visualLabel: string;
  plainEnglish: string;
  question: string;
  definition: string;
  inputs: string[];
  outputs: string[];
  example: string;
  limitation: string;
}

export const analysisLibraryUpdated = "2026-07-30";

export const analysisLibrary: AnalysisMethod[] = [
  {
    id: "network-coverage",
    title: "Network coverage",
    category: "Coverage and access",
    availability: "Ready in workbench",
    visual: "coverage",
    visualLabel: "Coverage gaps",
    plainEnglish:
      "See how much of a defined area falls within the current network's screening radius.",
    question:
      "Which areas sit inside the current footprint, and where are the geographic gaps?",
    definition:
      "Builds equal straight-line radius buffers around locations, dissolves them and compares the union with the analysis extent.",
    inputs: ["Current locations", "Analysis radius", "Target boundary, optional"],
    outputs: ["Covered and uncovered area", "Area coverage percentage", "Dissolved coverage layer"],
    example:
      "Screen how much of a metropolitan service area lies within 3 km of the current clinic network.",
    limitation:
      "Straight-line radius coverage does not represent travel time, demand, customer preference or available capacity.",
  },
  {
    id: "drive-time-accessibility",
    title: "Drive-time accessibility",
    category: "Coverage and access",
    availability: "Ready with supporting data",
    visual: "access",
    visualLabel: "Travel-time bands",
    plainEnglish:
      "Show what people can reach in a realistic amount of travel time.",
    question:
      "How accessible is each location, and which communities face the longest journeys?",
    definition:
      "Builds road-network isochrones around locations and summarizes demand or population inside each travel-time band.",
    inputs: ["Locations", "Road network or routing API", "Travel mode", "Population or demand"],
    outputs: ["Isochrones", "Population by time band", "Access gap ranking"],
    example:
      "Compare 10, 20 and 30-minute access to hospitals across urban and peri-urban communities.",
    limitation:
      "Travel times depend on routing assumptions and may not capture congestion, schedules or local barriers.",
  },
  {
    id: "catchment-overlap",
    title: "Catchment overlap",
    category: "Network optimization",
    availability: "Ready in workbench",
    visual: "overlap",
    visualLabel: "Shared catchments",
    plainEnglish:
      "Find location buffers that cover much of the same geographic area.",
    question:
      "Where does the network duplicate coverage, and which locations have distinct reach?",
    definition:
      "Measures the intersection area and overlap ratio for each pair of equal-radius location buffers.",
    inputs: ["Current locations", "Analysis radius", "Location identifiers"],
    outputs: ["Overlap area", "Pairwise overlap percentage", "Overlap geometries and pairs"],
    example:
      "Identify stores whose 3 km screening buffers overlap enough to warrant a deeper network review.",
    limitation:
      "Circular-buffer overlap is a proximity screen, not an observed trade area or a measure of shared demand.",
  },
  {
    id: "cannibalization-screening",
    title: "Cannibalization screening",
    category: "Network optimization",
    availability: "Ready in workbench",
    visual: "cannibalization",
    visualLabel: "Transfer risk",
    plainEnglish:
      "Estimate where a new or nearby location may shift demand rather than create growth.",
    question:
      "Which existing locations are most exposed when another site opens or changes?",
    definition:
      "Combines pairwise radius-buffer overlap and distance into a directional score using defined risk thresholds.",
    inputs: ["Existing and candidate sites", "Analysis radius", "Risk thresholds"],
    outputs: ["Pairwise risk flags", "Overlap metrics", "Exposed locations"],
    example:
      "Screen whether proposed cinema openings are likely to draw from an existing venue's local audience.",
    limitation:
      "This is not a sales forecast and does not estimate brand switching or customer loyalty.",
  },
  {
    id: "white-space-identification",
    title: "White-space identification",
    category: "Growth and site selection",
    availability: "Ready in workbench",
    visual: "whitespace",
    visualLabel: "Opportunity cells",
    plainEnglish:
      "Find attractive areas where demand is high but current coverage is weak.",
    question:
      "Where could the network expand without simply duplicating what already exists?",
    definition:
      "Ranks grid cells or small areas using coverage gaps, demand signals and optional competitor pressure.",
    inputs: ["Current locations", "Demand layer", "Analysis boundary", "Competitors, optional"],
    outputs: ["Ranked opportunity areas", "Component scores", "White-space map"],
    example:
      "Prioritize neighborhoods for new clinics using population need, current access and nearby providers.",
    limitation:
      "A high score identifies an area for investigation, not a parcel-level site recommendation.",
  },
  {
    id: "site-suitability-scoring",
    title: "Site suitability scoring",
    category: "Growth and site selection",
    availability: "Ready with supporting data",
    visual: "ranking",
    visualLabel: "Candidate ranking",
    plainEnglish:
      "Compare candidate locations using the same decision criteria and weights.",
    question:
      "Which candidate best balances demand, competition, access, cost and risk?",
    definition:
      "Normalizes selected criteria, applies agreed weights and ranks candidate sites with component-level transparency.",
    inputs: ["Candidate sites", "Decision criteria", "Criterion weights", "Constraint layers"],
    outputs: ["Candidate ranking", "Scorecard", "Sensitivity view"],
    example:
      "Rank warehouse options using customer access, highway connectivity, labor supply, cost and flood exposure.",
    limitation:
      "Rankings reflect the chosen criteria and weights, so sensitivity testing and commercial validation are essential.",
  },
  {
    id: "footprint-rationalization",
    title: "Footprint rationalization",
    category: "Network optimization",
    availability: "Decision playbook",
    visual: "ranking",
    visualLabel: "Action shortlist",
    plainEnglish:
      "Identify locations to protect, improve, relocate or remove from the footprint.",
    question:
      "Which sites merit deeper closure review, and what service would be lost?",
    definition:
      "Combines performance, catchment redundancy, customer migration options, strategic role and implementation constraints.",
    inputs: ["Location economics", "Customer or demand data", "Network catchments", "Strategic constraints"],
    outputs: ["Site action shortlist", "Coverage impact", "Migration options"],
    example:
      "Prioritize stores and service centers for investment, relocation or closure while protecting critical coverage.",
    limitation:
      "The analysis supports a management decision but cannot replace operational, regulatory and stakeholder review.",
  },
  {
    id: "network-consolidation",
    title: "Network consolidation",
    category: "Network optimization",
    availability: "Decision playbook",
    visual: "consolidation",
    visualLabel: "Combined network",
    plainEnglish:
      "Design a smaller combined network while preserving customers and strategic reach.",
    question:
      "After a merger or redesign, which locations should remain, combine, relocate or close?",
    definition:
      "Tests alternative network scenarios using overlap, capacity, economics, customer migration and coverage retention.",
    inputs: ["Both location networks", "Performance and capacity", "Customer demand", "Operating constraints"],
    outputs: ["Scenario comparison", "Site actions", "Retained coverage"],
    example:
      "Assess the future branch footprint after a global bank acquires a smaller regional institution.",
    limitation:
      "Real-estate obligations, integration costs and local execution constraints must be modeled separately.",
  },
  {
    id: "competitor-proximity-density",
    title: "Competitor proximity and density",
    category: "Competitive intelligence",
    availability: "Ready with supporting data",
    visual: "competitors",
    visualLabel: "Competitive intensity",
    plainEnglish:
      "Show where competitors are concentrated and how close they are to each location.",
    question:
      "Where is competitive pressure highest, and which markets are less contested?",
    definition:
      "Calculates nearest competitors, counts within defined catchments and density by market or small area.",
    inputs: ["Own locations", "Competitor locations", "Catchment rule", "Market boundaries"],
    outputs: ["Nearest competitor", "Density metrics", "Competitive heat map"],
    example:
      "Map the closest competing financial institutions for a one-day RFP response in the UAE.",
    limitation:
      "A location count does not measure competitor scale, quality, capacity or market share.",
  },
  {
    id: "market-potential-penetration",
    title: "Market potential and penetration",
    category: "Growth and site selection",
    availability: "Ready with supporting data",
    visual: "whitespace",
    visualLabel: "Demand versus presence",
    plainEnglish:
      "Compare how attractive a market is with how much presence the business has today.",
    question:
      "Which markets are underpenetrated relative to their demand potential?",
    definition:
      "Benchmarks network presence, customers or sales against an addressable-demand estimate at a consistent geography.",
    inputs: ["Market demand", "Own presence or sales", "Market boundaries", "Peer benchmark, optional"],
    outputs: ["Penetration rate", "Potential gap", "Market ranking"],
    example:
      "Compare local demand and distribution reach to identify underpenetrated telecommunications markets.",
    limitation:
      "Demand proxies must be calibrated to the business model and should not be treated as revenue forecasts.",
  },
  {
    id: "growth-potential-s-curve",
    title: "Growth potential and S-curve",
    category: "Growth and site selection",
    availability: "Decision playbook",
    visual: "curve",
    visualLabel: "Maturity curve",
    plainEnglish:
      "Estimate whether a local network is still building momentum or approaching maturity.",
    question:
      "How much growth may remain as the network adds presence in a market?",
    definition:
      "Relates network scale or local presence to an observed performance outcome using a calibrated saturation curve.",
    inputs: ["Historical network size", "Performance history", "Market attributes", "Comparable markets"],
    outputs: ["Growth curve", "Maturity position", "Scenario range"],
    example:
      "Assess branch growth prospects using local deposits, branch count and comparable metropolitan markets.",
    limitation:
      "The curve is descriptive unless supported by sufficient history and a defensible causal model.",
  },
  {
    id: "location-clustering-outliers",
    title: "Location clustering and outliers",
    category: "Competitive intelligence",
    availability: "Ready in workbench",
    visual: "clusters",
    visualLabel: "Proximity clusters",
    plainEnglish:
      "Group nearby locations to reveal dense networks and isolated sites.",
    question:
      "Where does the network form proximity clusters, and which locations sit outside them?",
    definition:
      "Uses a distance-based clustering method to group nearby points without imposing administrative boundaries.",
    inputs: ["Point locations", "Cluster distance", "Minimum cluster size"],
    outputs: ["Cluster membership", "Cluster summary", "Outlier locations"],
    example:
      "Compare a telecommunications partner footprint with competitor clusters during commercial due diligence.",
    limitation:
      "Results depend on the selected distance and minimum size and do not explain why a cluster exists.",
  },
  {
    id: "customer-origin-trade-areas",
    title: "Customer origin and trade areas",
    category: "Customers and territories",
    availability: "Ready with supporting data",
    visual: "flows",
    visualLabel: "Observed trade area",
    plainEnglish:
      "Show where each location's customers actually come from.",
    question:
      "What is the observed catchment of each site, and how do customers cross market boundaries?",
    definition:
      "Aggregates customer origins or trips by destination and derives trade areas from observed contribution thresholds.",
    inputs: ["Customer or trip origins", "Destination location", "Volume or value", "Small-area boundaries"],
    outputs: ["Origin flows", "Primary trade area", "Customer concentration"],
    example:
      "Define cinema trade areas from anonymized customer origins instead of relying only on circular buffers.",
    limitation:
      "Customer-level data requires privacy controls, aggregation and a clear statement of sampling bias.",
  },
  {
    id: "territory-design",
    title: "Territory design and workload balancing",
    category: "Customers and territories",
    availability: "Decision playbook",
    visual: "territories",
    visualLabel: "Balanced territories",
    plainEnglish:
      "Divide a market into practical territories with a fair distribution of work or opportunity.",
    question:
      "How should areas be assigned so teams can serve them efficiently and with balanced potential?",
    definition:
      "Groups contiguous small areas under workload, travel-time, capacity and ownership constraints.",
    inputs: ["Demand by small area", "Team or facility locations", "Capacity", "Contiguity and ownership rules"],
    outputs: ["Territory boundaries", "Workload balance", "Travel and exception metrics"],
    example:
      "Redesign field-sales territories while preserving key account ownership and reducing travel.",
    limitation:
      "Operational ownership and local knowledge should be reviewed before territories are implemented.",
  },
  {
    id: "geographic-risk-exposure",
    title: "Geographic risk exposure",
    category: "Risk and resilience",
    availability: "Ready with supporting data",
    visual: "risk",
    visualLabel: "Asset exposure",
    plainEnglish:
      "Identify which locations are most exposed to hazards or local operating risks.",
    question:
      "Which assets require mitigation, insurance review, contingency planning or deeper study?",
    definition:
      "Overlays assets with hazard or risk layers and combines exposure with asset criticality and data confidence.",
    inputs: ["Asset locations", "Hazard or risk layers", "Asset value or criticality", "Scenario and vintage"],
    outputs: ["Exposure flags", "Risk ranking", "Assets for deeper review"],
    example:
      "Screen branches and facilities for flood, wildfire or extreme-heat exposure before detailed engineering review.",
    limitation:
      "Screening layers are not a substitute for site surveys, engineering analysis or legal risk opinions.",
  },
];
