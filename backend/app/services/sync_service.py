from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.core.config import Settings
from app.repositories import sync_repository as repo
from app.services.osm.admin_parser import parse_admin_areas
from app.services.osm.facility_parser import parse_facilities
from app.services.osm.overpass_client import OverpassClient
from app.services.osm.queries import admin_areas_query, area_selector, facilities_query

logger = logging.getLogger(__name__)

COUNTRY_ZONE = "Sénégal"
# si Overpass renvoie beaucoup moins que prévu, on ne désactive rien
MIN_RATIO_FOR_DEACTIVATION = 0.5


class SyncError(RuntimeError):
    pass


@dataclass
class SyncSummary:
    kind: str
    zone: str
    fetched: int
    inserted: int
    updated: int
    skipped: int
    deactivated: int = 0
    admin_assigned: int = 0
    from_cache: bool = False
    osm_timestamp: str | None = None
    warning: str | None = None


def build_client(settings: Settings) -> OverpassClient:
    return OverpassClient(
        settings.overpass_url,
        timeout_s=settings.overpass_timeout_s,
        max_retries=settings.overpass_max_retries,
        cache_dir=settings.overpass_cache_dir,
        cache_ttl_hours=settings.overpass_cache_ttl_hours,
        user_agent=settings.http_user_agent,
    )


def _finish(session: Session, run, summary: SyncSummary | None, error: str | None) -> None:
    run.finished_at = datetime.now(UTC)
    if summary:
        run.status = "success"
        run.fetched_count, run.inserted_count = summary.fetched, summary.inserted
        run.updated_count, run.skipped_count = summary.updated, summary.skipped
        run.deactivated_count, run.osm_timestamp = summary.deactivated, summary.osm_timestamp
        run.error_message = summary.warning
    else:
        run.status, run.error_message = "failed", (error or "")[:2000]
    session.add(run)
    session.commit()


def sync_admin_areas(session: Session, client: OverpassClient, *, use_cache: bool = True) -> SyncSummary:
    run = repo.start_run(session, "admin_areas", COUNTRY_ZONE)
    try:
        result = client.query(admin_areas_query(), use_cache=use_cache)
        records, skipped = parse_admin_areas(result.elements)
        if not records:
            raise SyncError("Aucune limite administrative exploitable reçue d'Overpass")
        inserted, updated = repo.upsert_admin_areas(session, records)
        assigned = repo.assign_admin_names(session)
        session.commit()
    except Exception as exc:
        session.rollback()
        _finish(session, run, None, str(exc))
        raise
    summary = SyncSummary(
        "admin_areas",
        COUNTRY_ZONE,
        len(result.elements),
        inserted,
        updated,
        skipped,
        admin_assigned=assigned,
        from_cache=result.from_cache,
        osm_timestamp=result.osm_timestamp,
    )
    _finish(session, run, summary, None)
    return summary


def sync_facilities(
    session: Session, client: OverpassClient, *, zone: str | None = None, use_cache: bool = True
) -> SyncSummary:
    zone_area = None
    if zone and zone.strip().lower() not in {"senegal", "sénégal"}:
        zone_area = repo.find_zone(session, zone)
        if zone_area is None:
            raise SyncError(
                f"Zone inconnue : « {zone} ». Importez d'abord les limites administratives "
                "(commande `admin`) puis utilisez un nom de département ou de région (--list-zones)."
            )
    zone_label = zone_area.name if zone_area else COUNTRY_ZONE
    run = repo.start_run(session, "facilities", zone_label)
    seen_at = datetime.now(UTC)
    try:
        area = area_selector(zone_area.osm_id if zone_area else None)
        result = client.query(facilities_query(area), use_cache=use_cache)
        records, skipped = parse_facilities(result.elements)
        if not records:
            raise SyncError("Aucun établissement reçu : collecte annulée, base inchangée.")
        previously_active = repo.count_active_in_zone(session, zone_area.id if zone_area else None)
        inserted, updated = repo.upsert_facilities(session, records, seen_at)
        warning, deactivated = None, 0
        if previously_active and len(records) < MIN_RATIO_FOR_DEACTIVATION * previously_active:
            warning = (
                f"Seulement {len(records)} établissements reçus pour {previously_active} actifs : "
                "désactivation des absents ignorée par précaution."
            )
            logger.warning(warning)
        else:
            deactivated = repo.deactivate_missing(session, seen_at, zone_area.id if zone_area else None)
        assigned = repo.assign_admin_names(session)
        session.commit()
    except Exception as exc:
        session.rollback()
        _finish(session, run, None, str(exc))
        raise
    summary = SyncSummary(
        "facilities",
        zone_label,
        len(result.elements),
        inserted,
        updated,
        skipped,
        deactivated=deactivated,
        admin_assigned=assigned,
        from_cache=result.from_cache,
        osm_timestamp=result.osm_timestamp,
        warning=warning,
    )
    _finish(session, run, summary, None)
    return summary
