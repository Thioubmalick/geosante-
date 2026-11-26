from __future__ import annotations

import hashlib
import json
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

logger = logging.getLogger(__name__)

RETRYABLE_STATUS = {429, 502, 503, 504}


class OverpassError(RuntimeError):
    """Échec définitif d'une requête Overpass."""


@dataclass(frozen=True)
class OverpassResult:
    elements: list[dict[str, Any]]
    osm_timestamp: str | None
    from_cache: bool


class OverpassClient:
    def __init__(
        self,
        url: str,
        *,
        timeout_s: int = 180,
        max_retries: int = 4,
        cache_dir: str | Path | None = None,
        cache_ttl_hours: float = 24,
        user_agent: str = "GeoSanteSenegal/1.0",
        transport: httpx.BaseTransport | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self.url = url
        self.timeout_s = timeout_s
        self.max_retries = max_retries
        self.cache_dir = Path(cache_dir) if cache_dir else None
        self.cache_ttl_s = cache_ttl_hours * 3600
        self._sleep = sleep
        self._http = httpx.Client(
            # Le délai HTTP dépasse le timeout côté serveur Overpass pour lui laisser répondre.
            timeout=httpx.Timeout(timeout_s + 30, connect=20),
            headers={"User-Agent": user_agent, "Accept": "application/json"},
            transport=transport,
        )

    def close(self) -> None:
        self._http.close()

    def __enter__(self) -> OverpassClient:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    def _cache_path(self, query: str) -> Path | None:
        if not self.cache_dir:
            return None
        digest = hashlib.sha256(f"{self.url}\n{query}".encode()).hexdigest()
        return self.cache_dir / f"{digest}.json"

    def _read_cache(self, path: Path | None) -> dict[str, Any] | None:
        if not path or not path.exists():
            return None
        if time.time() - path.stat().st_mtime > self.cache_ttl_s:
            return None
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            logger.warning("Cache Overpass illisible, ignoré : %s", path)
            return None

    def _write_cache(self, path: Path | None, payload: dict[str, Any]) -> None:
        if not path:
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload), encoding="utf-8")
        tmp.replace(path)  # écriture atomique

    def _backoff(self, attempt: int, retry_after: str | None) -> float:
        if retry_after and retry_after.isdigit():
            return min(float(retry_after), 120.0)
        return min(5.0 * (2**attempt), 60.0)

    def query(self, overpass_ql: str, *, use_cache: bool = True) -> OverpassResult:
        cache_path = self._cache_path(overpass_ql)
        if use_cache and (cached := self._read_cache(cache_path)) is not None:
            logger.info("Réponse Overpass lue depuis le cache (%s)", cache_path.name if cache_path else "")
            return self._to_result(cached, from_cache=True)

        last_error = "erreur inconnue"
        for attempt in range(self.max_retries + 1):
            try:
                response = self._http.post(self.url, data={"data": overpass_ql})
            except (httpx.TimeoutException, httpx.TransportError) as exc:
                last_error = f"erreur réseau : {exc.__class__.__name__}"
                wait = self._backoff(attempt, None)
            else:
                if response.status_code == 200:
                    try:
                        payload = response.json()
                    except ValueError as exc:
                        raise OverpassError("Réponse Overpass non JSON") from exc
                    remark = payload.get("remark") or ""
                    if "runtime error" in remark or "runtime remark" in remark:
                        # Le serveur a interrompu la requête (délai, mémoire) : résultat partiel.
                        last_error = f"erreur d'exécution Overpass : {remark.strip()[:200]}"
                        wait = self._backoff(attempt, None)
                    else:
                        self._write_cache(cache_path, payload)
                        return self._to_result(payload, from_cache=False)
                elif response.status_code in RETRYABLE_STATUS:
                    last_error = f"HTTP {response.status_code}"
                    wait = self._backoff(attempt, response.headers.get("Retry-After"))
                else:
                    raise OverpassError(
                        f"Requête Overpass refusée (HTTP {response.status_code}) : {response.text[:300]}"
                    )

            if attempt < self.max_retries:
                logger.warning(
                    "Overpass indisponible (%s), nouvelle tentative %d/%d dans %.0f s",
                    last_error,
                    attempt + 1,
                    self.max_retries,
                    wait,
                )
                self._sleep(wait)

        raise OverpassError(f"Overpass indisponible après {self.max_retries + 1} tentatives ({last_error})")

    @staticmethod
    def _to_result(payload: dict[str, Any], *, from_cache: bool) -> OverpassResult:
        elements = payload.get("elements")
        if not isinstance(elements, list):
            raise OverpassError("Réponse Overpass invalide : champ 'elements' absent")
        timestamp = (payload.get("osm3s") or {}).get("timestamp_osm_base")
        return OverpassResult(elements=elements, osm_timestamp=timestamp, from_cache=from_cache)
