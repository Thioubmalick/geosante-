from __future__ import annotations

from dataclasses import asdict
from datetime import datetime

from sqlalchemy import func, select, text, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.constants import OSM_SOURCE
from app.models import AdminArea, HealthFacility, SyncRun
from app.services.osm.admin_parser import AdminAreaRecord
from app.services.osm.facility_parser import FacilityRecord

UPSERT_BATCH = 500
# Colonnes issues d'OSM : leur modification marque l'enregistrement comme mis à jour.
_DATA_COLUMNS = (
    "name",
    "facility_type",
    "address",
    "phone",
    "website",
    "opening_hours",
    "operator",
    "latitude",
    "longitude",
    "osm_tags",
)
_UPDATED_AT_IF_CHANGED = text(
    "CASE WHEN ROW(" + ", ".join(f"health_facilities.{c}" for c in _DATA_COLUMNS) + ")"
    " IS DISTINCT FROM ROW(" + ", ".join(f"excluded.{c}" for c in _DATA_COLUMNS) + ")"
    " THEN now() ELSE health_facilities.updated_at END"
)


def upsert_facilities(session: Session, records: list[FacilityRecord], seen_at: datetime) -> tuple[int, int]:
    """Insère ou met à jour par (osm_type, osm_id). Retourne (insérés, modifiés)."""
    inserted = changed = 0
    table = HealthFacility.__table__
    for start in range(0, len(records), UPSERT_BATCH):
        rows = [
            {
                **asdict(r),
                "facility_type": r.facility_type.value,
                "source": OSM_SOURCE,
                "is_active": True,
                "last_seen_at": seen_at,
            }
            for r in records[start : start + UPSERT_BATCH]
        ]
        stmt = insert(table).values(rows)
        excluded = stmt.excluded
        stmt = stmt.on_conflict_do_update(
            constraint="uq_health_facilities_osm",
            set_={
                **{c: excluded[c] for c in _DATA_COLUMNS},
                "is_active": True,
                "last_seen_at": excluded.last_seen_at,
                # updated_at ne change que si une donnée OSM a réellement changé.
                "updated_at": _UPDATED_AT_IF_CHANGED,
            },
        ).returning(
            text("(xmax = 0) AS inserted"),
            text("(health_facilities.updated_at = now()) AS touched"),
        )
        for row in session.execute(stmt):
            if row.inserted:
                inserted += 1
            elif row.touched:
                changed += 1
    return inserted, changed


def deactivate_missing(session: Session, seen_at: datetime, zone_area_id: int | None) -> int:
    """Désactive les établissements de la zone absents de la dernière collecte (pas de suppression)."""
    stmt = (
        update(HealthFacility)
        .where(HealthFacility.is_active.is_(True), HealthFacility.last_seen_at < seen_at)
        .values(is_active=False, updated_at=func.now())
    )
    if zone_area_id is not None:
        zone_geom = select(AdminArea.geom).where(AdminArea.id == zone_area_id).scalar_subquery()
        stmt = stmt.where(func.ST_Covers(zone_geom, func.geometry(HealthFacility.location)))
    return session.execute(stmt).rowcount or 0


def count_active_in_zone(session: Session, zone_area_id: int | None) -> int:
    stmt = select(func.count()).select_from(HealthFacility).where(HealthFacility.is_active.is_(True))
    if zone_area_id is not None:
        zone_geom = select(AdminArea.geom).where(AdminArea.id == zone_area_id).scalar_subquery()
        stmt = stmt.where(func.ST_Covers(zone_geom, func.geometry(HealthFacility.location)))
    return session.scalar(stmt) or 0


def upsert_admin_areas(session: Session, records: list[AdminAreaRecord]) -> tuple[int, int]:
    inserted = changed = 0
    for record in records:
        row = session.execute(
            text(
                """
                INSERT INTO admin_areas (osm_id, osm_name, name, kind, admin_level, geom, area_km2)
                SELECT :osm_id, :osm_name, :name, :kind, :admin_level, g,
                       ST_Area(g::geography) / 1e6
                FROM (SELECT ST_Multi(ST_CollectionExtract(
                        ST_MakeValid(ST_GeomFromText(:wkt, 4326)), 3)) AS g) s
                ON CONFLICT (osm_id) DO UPDATE SET
                    osm_name = EXCLUDED.osm_name, name = EXCLUDED.name, kind = EXCLUDED.kind,
                    admin_level = EXCLUDED.admin_level, geom = EXCLUDED.geom,
                    area_km2 = EXCLUDED.area_km2, updated_at = now()
                RETURNING (xmax = 0) AS inserted
                """
            ),
            {
                "osm_id": record.osm_id,
                "osm_name": record.osm_name,
                "name": record.name,
                "kind": record.kind.value,
                "admin_level": record.admin_level,
                "wkt": record.geometry.wkt,
            },
        ).one()
        if row.inserted:
            inserted += 1
        else:
            changed += 1
    return inserted, changed


def assign_admin_names(session: Session) -> int:
    """Rattache chaque établissement à sa région, son département (« ville ») et sa commune
    par jointure spatiale (ST_Covers). Sans département trouvé, on garde addr:city d'OSM."""
    result = session.execute(
        text(
            """
            WITH located AS (
                SELECT f.id,
                  (SELECT a.name FROM admin_areas a WHERE a.kind = 'region'
                     AND ST_Covers(a.geom, f.location::geometry) ORDER BY a.area_km2 LIMIT 1) AS region,
                  (SELECT a.name FROM admin_areas a WHERE a.kind = 'department'
                     AND ST_Covers(a.geom, f.location::geometry) ORDER BY a.area_km2 LIMIT 1) AS department,
                  (SELECT a.name FROM admin_areas a WHERE a.kind = 'commune'
                     AND ST_Covers(a.geom, f.location::geometry) ORDER BY a.area_km2 LIMIT 1) AS commune
                FROM health_facilities f
            )
            UPDATE health_facilities f SET
                region = l.region,
                city = COALESCE(l.department, NULLIF(btrim(f.osm_tags->>'addr:city'), '')),
                commune = l.commune,
                updated_at = now()
            FROM located l
            WHERE f.id = l.id
              AND (f.region IS DISTINCT FROM l.region
                   OR f.city IS DISTINCT FROM COALESCE(l.department, NULLIF(btrim(f.osm_tags->>'addr:city'), ''))
                   OR f.commune IS DISTINCT FROM l.commune)
            """
        )
    )
    return result.rowcount or 0


def find_zone(session: Session, zone: str) -> AdminArea | None:
    """Recherche une zone de collecte (département prioritaire, puis région) par nom normalisé."""
    return session.scalars(
        select(AdminArea)
        .where(
            AdminArea.kind.in_(("department", "region")),
            func.geosante_normalize(AdminArea.name) == func.geosante_normalize(zone),
        )
        .order_by(AdminArea.admin_level.desc())
        .limit(1)
    ).first()


def list_zone_names(session: Session) -> list[tuple[str, str]]:
    return list(
        session.execute(
            select(AdminArea.kind, AdminArea.name)
            .where(AdminArea.kind.in_(("department", "region")))
            .order_by(AdminArea.kind, AdminArea.name)
        ).tuples()
    )


def start_run(session: Session, kind: str, zone: str) -> SyncRun:
    run = SyncRun(kind=kind, zone=zone, status="running")
    session.add(run)
    session.commit()
    return run
