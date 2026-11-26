import httpx
import pytest

from app.services.osm.overpass_client import OverpassClient, OverpassError
from app.services.osm.queries import area_selector, facilities_query

OK_PAYLOAD = {"osm3s": {"timestamp_osm_base": "2026-11-15T00:00:00Z"}, "elements": [{"type": "node", "id": 1}]}


def make_client(responses, tmp_path=None, **kwargs):
    calls = []
    sleeps = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        result = responses[min(len(calls) - 1, len(responses) - 1)]
        if isinstance(result, Exception):
            raise result
        return result

    client = OverpassClient(
        "https://overpass.test/api/interpreter",
        max_retries=3,
        cache_dir=tmp_path,
        transport=httpx.MockTransport(handler),
        sleep=sleeps.append,
        **kwargs,
    )
    return client, calls, sleeps


def test_success_and_user_agent():
    client, calls, _ = make_client([httpx.Response(200, json=OK_PAYLOAD)], user_agent="GeoSanteSenegal/test")
    result = client.query("[out:json];node(1);out;")
    assert result.elements == OK_PAYLOAD["elements"]
    assert result.osm_timestamp == "2026-11-15T00:00:00Z"
    assert calls[0].headers["user-agent"] == "GeoSanteSenegal/test"
    assert b"data=" in calls[0].content


def test_retries_on_429_with_retry_after():
    client, calls, sleeps = make_client(
        [httpx.Response(429, headers={"Retry-After": "7"}), httpx.Response(504), httpx.Response(200, json=OK_PAYLOAD)]
    )
    assert client.query("q").elements
    assert len(calls) == 3
    assert sleeps == [7.0, 10.0]  # Retry-After respecté, puis attente exponentielle


def test_runtime_error_remark_is_retried_then_fails():
    payload = {"elements": [], "remark": 'runtime error: Query timed out in "query"'}
    client, calls, _ = make_client([httpx.Response(200, json=payload)])
    with pytest.raises(OverpassError, match="4 tentatives"):
        client.query("q")
    assert len(calls) == 4


def test_bad_request_is_not_retried():
    client, calls, _ = make_client([httpx.Response(400, text="parse error")])
    with pytest.raises(OverpassError, match="HTTP 400"):
        client.query("q")
    assert len(calls) == 1


def test_network_error_retried():
    client, calls, _ = make_client([httpx.ConnectError("boom"), httpx.Response(200, json=OK_PAYLOAD)])
    assert client.query("q").elements
    assert len(calls) == 2


def test_cache_avoids_second_call(tmp_path):
    client, calls, _ = make_client([httpx.Response(200, json=OK_PAYLOAD)], tmp_path=tmp_path)
    first = client.query("q")
    second = client.query("q")
    assert not first.from_cache and second.from_cache
    assert len(calls) == 1
    third = client.query("q", use_cache=False)
    assert not third.from_cache and len(calls) == 2


def test_queries():
    assert area_selector() == 'area["ISO3166-1"="SN"][admin_level=2]'
    assert area_selector(2906477) == "area(id:3602906477)"
    with pytest.raises(ValueError):
        area_selector(0)
    query = facilities_query(area_selector(1), timeout_s=60)
    assert "[timeout:60]" in query and "out center tags;" in query and "area(id:3600000001)" in query
