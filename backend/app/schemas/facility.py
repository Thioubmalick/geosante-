from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.constants import FacilityType


class FacilitySummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str | None = Field(description="Nom OSM ; null si l'établissement n'est pas nommé dans OSM")
    facility_type: FacilityType
    facility_type_label: str
    address: str | None
    city: str | None = Field(description="Département administratif (ou addr:city OSM à défaut)")
    commune: str | None
    region: str | None
    phone: str | None
    website: str | None
    latitude: float
    longitude: float
    distance_km: float | None = Field(default=None, description="Distance géodésique au point de référence, si fourni")


class FacilityDetail(FacilitySummary):
    opening_hours: str | None
    operator: str | None
    osm_type: str
    osm_id: int
    osm_url: str
    source: str
    extra_tags: dict[str, str] = Field(
        description="Sélection de balises OSM utiles (spécialité, urgences, accessibilité...)"
    )
    is_active: bool
    last_seen_at: datetime
    updated_at: datetime


class TypeCount(BaseModel):
    facility_type: FacilityType
    label: str
    count: int


class AreaCount(BaseModel):
    name: str
    count: int
    by_type: dict[str, int]


class Completeness(BaseModel):
    with_name: int
    with_phone: int
    with_address: int
    with_website: int
    with_opening_hours: int


class LastSync(BaseModel):
    finished_at: datetime | None
    osm_timestamp: str | None


class Statistics(BaseModel):
    total: int
    by_type: list[TypeCount]
    by_city: list[AreaCount]
    by_region: list[AreaCount]
    completeness: Completeness
    last_sync: LastSync | None
    source: str = "OpenStreetMap"
    disclaimer: str


class FacilityMarker(BaseModel):
    """Représentation compacte pour l'affichage cartographique de tous les points."""

    id: int
    name: str | None
    facility_type: FacilityType
    address: str | None
    commune: str | None
    city: str | None
    latitude: float
    longitude: float
