"""Built-in enrichment providers and default registry."""

from .base import EnrichmentProvider, ProviderRegistry
from .providers import (
    LocalSpatialProvider,
    NoEnrichmentProvider,
    OpenStreetMapPOIProvider,
    SyntheticDemonstrationProvider,
)
from .us_public import (
    BEARegionalProvider,
    CensusACSProvider,
    HUDUSPSCrosswalkProvider,
    OpenRouteServiceProvider,
)


def default_registry() -> ProviderRegistry:
    return ProviderRegistry(
        [
            NoEnrichmentProvider(),
            SyntheticDemonstrationProvider(),
            LocalSpatialProvider(),
            CensusACSProvider(),
            BEARegionalProvider(),
            HUDUSPSCrosswalkProvider(),
            OpenStreetMapPOIProvider(),
            OpenRouteServiceProvider(),
        ]
    )


__all__ = [
    "EnrichmentProvider",
    "BEARegionalProvider",
    "CensusACSProvider",
    "HUDUSPSCrosswalkProvider",
    "LocalSpatialProvider",
    "NoEnrichmentProvider",
    "OpenRouteServiceProvider",
    "OpenStreetMapPOIProvider",
    "ProviderRegistry",
    "SyntheticDemonstrationProvider",
    "default_registry",
]
