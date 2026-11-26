from __future__ import annotations

import json
import math
import statistics
from collections.abc import Sequence

from sqlalchemy.orm import Session

from app.core.constants import FacilityType
from app.repositories import analysis_repository as repo
from app.repositories.zone_repository import get_zone

MAX_CELLS = 4000
COVERAGE_DISCLAIMER = (
    "Analyse descriptive fondée uniquement sur les données OpenStreetMap disponibles. "
    "Elle ne constitue ni une étude médicale ni une mesure officielle de l'accessibilité aux soins : "
    "elle ignore la population, le réseau routier, les capacités et les horaires des établissements, "
    "et reflète aussi l'inégale complétude de la cartographie OSM."
)


class AnalysisError(ValueError):
    """Paramètres d'analyse incohérents (renvoyé en 422)."""


class NotFound(LookupError):
    pass


def hexagon_area_km2(size_km: float) -> float:
    """Aire d'un hexagone régulier de rayon (centre-sommet) `size_km`."""
    return 3 * math.sqrt(3) / 2 * size_km**2


def coverage(session: Session, zone_id: int, cell_km: float, types: Sequence[FacilityType]) -> dict:
    zone = get_zone(session, zone_id)
    if zone is None:
        raise NotFound("Zone introuvable")
    estimated = zone["area_km2"] / hexagon_area_km2(cell_km)
    if estimated > MAX_CELLS:
        minimum = math.ceil(math.sqrt(zone["area_km2"] / MAX_CELLS / (3 * math.sqrt(3) / 2)) * 10) / 10
        raise AnalysisError(
            f"Maille trop fine pour « {zone['name']} » (~{int(estimated)} cellules). "
            f"Utilisez une maille d'au moins {minimum} km."
        )
    cells = repo.coverage_grid(session, zone_id, cell_km, types)
    features, nearest = [], []
    for cell in cells:
        nearest_km = round(cell["nearest_m"] / 1000, 2) if cell["nearest_m"] is not None else None
        if nearest_km is not None:
            nearest.append(nearest_km)
        features.append(
            {
                "type": "Feature",
                "geometry": json.loads(cell["geojson"]),
                "properties": {"facility_count": cell["facility_count"], "nearest_km": nearest_km},
            }
        )
    return {
        "summary": {
            "zone": zone["name"],
            "cell_size_km": cell_km,
            "cell_count": len(features),
            "empty_cells": sum(1 for c in cells if c["facility_count"] == 0),
            "facilities_in_zone": repo.count_in_zone(session, zone_id, types),
            "median_nearest_km": round(statistics.median(nearest), 2) if nearest else None,
            "max_nearest_km": max(nearest) if nearest else None,
            "cells_beyond_5km": sum(1 for d in nearest if d > 5),
        },
        "grid": {"type": "FeatureCollection", "features": features},
        "disclaimer": COVERAGE_DISCLAIMER,
    }
