from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # --- Database -----------------------------------------------------------
    # A full SQLAlchemy URL. Defaults target the docker-compose `db` service.
    DATABASE_URL: str = (
        "postgresql+psycopg2://inventory:inventory@db:5432/inventory"
    )

    # Connection pool tuning.
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20
    DB_POOL_PRE_PING: bool = True
    DB_ECHO: bool = False

    # --- API ----------------------------------------------------------------
    API_TITLE: str = "Inventory & Order Management System"
    API_VERSION: str = "1.0.0"

    # Comma-separated list of allowed CORS origins.
    # e.g. "http://localhost:5173,http://localhost:3000"
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    @property
    def cors_origins_list(self) -> list[str]:
        return [
            origin.strip()
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance (parsed once per process)."""
    return Settings()


settings = get_settings()
