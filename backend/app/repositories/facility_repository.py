from __future__ import annotations

import re
import unicodedata
from collections.abc import Sequence
from dataclasses import dataclass

from geoalchemy2 import Geography
from sqlalchemy import Select, and_, case, cast, func, literal, select
from sqlalchemy.orm import Session

from app.core.constants import FacilityType
from app.models import HealthFacility, SyncRun

F = HealthFacility


@dataclass(frozen=True)
class GeoPoint:
    lat: float
    lon: float


@dataclass(frozen=True)
class FacilityFilters:
    types: Sequence[FacilityType] = ()
    city: str | None = None
    commune: str | None = None
    region: str | None = None


def point_geography(point: GeoPoint):
    """Point utilisateur en geography(4326), construit avec des paramètres liés."""
    return cast(func.ST_SetSRID(func.ST_MakePoint(point.lon, point.lat), 4326), Geography)


def normalize_query(text: str) -> str:
    """Même normalisation que la fonction SQL geosante_normalize."""
    decomposed = unicodedata.normalize("NFKD", text.lower())
    no_accents = "".join(c for c in decomposed if not unicodedata.combining(c))
    no_apostrophes = re.sub(r"['’`]", "", no_accents)
    return re.sub(r"[^a-z0-9]+", " ", no_apostrophes).strip()


def _apply_filters(stmt: Select, filters: FacilityFilters) -> Select:
    stmt = stmt.where(F.is_active.is_(True))
    if filters.types:
        stmt = stmt.where(F.facility_type.in_([t.value for t in filters.types]))
    for column, value in ((F.city, filters.city), (F.commune, filters.commune), (F.region, filters.region)):
        if value:
            stmt = stmt.where(func.geosante_normalize(column) == func.geosante_normalize(value))
    return stmt


def _paginate(session: Session, stmt: Select, limit: int, offset: int):
    total = session.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    rows = session.execute(stmt.limit(limit).offset(offset)).all()
    return rows, total


def list_facilities(
    session: Session,
    filters: FacilityFilters,
    *,
    limit: int,
    offset: int,
    point: GeoPoint | None = None,
    radius_m: float | None = None,
):
    """Liste filtrée. Avec un point : distance calculée et tri par distance croissante."""
    if point is None:
        stmt = _apply_filters(select(F, literal(None).label("distance_m")), filters)
        stmt = stmt.order_by(F.name.is_(None), F.name, F.id)
        return _paginate(session, stmt, limit, offset)

    geog = point_geography(point)
    distance = func.ST_Distance(F.location, geog).label("distance_m")
    stmt = _apply_filters(select(F, distance), filters)
    if radius_m is not None:
        stmt = stmt.where(func.ST_DWithin(F.location, geog, radius_m))  # utilise l'index GiST
    stmt = stmt.order_by(distance, F.id)
    return _paginate(session, stmt, limit, offset)


def nearest(
    session: Session,
    point: GeoPoint,
    filters: FacilityFilters,
    *,
    limit: int,
    max_radius_m: float | None,
):
    """K plus proches voisins : tri `<->` indexé (KNN GiST), distance exacte par ST_Distance."""
    geog = point_geography(point)
    stmt = _apply_filters(select(F, func.ST_Distance(F.location, geog).label("distance_m")), filters)
    if max_radius_m is not None:
        stmt = stmt.where(func.ST_DWithin(F.location, geog, max_radius_m))
    stmt = stmt.order_by(F.location.op("<->")(geog)).limit(limit)
    rows = session.execute(stmt).all()
    # `<->` en geography utilise la sphère : on retrie sur la distance sphéroïdale exacte.
    return sorted(rows, key=lambda r: r.distance_m)


def search(
    session: Session,
    query: str,
    filters: FacilityFilters,
    *,
    limit: int,
    offset: int,
    point: GeoPoint | None = None,
):
    """Recherche plein texte tolérante (accents, apostrophes) sur nom, ville, commune, adresse."""
    normalized = normalize_query(query)
    tokens = [t for t in normalized.split() if t][:8]
    if not tokens:
        return [], 0
    distance = (func.ST_Distance(F.location, point_geography(point)) if point else literal(None)).label("distance_m")
    stmt = _apply_filters(select(F, distance), filters)
    # tokens en [a-z0-9] uniquement, pas de joker LIKE possible
    stmt = stmt.where(and_(*[F.search_text.like(f"%{token}%") for token in tokens]))
    name_match = func.coalesce(func.geosante_normalize(F.name), "").like(f"%{normalized}%")
    stmt = stmt.order_by(
        case((name_match, 0), else_=1),
        func.similarity(F.search_text, normalized).desc(),
        F.name.is_(None),
        F.id,
    )
    return _paginate(session, stmt, limit, offset)


def markers(session: Session, filters: FacilityFilters) -> list:
    columns = (F.id, F.name, F.facility_type, F.address, F.commune, F.city, F.latitude, F.longitude)
    stmt = _apply_filters(select(*columns), filters)
    return list(session.execute(stmt.order_by(F.id)).mappings())


def get_by_id(session: Session, facility_id: int) -> HealthFacility | None:
    return session.get(F, facility_id)


def statistics(session: Session) -> dict:
    active = F.is_active.is_(True)
    total = session.scalar(select(func.count()).where(active)) or 0
    by_type = dict(session.execute(select(F.facility_type, func.count()).where(active).group_by(F.facility_type)).all())

    def by_area(column):
        rows = session.execute(
            select(column, F.facility_type, func.count())
            .where(active, column.is_not(None))
            .group_by(column, F.facility_type)
        ).all()
        areas: dict[str, dict[str, int]] = {}
        for name, ftype, count in rows:
            areas.setdefault(name, {})[ftype] = count
        return sorted(
            ({"name": n, "count": sum(t.values()), "by_type": t} for n, t in areas.items()),
            key=lambda a: (-a["count"], a["name"]),
        )

    completeness = session.execute(
        select(
            func.count(F.name),
            func.count(F.phone),
            func.count(F.address),
            func.count(F.website),
            func.count(F.opening_hours),
        ).where(active)
    ).one()
    last = session.execute(
        select(SyncRun.finished_at, SyncRun.osm_timestamp)
        .where(SyncRun.kind == "facilities", SyncRun.status == "success")
        .order_by(SyncRun.finished_at.desc())
        .limit(1)
    ).first()
    return {
        "total": total,
        "by_type": by_type,
        "by_city": by_area(F.city),
        "by_region": by_area(F.region),
        "completeness": dict(
            zip(
                ("with_name", "with_phone", "with_address", "with_website", "with_opening_hours"),
                completeness,
                strict=True,
            )
        ),
        "last_sync": {"finished_at": last[0], "osm_timestamp": last[1]} if last else None,
    }
