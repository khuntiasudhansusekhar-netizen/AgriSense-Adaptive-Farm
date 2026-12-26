"""Application settings loaded from environment variables and optional `.env`."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Repo root: backend/app/core/config.py -> parents[3]
REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_ENV_FILE = REPO_ROOT / ".env"


class Settings(BaseSettings):
    """Typed runtime configuration for AgriSense Adaptive Farm (Task 2.3 scope)."""

    model_config = SettingsConfigDict(
        env_file=DEFAULT_ENV_FILE,
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_name: str = "AgriSense Adaptive Farm"
    app_version: str = "0.1.0"
    app_env: str = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    default_currency: str = "INR"

    # Security (never log or return secret_key in API responses)
    secret_key: SecretStr = SecretStr("dev-only-insecure-placeholder-change-in-env")
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = Field(default=30, ge=1, le=120)
    jwt_refresh_token_expire_days: int = Field(default=7, ge=1, le=90)

    # Database — PostgreSQL 18 (real credentials ONLY in gitignored `.env`)
    database_url: SecretStr = SecretStr(
        "postgresql+psycopg://agrisense:CHANGE_ME_LOCAL_DB_PASSWORD@127.0.0.1:5432/agrisense_db"
    )
    db_echo: bool = False
    db_pool_size: int = Field(default=5, ge=1, le=50)
    db_max_overflow: int = Field(default=10, ge=0, le=50)

    # CORS — comma-separated list from ALLOWED_ORIGINS
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Smart Farm safety flags (OQ-04 provisional defaults — automation stays OFF)
    iot_simulator_mode: bool = True
    physical_pump_automation_enabled: bool = False
    auto_irrigation_enabled: bool = False
    min_tank_level_pct: int = Field(default=20, ge=0, le=100)
    max_pump_duration_sec: int = Field(default=600, gt=0)
    command_expiry_sec: int = Field(default=60, gt=0)
    device_offline_timeout_sec: int = Field(default=180, gt=0)

    # Marketplace flags (OQ-02 & OQ-06 approved defaults)
    payment_mode: str = "cod_test"
    regulated_inputs_enabled: bool = False

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated ALLOWED_ORIGINS into a clean list of origins."""
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @model_validator(mode="after")
    def validate_security_settings(self) -> "Settings":
        """Reject unsupported JWT algorithms and weak/placeholder secrets in staging/prod."""
        if self.jwt_algorithm != "HS256":
            raise ValueError("Only HS256 JWT algorithm is currently approved.")

        if self.app_env.strip().lower() in {"staging", "production"}:
            secret = self.secret_key.get_secret_value().strip()
            lowered = secret.lower()
            if (
                len(secret) < 32
                or lowered.startswith("dev-only-")
                or lowered.startswith("change_me")
            ):
                raise ValueError(
                    "SECRET_KEY must be a strong non-placeholder secret (at least 32 characters) "
                    "in staging and production environments."
                )
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance so env parsing happens once per process."""
    return Settings()
