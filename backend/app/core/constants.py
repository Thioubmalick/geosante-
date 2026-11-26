from enum import StrEnum


class FacilityType(StrEnum):
    PHARMACY = "pharmacy"
    HOSPITAL = "hospital"
    CLINIC = "clinic"
    MEDICAL_CENTRE = "medical_centre"


FACILITY_TYPE_LABELS: dict[FacilityType, str] = {
    FacilityType.PHARMACY: "Pharmacie",
    FacilityType.HOSPITAL: "Hôpital",
    FacilityType.CLINIC: "Clinique",
    FacilityType.MEDICAL_CENTRE: "Centre médical",
}


class AdminKind(StrEnum):
    REGION = "region"
    DEPARTMENT = "department"
    COMMUNE = "commune"


# admin_level OSM au Sénégal : 4 région, 5 département, 8 commune
ADMIN_LEVEL_KIND: dict[int, AdminKind] = {
    4: AdminKind.REGION,
    5: AdminKind.DEPARTMENT,
    8: AdminKind.COMMUNE,
}

OSM_SOURCE = "OpenStreetMap"
# UTM 28N
METRIC_SRID = 32628
