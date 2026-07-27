"""Minimal enrichment-provider contract and registry."""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Iterable

import geopandas as gpd


class EnrichmentProvider(ABC):
    name = ""
    description = ""
    category = "demand"
    supported_geography = "Any"
    required_configuration: tuple[str, ...] = ()
    supported_input_geometry: tuple[str, ...] = ("Point",)
    available_fields: tuple[str, ...] = ()

    def describe(self) -> dict:
        return {
            "name": self.name,
            "description": self.description,
            "category": self.category,
            "supported_geography": self.supported_geography,
            "required_configuration": list(self.required_configuration),
            "supported_input_geometry": list(self.supported_input_geometry),
            "available_fields": list(self.available_fields),
            "health": self.health(),
        }

    def health(self) -> dict:
        return {"available": True, "status": "available", "detail": None}

    @abstractmethod
    def enrich(self, data: gpd.GeoDataFrame, **kwargs) -> gpd.GeoDataFrame:
        """Return a copy of data with provider fields appended."""


class ProviderRegistry:
    def __init__(self, providers: Iterable[EnrichmentProvider] = ()):
        self._providers: dict[str, EnrichmentProvider] = {}
        for provider in providers:
            self.register(provider)

    def register(self, provider: EnrichmentProvider, *, replace: bool = False) -> None:
        if not provider.name:
            raise ValueError("Provider name cannot be empty.")
        if provider.name in self._providers and not replace:
            raise ValueError(f"Provider '{provider.name}' is already registered.")
        self._providers[provider.name] = provider

    def get(self, name: str) -> EnrichmentProvider:
        try:
            return self._providers[name]
        except KeyError as error:
            raise KeyError(f"Unknown enrichment provider '{name}'.") from error

    def list(self) -> list[dict]:
        return [provider.describe() for provider in self._providers.values()]

    def __contains__(self, name: str) -> bool:
        return name in self._providers

    def __iter__(self):
        return iter(self._providers.values())
