COUNTRY_AREA = 'area["ISO3166-1"="SN"][admin_level=2]'
# Overpass dérive l'identifiant d'une zone de celui de la relation : 3 600 000 000 + id.
OVERPASS_RELATION_AREA_OFFSET = 3_600_000_000


def area_selector(relation_id: int | None = None) -> str:
    """Sélecteur de zone : le pays entier, ou une relation administrative OSM."""
    if relation_id is None:
        return COUNTRY_AREA
    if relation_id <= 0:
        raise ValueError("Identifiant de relation OSM invalide")
    return f"area(id:{OVERPASS_RELATION_AREA_OFFSET + relation_id})"


def facilities_query(area: str, timeout_s: int = 180) -> str:
    # out center : Overpass donne le centre des ways et relations
    return (
        f"[out:json][timeout:{timeout_s}];\n"
        f"{area}->.zone;\n"
        "(\n"
        '  nwr(area.zone)["amenity"~"^(pharmacy|hospital|clinic|doctors)$"];\n'
        '  nwr(area.zone)["healthcare"~"^(pharmacy|hospital|clinic|centre|doctor)$"];\n'
        ");\n"
        "out center tags;"
    )


def admin_areas_query(levels: tuple[int, ...] = (4, 5, 8), timeout_s: int = 240) -> str:
    level_regex = "|".join(str(level) for level in levels)
    return (
        f"[out:json][timeout:{timeout_s}];\n"
        f"{COUNTRY_AREA}->.sn;\n"
        f'rel(area.sn)["boundary"="administrative"]["admin_level"~"^({level_regex})$"];\n'
        "out geom;"
    )
