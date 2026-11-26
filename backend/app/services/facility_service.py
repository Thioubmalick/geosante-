from __future__ import annotations

from app.core.constants import FACILITY_TYPE_LABELS, FacilityType
from app.models import HealthFacility
from app.schemas.facility import FacilityDetail, FacilitySummary

# Balises OSM utiles et non personnelles exposées dans la fiche détaillée.
PUBLIC_EXTRA_TAGS = (
    "healthcare:speciality",
    "emergency",
    "dispensing",
    "wheelchair",
    "beds",
    "operator:type",
    "drive_through",
    "check_date",
    "description",
)
DATA_DISCLAIMER = (
    "Données issues d'OpenStreetMap (© contributeurs OpenStreetMap, licence ODbL). "
    "Elles peuvent être incomplètes ou obsolètes : vérifiez auprès de l'établissement."
)


def _base(f: HealthFacility, distance_m: float | None) -> dict:
    ftype = FacilityType(f.facility_type)
    return {
        "id": f.id,
        "name": f.name,
        "facility_type": ftype,
        "facility_type_label": FACILITY_TYPE_LABELS[ftype],
        "address": f.address,
        "city": f.city,
        "commune": f.commune,
        "region": f.region,
        "phone": f.phone,
        "website": f.website,
        "latitude": f.latitude,
        "longitude": f.longitude,
        "distance_km": round(distance_m / 1000, 3) if distance_m is not None else None,
    }


def to_summary(facility: HealthFacility, distance_m: float | None = None) -> FacilitySummary:
    return FacilitySummary(**_base(facility, distance_m))


def to_detail(f: HealthFacility) -> FacilityDetail:
    tags = f.osm_tags or {}
    return FacilityDetail(
        **_base(f, None),
        opening_hours=f.opening_hours,
        operator=f.operator,
        osm_type=f.osm_type,
        osm_id=f.osm_id,
        osm_url=f"https://www.openstreetmap.org/{f.osm_type}/{f.osm_id}",
        source=f.source,
        extra_tags={k: tags[k] for k in PUBLIC_EXTRA_TAGS if tags.get(k)},
        is_active=f.is_active,
        last_seen_at=f.last_seen_at,
        updated_at=f.updated_at,
    )


def rows_to_summaries(rows) -> list[FacilitySummary]:
    return [to_summary(row[0], row.distance_m) for row in rows]
