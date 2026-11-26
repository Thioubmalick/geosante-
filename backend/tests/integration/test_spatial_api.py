import math

import pytest

from tests.integration.conftest import REF


def vincenty_m(lat1, lon1, lat2, lon2):
    """Distance géodésique WGS84 (formule inverse de Vincenty), référence indépendante de PostGIS."""
    a, f = 6378137.0, 1 / 298.257223563
    b = (1 - f) * a
    L = math.radians(lon2 - lon1)
    U1, U2 = math.atan((1 - f) * math.tan(math.radians(lat1))), math.atan((1 - f) * math.tan(math.radians(lat2)))
    sU1, cU1, sU2, cU2 = math.sin(U1), math.cos(U1), math.sin(U2), math.cos(U2)
    lam = L
    for _ in range(200):
        sl, cl = math.sin(lam), math.cos(lam)
        ss = math.hypot(cU2 * sl, cU1 * sU2 - sU1 * cU2 * cl)
        if ss == 0:
            return 0.0
        cs = sU1 * sU2 + cU1 * cU2 * cl
        sig = math.atan2(ss, cs)
        sa = cU1 * cU2 * sl / ss
        c2a = 1 - sa * sa
        c2sm = cs - 2 * sU1 * sU2 / c2a if c2a else 0
        C = f / 16 * c2a * (4 + f * (4 - 3 * c2a))
        prev, lam = lam, L + (1 - C) * f * sa * (sig + C * ss * (c2sm + C * cs * (-1 + 2 * c2sm**2)))
        if abs(lam - prev) < 1e-12:
            break
    u2 = c2a * (a * a - b * b) / (b * b)
    A = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)))
    B = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)))
    ds = B * ss * (c2sm + B / 4 * (cs * (-1 + 2 * c2sm**2) - B / 6 * c2sm * (-3 + 4 * ss**2) * (-3 + 4 * c2sm**2)))
    return b * A * (sig - ds)


def names(items):
    return [i["name"] for i in items]


PARAMS = {"lat": REF[0], "lon": REF[1]}


@pytest.mark.parametrize(
    ("radius", "expected"),
    [
        (1, ["Pharmacie Proche"]),
        (3, ["Pharmacie Proche", None, "Hôpital Général de Thiès Test"]),
        (5, ["Pharmacie Proche", None, "Hôpital Général de Thiès Test", "Clinique Way"]),
        (10, ["Pharmacie Proche", None, "Hôpital Général de Thiès Test", "Clinique Way", "Clinique Lointaine"]),
    ],
)
def test_nearby_radius_sorted_and_excludes_inactive(client, radius, expected):
    r = client.get("/api/facilities/nearby", params={**PARAMS, "radius_km": radius})
    assert r.status_code == 200
    body = r.json()
    assert names(body["items"]) == expected
    assert body["total"] == len(expected)
    distances = [i["distance_km"] for i in body["items"]]
    assert distances == sorted(distances)
    assert all(d <= radius for d in distances)


def test_distances_match_geodesic_reference(client):
    items = client.get("/api/facilities/nearby", params={**PARAMS, "radius_km": 100}).json()["items"]
    assert len(items) == 6
    for item in items:
        expected = vincenty_m(REF[0], REF[1], item["latitude"], item["longitude"])
        assert item["distance_km"] * 1000 == pytest.approx(expected, abs=1.0)  # arrondi API au mètre


def test_nearest_limit_type_and_radius(client):
    r = client.get("/api/facilities/nearest", params=PARAMS)
    assert r.status_code == 200 and len(r.json()) == 5
    pharmacies = client.get("/api/facilities/nearest", params={**PARAMS, "type": "pharmacy"}).json()
    assert names(pharmacies) == ["Pharmacie Proche", "Pharmacie de M'bour"]
    bounded = client.get("/api/facilities/nearest", params={**PARAMS, "type": "pharmacy", "max_radius_km": 10}).json()
    assert names(bounded) == ["Pharmacie Proche"]
    multi = client.get("/api/facilities/nearest", params={**PARAMS, "type": ["hospital", "clinic"], "limit": 2}).json()
    assert names(multi) == ["Hôpital Général de Thiès Test", "Clinique Way"]


def test_list_filters_and_pagination(client):
    all_items = client.get("/api/facilities", params={"limit": 2}).json()
    assert all_items["total"] == 6 and len(all_items["items"]) == 2
    page2 = client.get("/api/facilities", params={"limit": 2, "offset": 2}).json()
    assert not set(names(all_items["items"])) & set(names(page2["items"]))
    city = client.get("/api/facilities", params={"city": "thies"}).json()
    assert city["total"] == 5
    assert {i["region"] for i in city["items"]} == {"Testregion"}
    nord = client.get("/api/facilities", params={"commune": "Nord", "type": "clinic"}).json()
    assert sorted(names(nord["items"])) == ["Clinique Lointaine", "Clinique Way"]
    sud = client.get("/api/facilities", params={"commune": "sud"}).json()
    assert names(sud["items"]) == [None]


def test_list_with_point_and_radius(client):
    r = client.get("/api/facilities", params={**PARAMS, "radius_km": 1}).json()
    assert names(r["items"]) == ["Pharmacie Proche"] and r["items"][0]["distance_km"] == pytest.approx(0.553, abs=0.002)


