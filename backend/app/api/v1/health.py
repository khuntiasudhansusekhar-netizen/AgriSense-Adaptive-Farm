"""Health check endpoint for Task 2.3 (no database dependency yet)."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.config import Settings, get_settings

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
