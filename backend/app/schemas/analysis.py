from typing import Any

from pydantic import BaseModel, Field


class FeatureCollection(BaseModel):
    type: str = "FeatureCollection"
    features: list[dict[str, Any]]


class CoverageSummary(BaseModel):
    zone: str
    cell_size_km: float
    cell_count: int
    empty_cells: int
    facilities_in_zone: int
    median_nearest_km: float | None
    max_nearest_km: float | None
    cells_beyond_5km: int = Field(
        description="Cellules dont le centre est à plus de 5 km de l'établissement le plus proche"
    )


class CoverageResponse(BaseModel):
    summary: CoverageSummary
    grid: FeatureCollection
    disclaimer: str


class DistributionItem(BaseModel):
    id: int
    name: str
    area_km2: float
    count: int
    density_per_1000km2: float
    by_type: dict[str, int]


class DistributionResponse(BaseModel):
    level: str
    items: list[DistributionItem]
    disclaimer: str


class CommunesResponse(BaseModel):
    communes: FeatureCollection
    disclaimer: str


class DensityResponse(BaseModel):
    points: list[tuple[float, float]] = Field(description="Liste de [latitude, longitude]")
    count: int
