from dataclasses import replace
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from sqlalchemy import select, text

from app.models import HealthFacility, SyncRun
from app.repositories import sync_repository as repo
from app.services import sync_service
from app.services.osm.overpass_client import OverpassClient
from tests.integration.conftest import FACILITIES


def test_upsert_is_idempotent_and_detects_changes(db_session):
    now = datetime.now(UTC)
    assert repo.upsert_facilities(db_session, FACILITIES, now) == (0, 0)
    changed = [replace(FACILITIES[0], name="Pharmacie Renommée"), *FACILITIES[1:]]
    assert repo.upsert_facilities(db_session, changed, now + timedelta(seconds=1)) == (0, 1)
    new = replace(FACILITIES[0], osm_id=777)
    assert repo.upsert_facilities(db_session, [new], now) == (1, 0)


def test_node_and_way_with_same_id_coexist(db_session):
    rows = db_session.execute(
        select(HealthFacility.osm_type, HealthFacility.name)
        .where(HealthFacility.osm_id == 1)
        .order_by(HealthFacility.osm_type)
    ).all()
    assert [tuple(r) for r in rows] == [("node", "Pharmacie Proche"), ("way", "Clinique Way")]


def test_deactivate_missing_scoped_to_zone(db_session):
    seen = datetime.now(UTC) + timedelta(days=1)
    zone_id = db_session.scalar(text("SELECT id FROM admin_areas WHERE name = 'Sud'"))
    assert repo.deactivate_missing(db_session, seen, zone_id) == 1  # seul l'établissement de « Sud »
    assert repo.count_active_in_zone(db_session, None) == 5


def test_generated_columns(db_session):
    row = db_session.execute(
        text(
            "SELECT ST_AsText(location::geometry), search_text FROM health_facilities WHERE osm_type='node' AND osm_id=5"
        )
    ).one()
    assert row[0] == "POINT(-16.93 14.79)"
    assert "pharmacie de mbour" in row[1]


def _client(payload):
    transport = httpx.MockTransport(lambda request: httpx.Response(200, json=payload))
    return OverpassClient("https://overpass.test", max_retries=0, transport=transport, sleep=lambda s: None)


def test_sync_service_end_to_end(db_session):
    payload = {
        "osm3s": {"timestamp_osm_base": "2026-11-15T00:00:00Z"},
        "elements": [
            {
                "type": "node",
                "id": f.osm_id,
                "lat": f.latitude,
                "lon": f.longitude,
                "tags": {**f.osm_tags, **({"name": f.name} if f.name else {})},
            }
            for f in FACILITIES
            if f.osm_type == "node"
        ]
        + [
            {"type": "node", "id": 5000, "lat": 14.7, "lon": -17.45, "tags": {"amenity": "hospital", "name": "Nouveau"}}
        ],
    }
    summary = sync_service.sync_facilities(db_session, _client(payload), zone="Thies", use_cache=False)
    assert summary.zone == "Thiès"
    assert summary.inserted == 1
    assert summary.deactivated == 1  # way/1 absent de la réponse et situé dans la zone
    run = db_session.scalars(select(SyncRun).order_by(SyncRun.id.desc())).first()
    assert run.status == "success" and run.osm_timestamp == "2026-11-15T00:00:00Z"
    created = db_session.scalars(select(HealthFacility).where(HealthFacility.osm_id == 5000)).one()
    assert created.city == "Thiès" and created.commune == "Nord"


def test_sync_guard_against_truncated_response(db_session):
    payload = {
        "elements": [{"type": "node", "id": 1, "lat": 14.6978, "lon": -17.4467, "tags": {"amenity": "pharmacy"}}]
    }
    summary = sync_service.sync_facilities(db_session, _client(payload), use_cache=False)
    assert summary.deactivated == 0 and summary.warning  # 1 reçu pour 6 actifs : rien n'est désactivé


def test_sync_empty_response_fails_without_changes(db_session):
    with pytest.raises(sync_service.SyncError):
        sync_service.sync_facilities(db_session, _client({"elements": []}), use_cache=False)
    assert repo.count_active_in_zone(db_session, None) == 6


def test_unknown_zone(db_session):
    with pytest.raises(sync_service.SyncError, match="Zone inconnue"):
        sync_service.sync_facilities(db_session, _client({"elements": []}), zone="Atlantide")
