from datetime import datetime

from geoalchemy2 import Geography
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Computed,
    DateTime,
    Float,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.constants import OSM_SOURCE
from app.database.base import Base


class HealthFacility(Base):
    __tablename__ = "health_facilities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    osm_type: Mapped[str] = mapped_column(String(8), nullable=False)
    osm_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    name: Mapped[str | None] = mapped_column(String(255))
    facility_type: Mapped[str] = mapped_column(String(32), nullable=False)
    address: Mapped[str | None] = mapped_column(Text)
    city: Mapped[str | None] = mapped_column(String(120))
    commune: Mapped[str | None] = mapped_column(String(160))
    region: Mapped[str | None] = mapped_column(String(120))
    phone: Mapped[str | None] = mapped_column(String(120))
    website: Mapped[str | None] = mapped_column(String(500))
    opening_hours: Mapped[str | None] = mapped_column(String(255))
    operator: Mapped[str | None] = mapped_column(String(255))
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location: Mapped[object] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False),
        Computed(
            "(ST_SetSRID(ST_MakePoint(longitude, latitude), 4326))::geography",
            persisted=True,
        ),
    )
    search_text: Mapped[str | None] = mapped_column(
        Text,
        Computed(
            "geosante_normalize(coalesce(name, '') || ' ' || coalesce(city, '') || ' ' || "
            "coalesce(commune, '') || ' ' || coalesce(region, '') || ' ' || coalesce(address, ''))",
            persisted=True,
        ),
    )
    source: Mapped[str] = mapped_column(String(64), nullable=False, default=OSM_SOURCE)
    osm_tags: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (
        UniqueConstraint("osm_type", "osm_id", name="uq_health_facilities_osm"),
        CheckConstraint("osm_type IN ('node', 'way', 'relation')", name="ck_hf_osm_type"),
        CheckConstraint(
            "facility_type IN ('pharmacy', 'hospital', 'clinic', 'medical_centre')",
            name="ck_hf_facility_type",
        ),
        CheckConstraint("latitude BETWEEN -90 AND 90", name="ck_hf_latitude"),
        CheckConstraint("longitude BETWEEN -180 AND 180", name="ck_hf_longitude"),
        CheckConstraint("name IS NULL OR length(btrim(name)) > 0", name="ck_hf_name_not_blank"),
        Index("ix_hf_location", "location", postgresql_using="gist"),
        Index("ix_hf_facility_type", "facility_type"),
        Index("ix_hf_city", "city"),
        Index("ix_hf_commune", "commune"),
        Index(
            "ix_hf_search_text_trgm",
            "search_text",
            postgresql_using="gin",
            postgresql_ops={"search_text": "gin_trgm_ops"},
        ),
    )
