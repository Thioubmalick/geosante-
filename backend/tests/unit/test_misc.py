import math

import pytest

from app.core.config import Settings
from app.repositories.facility_repository import normalize_query
from app.services.analysis_service import hexagon_area_km2


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("Thiès", "thies"), ("M'bour", "mbour"), ("Hôpital  Général", "hopital general"), ("%_'; DROP", "drop")],
)
def test_normalize_query(raw, expected):
    assert normalize_query(raw) == expected


def test_hexagon_area():
    assert hexagon_area_km2(1) == pytest.approx(3 * math.sqrt(3) / 2)


def test_cors_origins_from_comma_string():
    settings = Settings(cors_origins="http://a.test, http://b.test", _env_file=None)
    assert settings.cors_origins == ["http://a.test", "http://b.test"]
