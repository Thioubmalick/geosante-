"""
python -m app.scripts.sync_osm all
python -m app.scripts.sync_osm facilities --zone Thiès
python -m app.scripts.sync_osm facilities --list-zones
"""

from __future__ import annotations

import argparse
import logging
import sys
from dataclasses import asdict

from app.core.config import get_settings
from app.database.session import SessionLocal
from app.repositories.sync_repository import list_zone_names
from app.services.osm.overpass_client import OverpassError
from app.services.sync_service import SyncError, build_client, sync_admin_areas, sync_facilities


def _print(summary) -> None:
    data = asdict(summary)
    print(f"\n✔ Collecte « {data.pop('kind')} », zone : {data.pop('zone')}")
    for key, value in data.items():
        if value is not None:
            print(f"  {key:<16} {value}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Synchronisation des données OpenStreetMap")
    parser.add_argument("target", choices=["admin", "facilities", "all"])
    parser.add_argument("--zone", help="Département ou région (défaut : tout le Sénégal)")
    parser.add_argument("--no-cache", action="store_true", help="Ignorer le cache Overpass local")
    parser.add_argument("--list-zones", action="store_true", help="Lister les zones disponibles")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    settings = get_settings()
    with SessionLocal() as session:
        if args.list_zones:
            for kind, name in list_zone_names(session):
                print(f"{'Région' if kind == 'region' else 'Département':<12} {name}")
            return 0
        try:
            with build_client(settings) as client:
                if args.target in {"admin", "all"}:
                    _print(sync_admin_areas(session, client, use_cache=not args.no_cache))
                if args.target in {"facilities", "all"}:
                    _print(sync_facilities(session, client, zone=args.zone, use_cache=not args.no_cache))
        except (SyncError, OverpassError) as exc:
            print(f"✘ {exc}", file=sys.stderr)
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
