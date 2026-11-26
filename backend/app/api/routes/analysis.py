from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query

from app.api.deps import AreaName, DbSession, Types
from app.repositories import analysis_repository as repo
from app.schemas.analysis import CommunesResponse, CoverageResponse, DensityResponse, DistributionResponse
from app.schemas.common import ErrorResponse
from app.services import analysis_service as service

router = APIRouter(prefix="/analysis", tags=["Analyses géospatiales"])


@router.get(
    "/coverage",
    response_model=CoverageResponse,
    responses={404: {"model": ErrorResponse}, 422: {"model": ErrorResponse}},
    summary="Grille hexagonale de couverture (analyse descriptive)",
)
def coverage(
    db: DbSession,
    zone_id: Annotated[int, Query(ge=1, description="Identifiant de zone (voir /api/zones)")],
    cell_km: Annotated[float, Query(ge=0.5, le=50, description="Rayon des hexagones en km")] = 2,
    type: Types = None,
):
    try:
        return service.coverage(db, zone_id, cell_km, type or [])
    except service.NotFound as exc:
        raise HTTPException(404, str(exc)) from exc
    except service.AnalysisError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.get("/distribution", response_model=DistributionResponse, summary="Répartition par région ou département")
def distribution(
    db: DbSession,
    level: Literal["region", "department"] = "region",
    type: Types = None,
):
    return {
        "level": level,
        "items": repo.distribution(db, level, type or []),
        "disclaimer": service.COVERAGE_DISCLAIMER,
    }


@router.get("/communes", response_model=CommunesResponse, summary="Établissements par commune (GeoJSON)")
def communes(
    db: DbSession,
    city: AreaName = None,
    region: AreaName = None,
    type: Types = None,
):
    tolerance = 0.0005 if (city or region) else 0.003
    features = repo.communes_geojson(db, type or [], department=city, region=region, tolerance_deg=tolerance)
    return {"communes": {"type": "FeatureCollection", "features": features}, "disclaimer": service.COVERAGE_DISCLAIMER}


@router.get("/density", response_model=DensityResponse, summary="Points pour la carte de densité")
def density(db: DbSession, type: Types = None, city: AreaName = None):
    points = repo.density_points(db, type or [], city)
    return {"points": points, "count": len(points)}
