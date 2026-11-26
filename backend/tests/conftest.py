import os

from pydantic_settings import BaseSettings, SettingsConfigDict


class _TestSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    test_database_url: str | None = None


TEST_DATABASE_URL = _TestSettings().test_database_url
if TEST_DATABASE_URL:
    # Doit être défini avant l'import de l'application (création du moteur SQLAlchemy).
    os.environ["DATABASE_URL"] = TEST_DATABASE_URL
