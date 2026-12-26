"""Health check endpoints for liveness and PostgreSQL readiness."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Response, status
from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.database.session import check_db_connection

router = APIRouter(tags=["health"])


class HealthResponse(BaseModel):
    """Non-sensitive service health & safety mode payload."""

    status: str
    service: str
    version: str
    environment: str
    default_currency: str
    iot_simulator_mode: bool
    physical_pump_automation_enabled: bool
    auto_irrigation_enabled: bool
    regulated_inputs_enabled: bool
    timestamp_utc: datetime


class DatabaseHealthResponse(BaseModel):
    """Non-sensitive database readiness payload (never exposes credentials)."""

    status: str
    database: str
    timestamp_utc: datetime


@router.get("/health", response_model=HealthResponse, summary="Service health check")
def get_health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Return backend liveness status and safe runtime flags (never secrets)."""
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        default_currency=settings.default_currency,
        iot_simulator_mode=settings.iot_simulator_mode,
        physical_pump_automation_enabled=settings.physical_pump_automation_enabled,
        auto_irrigation_enabled=settings.auto_irrigation_enabled,
        regulated_inputs_enabled=settings.regulated_inputs_enabled,
        timestamp_utc=datetime.now(timezone.utc),
    )


def _probe_database() -> bool:
    """Zero-argument FastAPI dependency wrapper around `check_db_connection`."""
    return check_db_connection()


@router.get(
    "/health/db",
    response_model=DatabaseHealthResponse,
    summary="Database readiness check",
    responses={
        status.HTTP_503_SERVICE_UNAVAILABLE: {
            "description": "Database is unreachable or misconfigured."
        }
    },
)
def get_database_health(
    response: Response,
    is_connected: bool = Depends(_probe_database),
) -> DatabaseHealthResponse:
    """Probe PostgreSQL connectivity with `SELECT 1` without leaking details."""
    if not is_connected:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return DatabaseHealthResponse(
            status="error",
            database="unavailable",
            timestamp_utc=datetime.now(timezone.utc),
        )
    return DatabaseHealthResponse(
        status="ok",
        database="connected",
        timestamp_utc=datetime.now(timezone.utc),
    )
