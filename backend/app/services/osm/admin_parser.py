from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from shapely import make_valid
from shapely.geometry import LineString, MultiPolygon, Polygon
from shapely.geometry.base import BaseGeometry
from shapely.ops import polygonize, unary_union

from app.core.constants import ADMIN_LEVEL_KIND, AdminKind

_PREFIX = re.compile(
    r"^(région|departement|département|commune|communauté rurale|arrondissement)\s+"
    r"(de la |de l['’]|de |d['’]|du |des )?",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class AdminAreaRecord:
    osm_id: int
    osm_name: str
    name: str
    kind: AdminKind
    admin_level: int
    geometry: MultiPolygon


def display_name(osm_name: str) -> str:
    """« Département de Thiès » -> « Thiès », « Commune de Grand-Dakar » -> « Grand-Dakar »."""
    cleaned = _PREFIX.sub("", osm_name.strip()).strip()
    return cleaned or osm_name.strip()


def _way_line(member: dict[str, Any]) -> LineString | None:
    coords = [(p["lon"], p["lat"]) for p in member.get("geometry") or [] if p]
    return LineString(coords) if len(coords) >= 2 else None


def _polygonal(geom: BaseGeometry) -> MultiPolygon | None:
    if geom.is_empty:
        return None
    if isinstance(geom, Polygon):
        return MultiPolygon([geom])
    if isinstance(geom, MultiPolygon):
        return geom
    polys: list[Polygon] = []
    for part in getattr(geom, "geoms", []):
        if isinstance(part, Polygon):
            polys.append(part)
        elif isinstance(part, MultiPolygon):
            polys.extend(part.geoms)
    return MultiPolygon(polys) if polys else None


def relation_to_multipolygon(relation: dict[str, Any]) -> MultiPolygon | None:
    outer, inner = [], []
    for member in relation.get("members") or []:
        if member.get("type") != "way":
            continue
        line = _way_line(member)
        if line is None:
            continue
        (inner if member.get("role") == "inner" else outer).append(line)
    outer_polys = list(polygonize(outer))
    if not outer_polys:
        return None
    geom = unary_union(outer_polys)
    inner_polys = list(polygonize(inner))
    if inner_polys:
        geom = geom.difference(unary_union(inner_polys))
    return _polygonal(make_valid(geom))


def parse_admin_areas(elements: list[dict[str, Any]]) -> tuple[list[AdminAreaRecord], int]:
    records: list[AdminAreaRecord] = []
    skipped = 0
    for element in elements:
        tags = element.get("tags") or {}
        try:
            level = int(tags.get("admin_level", ""))
        except ValueError:
            skipped += 1
            continue
        kind = ADMIN_LEVEL_KIND.get(level)
        osm_name = (tags.get("name") or "").strip()
        if element.get("type") != "relation" or kind is None or not osm_name:
            skipped += 1
            continue
        geometry = relation_to_multipolygon(element)
        if geometry is None:
            skipped += 1
            continue
        records.append(
            AdminAreaRecord(
                osm_id=int(element["id"]),
                osm_name=osm_name,
                name=display_name(osm_name),
                kind=kind,
                admin_level=level,
                geometry=geometry,
            )
        )
    return records, skipped
