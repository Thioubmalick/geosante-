# Un champ absent dans OSM reste nul, on ne devine rien.
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any

from app.core.constants import FacilityType

AMENITY_TYPES: dict[str, FacilityType] = {
    "pharmacy": FacilityType.PHARMACY,
    "hospital": FacilityType.HOSPITAL,
    "clinic": FacilityType.CLINIC,
    "doctors": FacilityType.MEDICAL_CENTRE,
}
HEALTHCARE_TYPES: dict[str, FacilityType] = {
    "pharmacy": FacilityType.PHARMACY,
    "hospital": FacilityType.HOSPITAL,
    "clinic": FacilityType.CLINIC,
    "centre": FacilityType.MEDICAL_CENTRE,
    "doctor": FacilityType.MEDICAL_CENTRE,
}
OSM_TYPES = {"node", "way", "relation"}
_WS = re.compile(r"\s+")


@dataclass(frozen=True)
class FacilityRecord:
    osm_type: str
    osm_id: int
    facility_type: FacilityType
    latitude: float
    longitude: float
    name: str | None = None
    address: str | None = None
    phone: str | None = None
    website: str | None = None
    opening_hours: str | None = None
    operator: str | None = None
    osm_tags: dict[str, str] = field(default_factory=dict)


def clean_text(value: Any, max_len: int) -> str | None:
    if not isinstance(value, str):
        return None
    text = _WS.sub(" ", value).strip()
    return text[:max_len] if text else None


def classify(tags: dict[str, str]) -> FacilityType | None:
    """Type d'établissement déduit des seules balises OSM (amenity prioritaire)."""
    amenity = (tags.get("amenity") or "").strip().lower()
    if amenity in AMENITY_TYPES:
        return AMENITY_TYPES[amenity]
    # healthcare peut contenir plusieurs valeurs : "doctor;pharmacy" -> première valeur.
    healthcare = re.split(r"[;,]", (tags.get("healthcare") or "").lower())[0].strip()
    return HEALTHCARE_TYPES.get(healthcare)


def extract_coordinates(element: dict[str, Any]) -> tuple[float, float] | None:
    source = element if element.get("type") == "node" else element.get("center") or {}
    lat, lon = source.get("lat"), source.get("lon")
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
        return None
    if not (math.isfinite(lat) and math.isfinite(lon)):
        return None
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None
    return float(lat), float(lon)


def build_address(tags: dict[str, str]) -> str | None:
    if full := clean_text(tags.get("addr:full"), 500):
        return full
    number = clean_text(tags.get("addr:housenumber"), 20)
    street = " ".join(part for part in (number, clean_text(tags.get("addr:street"), 200)) if part)
    suburb = clean_text(tags.get("addr:suburb"), 120)
    place = clean_text(tags.get("addr:place"), 120)
    parts = [p for p in (street, suburb, place) if p]
    return ", ".join(parts) or None


def extract_phone(tags: dict[str, str]) -> str | None:
    raw = tags.get("phone") or tags.get("contact:phone") or tags.get("contact:mobile")
    if not raw:
        return None
    numbers = [clean_text(n, 40) for n in raw.split(";")]
    return clean_text(" / ".join(n for n in numbers if n), 120)


def extract_website(tags: dict[str, str]) -> str | None:
    raw = clean_text(tags.get("website") or tags.get("contact:website") or tags.get("url"), 500)
    if not raw or " " in raw:
        return None
    if raw.lower().startswith(("http://", "https://")):
        return raw
    if raw.lower().startswith("www."):
        return f"https://{raw}"
    return None  # valeur non exploitable comme lien : ignorée plutôt que devinée


def parse_facility(element: dict[str, Any]) -> FacilityRecord | None:
    """Retourne None si l'élément n'est pas un établissement exploitable."""
    osm_type, osm_id = element.get("type"), element.get("id")
    if osm_type not in OSM_TYPES or not isinstance(osm_id, int) or osm_id <= 0:
        return None
    tags = element.get("tags") or {}
    if not isinstance(tags, dict):
        return None
    facility_type = classify(tags)
    if facility_type is None:
        return None
    coords = extract_coordinates(element)
    if coords is None:
        return None
    return FacilityRecord(
        osm_type=osm_type,
        osm_id=osm_id,
        facility_type=facility_type,
        latitude=coords[0],
        longitude=coords[1],
        name=clean_text(tags.get("name") or tags.get("name:fr"), 255),
        address=build_address(tags),
        phone=extract_phone(tags),
        website=extract_website(tags),
        opening_hours=clean_text(tags.get("opening_hours"), 255),
        operator=clean_text(tags.get("operator"), 255),
        osm_tags={str(k): str(v) for k, v in tags.items()},
    )


def parse_facilities(elements: list[dict[str, Any]]) -> tuple[list[FacilityRecord], int]:
    """Analyse et dédoublonne par (type OSM, id). Retourne (enregistrements, nb ignorés)."""
    records: dict[tuple[str, int], FacilityRecord] = {}
    skipped = 0
    for element in elements:
        record = parse_facility(element)
        if record is None:
            skipped += 1
            continue
        records[(record.osm_type, record.osm_id)] = record
    return list(records.values()), skipped
