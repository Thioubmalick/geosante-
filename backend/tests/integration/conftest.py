from __future__ import annotations

from datetime import UTC, datetime

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from shapely.geometry import MultiPolygon, box
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker

from app.core.constants import AdminKind, FacilityType
from app.repositories import sync_repository
from app.services.osm.admin_parser import AdminAreaRecord
from app.services.osm.facility_parser import FacilityRecord
from tests.conftest import TEST_DATABASE_URL

# Point de référence : centre-ville de Dakar.
REF = (14.6928, -17.4467)


def _require_test_db() -> str:
    if not TEST_DATABASE_URL:
        pytest.skip("TEST_DATABASE_URL non défini : tests d'intégration ignorés")
    database = make_url(TEST_DATABASE_URL).database or ""
    if not database.endswith("_test"):
        pytest.exit(f"Refus d'exécuter les tests sur « {database} » : le nom doit finir par _test", 2)
    return TEST_DATABASE_URL


@pytest.fixture(scope="session")
def engine():
    url = _require_test_db()
    eng = create_engine(url)
    try:
        with eng.connect() as conn:
            conn.execute(text("SELECT 1"))
    except OperationalError:
        pytest.skip("Base de test PostGIS injoignable (docker compose up -d db ?)")
    cfg = Config("alembic.ini")
    cfg.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")  # les migrations elles-mêmes sont testées
    yield eng
    eng.dispose()


# Balise OSM réelle correspondant à chaque catégorie.
OSM_AMENITY = {
    FacilityType.PHARMACY: "pharmacy",
    FacilityType.HOSPITAL: "hospital",
    FacilityType.CLINIC: "clinic",
    FacilityType.MEDICAL_CENTRE: "doctors",
}


def facility(osm_id: int, ftype: FacilityType, lat: float, lon: float, name: str | None, **kw) -> FacilityRecord:
    return FacilityRecord(
        osm_type=kw.pop("osm_type", "node"),
        osm_id=osm_id,
        facility_type=ftype,
        latitude=lat,
        longitude=lon,
        name=name,
        osm_tags=kw.pop("osm_tags", {"amenity": OSM_AMENITY[ftype]}),
        **kw,
    )


# Décalages en latitude : 0,005° ≈ 553 m ; 0,02° ≈ 2,21 km ; 0,065° ≈ 7,19 km.
FACILITIES = [
    facility(
        1,
        FacilityType.PHARMACY,
        REF[0] + 0.005,
        REF[1],
        "Pharmacie Proche",
        phone="+221 33 111 11 11",
        osm_tags={"amenity": "pharmacy", "dispensing": "yes", "contact:email": "prive@example.org"},
    ),
    facility(2, FacilityType.HOSPITAL, REF[0] + 0.02, REF[1], "Hôpital Général de Thiès Test"),
    facility(3, FacilityType.CLINIC, REF[0] + 0.065, REF[1], "Clinique Lointaine"),
    facility(4, FacilityType.MEDICAL_CENTRE, REF[0] - 0.01, REF[1], None),
    facility(1, FacilityType.CLINIC, REF[0] + 0.03, REF[1], "Clinique Way", osm_type="way"),  # même id que node/1
    facility(5, FacilityType.PHARMACY, 14.79, -16.93, "Pharmacie de M'bour"),  # ~55 km, hors zone test
]
INACTIVE = facility(99, FacilityType.PHARMACY, REF[0] + 0.001, REF[1], "Pharmacie Fermée")

# Zones : une région et un département couvrant Dakar ; deux communes qui se partagent la zone.
ZONES = [
    # Région assez vaste (~47 000 km²) pour tester le refus d'une grille trop fine.
    AdminAreaRecord(
        9001, "Région de Testregion", "Testregion", AdminKind.REGION, 4, MultiPolygon([box(-18.0, 14.0, -16.0, 16.0)])
    ),
    AdminAreaRecord(
        9002, "Département de Thiès", "Thiès", AdminKind.DEPARTMENT, 5, MultiPolygon([box(-17.6, 14.5, -17.2, 14.9)])
    ),
    AdminAreaRecord(
        9003, "Commune de Nord", "Nord", AdminKind.COMMUNE, 8, MultiPolygon([box(-17.6, 14.6928, -17.2, 14.9)])
    ),
    AdminAreaRecord(
        9004, "Commune de Sud", "Sud", AdminKind.COMMUNE, 8, MultiPolygon([box(-17.6, 14.5, -17.2, 14.6928)])
    ),
]


@pytest.fixture(scope="session")
def seeded(engine):
    Session = sessionmaker(bind=engine)
    with Session() as session:
        session.execute(text("TRUNCATE health_facilities, admin_areas, sync_runs RESTART IDENTITY"))
        sync_repository.upsert_admin_areas(session, ZONES)
        old = datetime(2020, 1, 1, tzinfo=UTC)
        sync_repository.upsert_facilities(session, [INACTIVE], old)
        sync_repository.upsert_facilities(session, FACILITIES, datetime.now(UTC))
        sync_repository.deactivate_missing(session, datetime(2021, 1, 1, tzinfo=UTC), None)
        sync_repository.assign_admin_names(session)
        session.commit()
    return engine


@pytest.fixture(scope="session")
def client(seeded):
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def db_session(seeded):
    """Session dans une transaction annulée en fin de test (isolation)."""
    connection = seeded.connect()
    transaction = connection.begin()
    session = sessionmaker(bind=connection, join_transaction_mode="create_savepoint")()
    yield session
    session.close()
    transaction.rollback()
    connection.close()
