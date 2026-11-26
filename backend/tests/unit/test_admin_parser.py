import pytest

from app.services.osm.admin_parser import display_name, parse_admin_areas, relation_to_multipolygon


def way(coords, role="outer"):
    return {"type": "way", "role": role, "geometry": [{"lon": x, "lat": y} for x, y in coords]}


def test_polygon_from_split_ways_with_hole():
    relation = {
        "type": "relation",
        "id": 1,
        "members": [
            way([(0, 0), (4, 0), (4, 4)]),
            way([(4, 4), (0, 4), (0, 0)]),  # l'anneau extérieur est découpé en deux ways
            way([(1, 1), (2, 1), (2, 2), (1, 2), (1, 1)], role="inner"),
        ],
    }
    geom = relation_to_multipolygon(relation)
    assert geom is not None and geom.is_valid
    assert geom.area == pytest.approx(16 - 1)


def test_open_ring_is_rejected():
    assert relation_to_multipolygon({"members": [way([(0, 0), (1, 0), (1, 1)])]}) is None


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("Département de Thiès", "Thiès"),
        ("Département d'Oussouye", "Oussouye"),
        ("Département de M'bour", "M'bour"),
        ("Région de Dakar", "Dakar"),
        ("Commune de Grand-Dakar", "Grand-Dakar"),
        ("Communauté rurale de Touba Mosquée", "Touba Mosquée"),
        ("Dakar", "Dakar"),
    ],
)
def test_display_name(raw, expected):
    assert display_name(raw) == expected


def test_parse_admin_areas_filters_levels():
    square = [way([(0, 0), (1, 0), (1, 1), (0, 1), (0, 0)])]
    elements = [
        {"type": "relation", "id": 10, "tags": {"admin_level": "5", "name": "Département de Test"}, "members": square},
        {"type": "relation", "id": 11, "tags": {"admin_level": "7", "name": "Arrondissement X"}, "members": square},
        {"type": "relation", "id": 12, "tags": {"admin_level": "8"}, "members": square},
    ]
    records, skipped = parse_admin_areas(elements)
    assert [(r.osm_id, r.kind.value, r.name) for r in records] == [(10, "department", "Test")]
    assert skipped == 2
