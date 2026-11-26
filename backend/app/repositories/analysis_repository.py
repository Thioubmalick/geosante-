from __future__ import annotations

import json
from collections.abc import Sequence

from sqlalchemy import bindparam, text
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Session
from sqlalchemy.types import String

from app.core.constants import METRIC_SRID, FacilityType

_TYPES_PARAM = bindparam("types", type_=ARRAY(String))


def _types(types: Sequence[FacilityType]) -> list[str]:
    return [t.value for t in (types or list(FacilityType))]


def coverage_grid(session: Session, zone_id: int, cell_km: float, types: Sequence[FacilityType]) -> list[dict]:
    """Grille hexagonale (UTM 28N) sur la zone : nombre d'établissements par cellule
    et distance du centre de la cellule à l'établissement le plus proche (KNN indexé)."""
    stmt = text(
        """
        WITH zone AS (
            SELECT ST_Transform(geom, :srid) AS g FROM admin_areas WHERE id = :zone_id
        ),
        -- Découpage de la zone en petits morceaux indexables : évite de tester chaque
        -- hexagone contre une frontière de plusieurs milliers de sommets.
        pieces AS (
            SELECT ST_Subdivide(g, 256) AS g FROM zone
        ),
        hexes AS (
            SELECT h.i, h.j, h.geom FROM zone, ST_HexagonGrid(:size_m, zone.g) AS h
        ),
        clipped AS (
            SELECT x.i, x.j, x.geom,
                   ST_Union(ST_Intersection(x.geom, p.g)) AS part
            FROM hexes x JOIN pieces p ON ST_Intersects(x.geom, p.g)
            GROUP BY x.i, x.j, x.geom
        ),
        cells AS (
            SELECT ST_Transform(geom, 4326) AS cell4326,
                   ST_Transform(ST_CollectionExtract(part, 3), 4326) AS clipped,
                   ST_Transform(ST_Centroid(geom), 4326)::geography AS center
            FROM clipped
        )
        SELECT ST_AsGeoJSON(c.clipped, 5) AS geojson,
               (SELECT count(*) FROM health_facilities f
                 WHERE f.is_active AND f.facility_type = ANY(:types)
                   AND ST_Intersects(c.cell4326::geography, f.location)) AS facility_count,
               (SELECT ST_Distance(f.location, c.center) FROM health_facilities f
                 WHERE f.is_active AND f.facility_type = ANY(:types)
                 ORDER BY f.location <-> c.center LIMIT 1) AS nearest_m
        FROM cells c
        WHERE NOT ST_IsEmpty(c.clipped)
        """
    ).bindparams(_TYPES_PARAM)
    rows = session.execute(
        stmt, {"zone_id": zone_id, "size_m": cell_km * 1000, "types": _types(types), "srid": METRIC_SRID}
    ).mappings()
    return [dict(r) for r in rows]


def count_in_zone(session: Session, zone_id: int, types: Sequence[FacilityType]) -> int:
    stmt = text(
        """
        SELECT count(*) FROM health_facilities f, admin_areas a
        WHERE a.id = :zone_id AND f.is_active AND f.facility_type = ANY(:types)
          AND ST_Covers(a.geom, f.location::geometry)
        """
    ).bindparams(_TYPES_PARAM)
    return session.scalar(stmt, {"zone_id": zone_id, "types": _types(types)}) or 0


def distribution(session: Session, kind: str, types: Sequence[FacilityType]) -> list[dict]:
    stmt = text(
        """
        SELECT a.id, a.name, a.area_km2, f.facility_type, count(f.id) AS n
        FROM admin_areas a
        LEFT JOIN health_facilities f
          ON f.is_active AND f.facility_type = ANY(:types)
         AND ST_Covers(a.geom, f.location::geometry)
        WHERE a.kind = :kind
        GROUP BY a.id, a.name, a.area_km2, f.facility_type
        """
    ).bindparams(_TYPES_PARAM)
    areas: dict[int, dict] = {}
    for row in session.execute(stmt, {"kind": kind, "types": _types(types)}).mappings():
        area = areas.setdefault(
            row["id"], {"id": row["id"], "name": row["name"], "area_km2": row["area_km2"], "by_type": {}}
        )
        if row["facility_type"]:
            area["by_type"][row["facility_type"]] = row["n"]
    items = []
    for area in areas.values():
        count = sum(area["by_type"].values())
        items.append(
            {
                **area,
                "count": count,
                "density_per_1000km2": round(count / area["area_km2"] * 1000, 2) if area["area_km2"] else 0.0,
            }
        )
    return sorted(items, key=lambda a: (-a["density_per_1000km2"], a["name"]))


def communes_geojson(
    session: Session,
    types: Sequence[FacilityType],
    *,
    department: str | None,
    region: str | None,
    tolerance_deg: float,
) -> list[dict]:
    stmt = text(
        """
        WITH c AS (
            SELECT a.id, a.name, a.area_km2, a.geom, ST_PointOnSurface(a.geom) AS pos
            FROM admin_areas a WHERE a.kind = 'commune'
        ), scoped AS (
            SELECT c.* FROM c
            WHERE (CAST(:department AS text) IS NULL OR EXISTS (
                     SELECT 1 FROM admin_areas d WHERE d.kind = 'department'
                       AND geosante_normalize(d.name) = geosante_normalize(CAST(:department AS text))
                       AND ST_Covers(d.geom, c.pos)))
              AND (CAST(:region AS text) IS NULL OR EXISTS (
                     SELECT 1 FROM admin_areas r WHERE r.kind = 'region'
                       AND geosante_normalize(r.name) = geosante_normalize(CAST(:region AS text))
                       AND ST_Covers(r.geom, c.pos)))
        )
        SELECT s.id, s.name, s.area_km2,
               ST_AsGeoJSON(ST_SimplifyPreserveTopology(s.geom, :tol), 5) AS geojson,
               (SELECT count(*) FROM health_facilities f
                 WHERE f.is_active AND f.facility_type = ANY(:types)
                   AND ST_Covers(s.geom, f.location::geometry)) AS facility_count
        FROM scoped s
        ORDER BY s.name
        """
    ).bindparams(_TYPES_PARAM)
    rows = session.execute(
        stmt,
        {"types": _types(types), "department": department, "region": region, "tol": tolerance_deg},
    ).mappings()
    features = []
    for r in rows:
        density = round(r["facility_count"] / r["area_km2"] * 100, 2) if r["area_km2"] else 0.0
        features.append(
            {
                "type": "Feature",
                "geometry": json.loads(r["geojson"]),
                "properties": {
                    "id": r["id"],
                    "name": r["name"],
                    "area_km2": round(r["area_km2"], 2),
                    "facility_count": r["facility_count"],
                    "density_per_100km2": density,
                },
            }
        )
    return features


def density_points(session: Session, types: Sequence[FacilityType], city: str | None) -> list[tuple[float, float]]:
    stmt = text(
        """
        SELECT latitude, longitude FROM health_facilities
        WHERE is_active AND facility_type = ANY(:types)
          AND (CAST(:city AS text) IS NULL OR geosante_normalize(city) = geosante_normalize(CAST(:city AS text)))
        """
    ).bindparams(_TYPES_PARAM)
    return [(r[0], r[1]) for r in session.execute(stmt, {"types": _types(types), "city": city})]
