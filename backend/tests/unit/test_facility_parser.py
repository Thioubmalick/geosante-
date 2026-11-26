import json
from pathlib import Path

import pytest

from app.core.constants import FacilityType
from app.services.osm.facility_parser import (
    build_address,
    classify,
    extract_coordinates,
    extract_phone,
    extract_website,
    parse_facilities,
    parse_facility,
)

SAMPLE = json.loads((Path(__file__).parents[1] / "fixtures" / "overpass_sample.json").read_text())


@pytest.mark.parametrize(
    ("tags", "expected"),
    [
        ({"amenity": "pharmacy"}, FacilityType.PHARMACY),
        ({"amenity": "hospital", "healthcare": "clinic"}, FacilityType.HOSPITAL),  # amenity prioritaire
        ({"amenity": "doctors"}, FacilityType.MEDICAL_CENTRE),
        ({"healthcare": "centre"}, FacilityType.MEDICAL_CENTRE),
        ({"healthcare": "doctor;pharmacy"}, FacilityType.MEDICAL_CENTRE),
        ({"healthcare": "Clinic"}, FacilityType.CLINIC),
        ({"amenity": "dentist"}, None),
        ({}, None),
    ],
)
def test_classify(tags, expected):
    assert classify(tags) == expected


def test_coordinates_node_and_center():
    assert extract_coordinates({"type": "node", "lat": 14.5, "lon": -17.1}) == (14.5, -17.1)
    assert extract_coordinates({"type": "way", "center": {"lat": 14.5, "lon": -17.1}}) == (14.5, -17.1)


@pytest.mark.parametrize(
    "element",
    [
        {"type": "way", "lat": 14.5, "lon": -17.1},  # way sans centre : coordonnées non devinées
        {"type": "node", "lat": 95, "lon": -17.1},
        {"type": "node", "lat": "14", "lon": -17.1},
        {"type": "node", "lat": float("nan"), "lon": -17.1},
    ],
)
def test_coordinates_rejected(element):
    assert extract_coordinates(element) is None


def test_phone_website_address():
    assert extract_phone({"phone": "+221 1; +221 2"}) == "+221 1 / +221 2"
    assert extract_phone({"contact:phone": " 33 000 "}) == "33 000"
    assert extract_website({"website": "https://a.sn"}) == "https://a.sn"
    assert extract_website({"website": "www.a.sn"}) == "https://www.a.sn"
    assert extract_website({"website": "a.sn"}) is None
    assert extract_website({"website": "javascript:alert(1)"}) is None
    assert (
        build_address({"addr:housenumber": "12", "addr:street": "Rue X", "addr:suburb": "Medina"}) == "12 Rue X, Medina"
    )
    assert build_address({"addr:full": "Route de Rufisque"}) == "Route de Rufisque"
    assert build_address({}) is None


def test_parse_sample_dedupes_and_skips():
    records, skipped = parse_facilities(SAMPLE["elements"])
    keys = {(r.osm_type, r.osm_id) for r in records}
    # node/101 et way/101 sont deux objets distincts ; le doublon node/101 est fusionné.
    assert keys == {("node", 101), ("way", 101), ("node", 102), ("node", 103)}
    assert skipped == 3  # dentiste, way sans centre, latitude invalide
    by_key = {(r.osm_type, r.osm_id): r for r in records}
    assert by_key[("node", 101)].name == "Doublon"  # la dernière occurrence l'emporte
    assert by_key[("way", 101)].address == "12 Avenue Cheikh Anta Diop"
    assert by_key[("node", 102)].name is None  # sans nom : on ne l'invente pas
    assert by_key[("node", 103)].website is None


def test_parse_facility_cleans_text():
    record = parse_facility(SAMPLE["elements"][0])
    assert record is not None
    assert record.name == "Pharmacie Test"
    assert record.phone == "+221 33 000 00 00 / +221 77 000 00 00"
    assert record.website == "https://www.exemple.sn"
    assert record.facility_type is FacilityType.PHARMACY


@pytest.mark.parametrize(
    "element", [{"type": "area", "id": 1}, {"type": "node", "id": -5}, {"type": "node", "id": 1, "tags": "x"}]
)
def test_parse_facility_invalid_elements(element):
    assert parse_facility(element) is None
