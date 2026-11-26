from functools import lru_cache
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "GéoSanté Sénégal API"
    environment: str = "development"
    database_url: str = "postgresql+psycopg://geosante:geosante@localhost:5434/geosante"
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173"]

    # Overpass / OpenStreetMap
    overpass_url: str = "https://overpass-api.de/api/interpreter"
    overpass_timeout_s: int = 180
    overpass_max_retries: int = 4
    overpass_cache_dir: str = ".cache/overpass"
    overpass_cache_ttl_hours: int = 24
    http_user_agent: str = "GeoSanteSenegal/1.0 (+https://www.openstreetmap.org/copyright)"

    # Pagination
    default_page_size: int = 50
    max_page_size: int = 200

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
