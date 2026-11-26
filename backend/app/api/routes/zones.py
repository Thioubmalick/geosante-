from fastapi import APIRouter

from app.api.deps import AreaName, DbSession
from app.core.constants import AdminKind
from app.repositories import zone_repository as repo
from app.schemas.zone import Zone

router = APIRouter(prefix="/zones", tags=["Zones administratives"])


@router.get("", response_model=list[Zone], summary="Régions, départements ou communes (limites OSM)")
def list_zones(
    db: DbSession,
    kind: AdminKind = AdminKind.DEPARTMENT,
    department: AreaName = None,
    region: AreaName = None,
):
    return repo.list_zones(db, kind, department=department, region=region)
