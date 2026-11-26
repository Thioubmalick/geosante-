from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query

from app.api.deps import (
    AreaName,
    DbSession,
    Latitude,
    Limit,
    Longitude,
    Offset,
    OptLatitude,
    OptLongitude,
    Types,
)
from app.core.constants import FACILITY_TYPE_LABELS, FacilityType
from app.repositories import facility_repository as repo
from app.repositories.facility_repository import FacilityFilters, GeoPoint
from app.schemas.common import ErrorResponse, Page
from app.schemas.facility import FacilityDetail, FacilityMarker, FacilitySummary, Statistics
from app.services import facility_service as service

router = APIRouter(prefix="/facilities", tags=["Établissements"])

RadiusKm = Annotated[float, Query(gt=0, le=100, description="Rayon de recherche en kilomètres")]


def _optional_point(lat: float | None, lon: float | None) -> GeoPoint | None:
    if (lat is None) != (lon is None):
        raise HTTPException(422, "Fournir à la fois 'lat' et 'lon'.")
    return GeoPoint(lat, lon) if lat is not None else None


# Les routes à chemin fixe sont déclarées avant /{facility_id}.
@router.get("", response_model=Page[FacilitySummary], summary="Lister les établissements")
def list_facilities(
    db: DbSession,
    type: Types = None,
    city: AreaName = None,
    commune: AreaName = None,
    region: AreaName = None,
    lat: OptLatitude = None,
    lon: OptLongitude = None,
    radius_km: Annotated[float | None, Query(gt=0, le=100, description="Nécessite lat/lon")] = None,
    limit: Limit = 50,
    offset: Offset = 0,
):
    point = _optional_point(lat, lon)
    if radius_km is not None and point is None:
        raise HTTPException(422, "Le filtre 'radius_km' nécessite 'lat' et 'lon'.")
    rows, total = repo.list_facilities(
        db,
        FacilityFilters(type or (), city, commune, region),
        limit=limit,
        offset=offset,
        point=point,
        radius_m=radius_km * 1000 if radius_km is not None else None,
    )
    return Page(items=service.rows_to_summaries(rows), total=total, limit=limit, offset=offset)


@router.get("/search", response_model=Page[FacilitySummary], summary="Rechercher par nom, ville ou commune")
def search_facilities(
    db: DbSession,
    q: Annotated[str, Query(min_length=2, max_length=100, description="Texte recherché")],
    type: Types = None,
    city: AreaName = None,
    lat: OptLatitude = None,
    lon: OptLongitude = None,
    limit: Limit = 20,
    offset: Offset = 0,
):
    rows, total = repo.search(
        db, q, FacilityFilters(type or (), city), limit=limit, offset=offset, point=_optional_point(lat, lon)
    )
    return Page(items=service.rows_to_summaries(rows), total=total, limit=limit, offset=offset)


@router.get(
    "/nearby",
    response_model=Page[FacilitySummary],
    summary="Établissements dans un rayon (ST_DWithin), triés par distance",
)
def nearby_facilities(
    db: DbSession,
    lat: Latitude,
    lon: Longitude,
    radius_km: RadiusKm = 5,
    type: Types = None,
    limit: Limit = 50,
    offset: Offset = 0,
):
    rows, total = repo.list_facilities(
        db,
        FacilityFilters(type or ()),
        limit=limit,
        offset=offset,
        point=GeoPoint(lat, lon),
        radius_m=radius_km * 1000,
    )
    return Page(items=service.rows_to_summaries(rows), total=total, limit=limit, offset=offset)


@router.get(
    "/nearest",
    response_model=list[FacilitySummary],
    summary="Les N établissements les plus proches (5 par défaut)",
)
def nearest_facilities(
    db: DbSession,
    lat: Latitude,
    lon: Longitude,
    type: Types = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 5,
    max_radius_km: Annotated[float | None, Query(gt=0, le=500)] = None,
):
    rows = repo.nearest(
        db,
        GeoPoint(lat, lon),
        FacilityFilters(type or ()),
        limit=limit,
        max_radius_m=max_radius_km * 1000 if max_radius_km else None,
    )
    return service.rows_to_summaries(rows)


@router.get(
    "/markers",
    response_model=list[FacilityMarker],
    summary="Tous les établissements actifs, format compact pour la carte",
)
def facility_markers(
    db: DbSession,
    type: Types = None,
    city: AreaName = None,
    commune: AreaName = None,
    region: AreaName = None,
):
    return repo.markers(db, FacilityFilters(type or (), city, commune, region))


@router.get("/statistics", response_model=Statistics, summary="Statistiques générales")
def facility_statistics(db: DbSession):
    data = repo.statistics(db)
    by_type = [
        {"facility_type": t, "label": FACILITY_TYPE_LABELS[t], "count": data["by_type"].get(t.value, 0)}
        for t in FacilityType
    ]
    return Statistics(**{**data, "by_type": by_type}, disclaimer=service.DATA_DISCLAIMER)


@router.get(
    "/{facility_id}",
    response_model=FacilityDetail,
    responses={404: {"model": ErrorResponse}},
    summary="Fiche détaillée d'un établissement",
)
def get_facility(db: DbSession, facility_id: Annotated[int, Path(ge=1, le=2_147_483_647)]):
    facility = repo.get_by_id(db, facility_id)
    if facility is None:
        raise HTTPException(404, "Établissement introuvable")
    return service.to_detail(facility)
