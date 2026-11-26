from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.constants import AdminKind


def list_zones(
    session: Session, kind: AdminKind, *, department: str | None = None, region: str | None = None
) -> list[dict]:
    rows = session.execute(
        text(
            """
            WITH z AS (
                SELECT a.id, a.name, a.kind, a.area_km2, a.geom,
                       ST_PointOnSurface(a.geom) AS pos
                FROM admin_areas a
                WHERE a.kind = :kind
            )
            SELECT z.id, z.name, z.kind, z.area_km2,
                   ST_Y(z.pos) AS center_lat, ST_X(z.pos) AS center_lon,
                   ST_XMin(z.geom) AS west, ST_YMin(z.geom) AS south,
                   ST_XMax(z.geom) AS east, ST_YMax(z.geom) AS north,
                   d.name AS department, r.name AS region,
                   (SELECT count(*) FROM health_facilities f
                     WHERE f.is_active AND ST_Covers(z.geom, f.location::geometry)) AS facility_count
            FROM z
            LEFT JOIN LATERAL (SELECT name FROM admin_areas p WHERE p.kind = 'department'
                               AND ST_Covers(p.geom, z.pos) LIMIT 1) d ON z.kind = 'commune'
            LEFT JOIN LATERAL (SELECT name FROM admin_areas p WHERE p.kind = 'region'
                               AND ST_Covers(p.geom, z.pos) LIMIT 1) r ON z.kind <> 'region'
            WHERE (CAST(:department AS text) IS NULL
                   OR geosante_normalize(d.name) = geosante_normalize(CAST(:department AS text)))
              AND (CAST(:region AS text) IS NULL
                   OR geosante_normalize(r.name) = geosante_normalize(CAST(:region AS text)))
            ORDER BY z.name
            """
        ),
        {"kind": kind.value, "department": department, "region": region},
    ).mappings()
    return [
        {
            **{
                k: row[k]
                for k in (
                    "id",
                    "name",
                    "kind",
                    "area_km2",
                    "center_lat",
                    "center_lon",
                    "department",
                    "region",
                    "facility_count",
                )
            },
            "bbox": (row["west"], row["south"], row["east"], row["north"]),
        }
        for row in rows
    ]


def get_zone(session: Session, zone_id: int) -> dict | None:
    row = (
        session.execute(text("SELECT id, name, kind, area_km2 FROM admin_areas WHERE id = :id"), {"id": zone_id})
        .mappings()
        .first()
    )
    return dict(row) if row else None
