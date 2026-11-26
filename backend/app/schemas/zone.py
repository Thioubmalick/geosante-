from pydantic import BaseModel

from app.core.constants import AdminKind


class Zone(BaseModel):
    id: int
    name: str
    kind: AdminKind
    department: str | None
    region: str | None
    area_km2: float
    facility_count: int
    center_lat: float
    center_lon: float
    bbox: tuple[float, float, float, float]  # (ouest, sud, est, nord)