def test_search_accents_apostrophes_and_ranking(client):
    assert names(client.get("/api/facilities/search", params={"q": "hopital thies"}).json()["items"]) == [
        "Hôpital Général de Thiès Test"
    ]
    assert names(client.get("/api/facilities/search", params={"q": "mbour"}).json()["items"]) == ["Pharmacie de M'bour"]
    clinics = client.get("/api/facilities/search", params={"q": "clinique"}).json()
    assert clinics["total"] == 2
    assert client.get("/api/facilities/search", params={"q": "fermée"}).json()["total"] == 0  # inactif exclu
    assert client.get("/api/facilities/search", params={"q": "%%"}).json()["total"] == 0  # pas de joker LIKE


def test_detail_and_privacy(client):
    items = client.get("/api/facilities/search", params={"q": "pharmacie proche"}).json()["items"]
    detail = client.get(f"/api/facilities/{items[0]['id']}").json()
    assert detail["osm_url"] == "https://www.openstreetmap.org/node/1"
    assert detail["facility_type_label"] == "Pharmacie"
    assert detail["extra_tags"] == {"dispensing": "yes"}  # pas d'e-mail exposé
    assert detail["city"] == "Thiès" and detail["commune"] == "Nord"


def test_statistics_exclude_inactive(client):
    stats = client.get("/api/facilities/statistics").json()
    assert stats["total"] == 6
    by_type = {t["facility_type"]: t["count"] for t in stats["by_type"]}
    assert by_type == {"pharmacy": 2, "hospital": 1, "clinic": 2, "medical_centre": 1}
    assert stats["completeness"]["with_name"] == 5
    assert stats["by_city"][0] == {
        "name": "Thiès",
        "count": 5,
        "by_type": {"pharmacy": 1, "hospital": 1, "clinic": 2, "medical_centre": 1},
    }


@pytest.mark.parametrize(
    ("url", "params"),
    [
        ("/api/facilities/nearby", {"lat": 91, "lon": 0}),
        ("/api/facilities/nearby", {"lat": 14, "lon": -17, "radius_km": 0}),
        ("/api/facilities/nearby", {"lat": 14, "lon": -17, "radius_km": 101}),
        ("/api/facilities", {"radius_km": 3}),
        ("/api/facilities", {"lat": 14}),
        ("/api/facilities", {"type": "dentist"}),
        ("/api/facilities", {"limit": 500}),
        ("/api/facilities/search", {"q": "a"}),
        ("/api/facilities/nearest", {"lat": "abc", "lon": 0}),
        ("/api/analysis/coverage", {"zone_id": 1, "cell_km": 0.1}),
    ],
)
def test_validation_errors(client, url, params):
    r = client.get(url, params=params)
    assert r.status_code == 422
    assert "detail" in r.json()


def test_not_found(client):
    assert client.get("/api/facilities/99999").status_code == 404
    assert client.get("/api/facilities/0").status_code == 422
    assert client.get("/api/analysis/coverage", params={"zone_id": 99999}).status_code == 404


def test_markers_and_density(client):
    markers = client.get("/api/facilities/markers", params={"type": "pharmacy"}).json()
    assert len(markers) == 2 and set(markers[0]) == {
        "id",
        "name",
        "facility_type",
        "address",
        "commune",
        "city",
        "latitude",
        "longitude",
    }
    assert client.get("/api/analysis/density").json()["count"] == 6


def test_zones(client):
    departments = client.get("/api/zones").json()
    assert [(z["name"], z["facility_count"]) for z in departments] == [("Thiès", 5)]
    communes = client.get("/api/zones", params={"kind": "commune", "department": "Thies"}).json()
    assert {z["name"]: z["facility_count"] for z in communes} == {"Nord": 4, "Sud": 1}
    assert all(z["department"] == "Thiès" and z["region"] == "Testregion" for z in communes)


def test_coverage_grid_counts_are_consistent(client):
    zone_id = client.get("/api/zones").json()[0]["id"]
    body = client.get("/api/analysis/coverage", params={"zone_id": zone_id, "cell_km": 2}).json()
    summary, features = body["summary"], body["grid"]["features"]
    assert summary["facilities_in_zone"] == 5
    assert sum(f["properties"]["facility_count"] for f in features) == 5
    assert summary["cell_count"] == len(features) > 100
    assert summary["empty_cells"] == sum(1 for f in features if f["properties"]["facility_count"] == 0)
    assert all(f["geometry"]["type"] in {"Polygon", "MultiPolygon"} for f in features)
    assert "officielle" in body["disclaimer"]


def test_coverage_rejects_too_fine_grid(client):
    zone_id = client.get("/api/zones", params={"kind": "region"}).json()[0]["id"]
    r = client.get("/api/analysis/coverage", params={"zone_id": zone_id, "cell_km": 0.5})
    assert r.status_code == 422 and "Maille trop fine" in r.json()["detail"]


def test_communes_and_distribution(client):
    communes = client.get("/api/analysis/communes", params={"city": "Thiès"}).json()["communes"]["features"]
    counts = {f["properties"]["name"]: f["properties"]["facility_count"] for f in communes}
    assert counts == {"Nord": 4, "Sud": 1}
    dist = client.get("/api/analysis/distribution", params={"level": "region"}).json()["items"]
    assert dist[0]["name"] == "Testregion" and dist[0]["count"] == 6  # inclut la pharmacie de M'bour
    assert dist[0]["density_per_1000km2"] == pytest.approx(
        6 / dist[0]["area_km2"] * 1000, abs=0.005
    )  # arrondi à 2 décimales


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok", "database": "ok"}
