from typing import Annotated

from fastapi import Depends, Query
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.constants import FacilityType
from app.database.session import get_db

DbSession = Annotated[Session, Depends(get_db)]
_settings = get_settings()

Limit = Annotated[int, Query(ge=1, le=_settings.max_page_size, description="Taille de page")]
Offset = Annotated[int, Query(ge=0, le=100_000, description="Décalage de pagination")]
Types = Annotated[
    list[FacilityType] | None,
    Query(alias="type", description="Catégorie(s) d'établissement, paramètre répétable"),
]
Latitude = Annotated[float, Query(ge=-90, le=90, description="Latitude WGS84")]
Longitude = Annotated[float, Query(ge=-180, le=180, description="Longitude WGS84")]
OptLatitude = Annotated[float | None, Query(ge=-90, le=90, description="Latitude WGS84")]
OptLongitude = Annotated[float | None, Query(ge=-180, le=180, description="Longitude WGS84")]
AreaName = Annotated[str | None, Query(min_length=1, max_length=120)]
