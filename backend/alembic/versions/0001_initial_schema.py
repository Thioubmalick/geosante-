"""Schéma initial : établissements de santé, zones administratives, journal de collecte.

Revision ID: 0001_initial
Revises:
Create Date: 2026-11-15
"""

from collections.abc import Sequence

import geoalchemy2
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.execute("CREATE EXTENSION IF NOT EXISTS unaccent")
    # Normalisation pour la recherche : minuscules, sans accents ni apostrophes.
    # Déclarée IMMUTABLE (dictionnaire unaccent figé) pour servir dans une colonne générée.
    op.execute(
        """
        CREATE OR REPLACE FUNCTION geosante_normalize(txt text) RETURNS text
        LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
          SELECT btrim(regexp_replace(
                   regexp_replace(lower(public.unaccent('public.unaccent'::regdictionary, txt)),
                                  '[''’`]', '', 'g'),
                   '[^a-z0-9]+', ' ', 'g'))
        $$
        """
    )

    op.create_table(
        "health_facilities",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("osm_type", sa.String(8), nullable=False),
        sa.Column("osm_id", sa.BigInteger(), nullable=False),
        sa.Column("name", sa.String(255)),
        sa.Column("facility_type", sa.String(32), nullable=False),
        sa.Column("address", sa.Text()),
        sa.Column("city", sa.String(120)),
        sa.Column("commune", sa.String(160)),
        sa.Column("region", sa.String(120)),
        sa.Column("phone", sa.String(120)),
        sa.Column("website", sa.String(500)),
        sa.Column("opening_hours", sa.String(255)),
        sa.Column("operator", sa.String(255)),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column(
            "location",
            geoalchemy2.Geography(geometry_type="POINT", srid=4326, spatial_index=False),
            sa.Computed(
                "(ST_SetSRID(ST_MakePoint(longitude, latitude), 4326))::geography", persisted=True
            ),
        ),
        sa.Column(
            "search_text",
            sa.Text(),
            sa.Computed(
                "geosante_normalize(coalesce(name, '') || ' ' || coalesce(city, '') || ' ' || "
                "coalesce(commune, '') || ' ' || coalesce(region, '') || ' ' || coalesce(address, ''))",
                persisted=True,
            ),
        ),
        sa.Column("source", sa.String(64), nullable=False, server_default="OpenStreetMap"),
        sa.Column("osm_tags", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("osm_type", "osm_id", name="uq_health_facilities_osm"),
        sa.CheckConstraint("osm_type IN ('node', 'way', 'relation')", name="ck_hf_osm_type"),
        sa.CheckConstraint(
            "facility_type IN ('pharmacy', 'hospital', 'clinic', 'medical_centre')",
            name="ck_hf_facility_type",
        ),
        sa.CheckConstraint("latitude BETWEEN -90 AND 90", name="ck_hf_latitude"),
        sa.CheckConstraint("longitude BETWEEN -180 AND 180", name="ck_hf_longitude"),
        sa.CheckConstraint("name IS NULL OR length(btrim(name)) > 0", name="ck_hf_name_not_blank"),
    )
    op.create_index("ix_hf_location", "health_facilities", ["location"], postgresql_using="gist")
    op.create_index("ix_hf_facility_type", "health_facilities", ["facility_type"])
    op.create_index("ix_hf_city", "health_facilities", ["city"])
    op.create_index("ix_hf_commune", "health_facilities", ["commune"])
    op.create_index(
        "ix_hf_search_text_trgm",
        "health_facilities",
        ["search_text"],
        postgresql_using="gin",
        postgresql_ops={"search_text": "gin_trgm_ops"},
    )

    op.create_table(
        "admin_areas",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("osm_id", sa.BigInteger(), nullable=False, unique=True),
        sa.Column("osm_name", sa.String(200), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("admin_level", sa.SmallInteger(), nullable=False),
        sa.Column(
            "geom",
            geoalchemy2.Geometry(geometry_type="MULTIPOLYGON", srid=4326, spatial_index=False),
            nullable=False,
        ),
        sa.Column("area_km2", sa.Float(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("kind IN ('region', 'department', 'commune')", name="ck_admin_kind"),
        sa.CheckConstraint("ST_IsValid(geom)", name="ck_admin_geom_valid"),
    )
    op.create_index("ix_admin_areas_geom", "admin_areas", ["geom"], postgresql_using="gist")
    op.create_index("ix_admin_areas_kind_name", "admin_areas", ["kind", "name"])

    op.create_table(
        "sync_runs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("zone", sa.String(200), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="running"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("finished_at", sa.DateTime(timezone=True)),
        sa.Column("osm_timestamp", sa.String(40)),
        sa.Column("fetched_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("inserted_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("updated_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("skipped_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("deactivated_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("error_message", sa.Text()),
        sa.CheckConstraint("kind IN ('facilities', 'admin_areas')", name="ck_sync_kind"),
        sa.CheckConstraint("status IN ('running', 'success', 'failed')", name="ck_sync_status"),
    )


def downgrade() -> None:
    op.drop_table("sync_runs")
    op.drop_index("ix_admin_areas_kind_name", table_name="admin_areas")
    op.drop_index("ix_admin_areas_geom", table_name="admin_areas")
    op.drop_table("admin_areas")
    op.drop_table("health_facilities")
    op.execute("DROP FUNCTION IF EXISTS geosante_normalize(text)")
