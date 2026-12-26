"""Pydantic schemas for farm and plot CRUD endpoints (Task 4.2)."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

_AREA_MIN = Decimal("0")
_LAT_MIN = Decimal("-90")
_LAT_MAX = Decimal("90")
_LNG_MIN = Decimal("-180")
_LNG_MAX = Decimal("180")


def _blank_to_none(value: object) -> object:
    if isinstance(value, str):
        stripped = value.strip()
        return stripped or None
    return value


class FarmCreateRequest(BaseModel):
    """Input payload for POST /api/v1/farms (owner_id always derived server-side)."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(..., min_length=2, max_length=120)
    total_area_acres: Decimal | None = Field(
        default=None,
        gt=_AREA_MIN,
        max_digits=10,
        decimal_places=2,
    )
    district: str | None = Field(default=None, max_length=80)
    state: str | None = Field(default=None, max_length=80)
    latitude: Decimal | None = Field(
        default=None,
        ge=_LAT_MIN,
        le=_LAT_MAX,
        max_digits=9,
        decimal_places=6,
    )
    longitude: Decimal | None = Field(
        default=None,
        ge=_LNG_MIN,
        le=_LNG_MAX,
        max_digits=9,
        decimal_places=6,
    )

    @field_validator("district", "state", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: object) -> object:
        return _blank_to_none(value)


class FarmUpdateRequest(BaseModel):
    """Partial update payload for PATCH /api/v1/farms/{farm_id}."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=2, max_length=120)
    total_area_acres: Decimal | None = Field(
        default=None,
        gt=_AREA_MIN,
        max_digits=10,
        decimal_places=2,
    )
    district: str | None = Field(default=None, max_length=80)
    state: str | None = Field(default=None, max_length=80)
    latitude: Decimal | None = Field(
        default=None,
        ge=_LAT_MIN,
        le=_LAT_MAX,
        max_digits=9,
        decimal_places=6,
    )
    longitude: Decimal | None = Field(
        default=None,
        ge=_LNG_MIN,
        le=_LNG_MAX,
        max_digits=9,
        decimal_places=6,
    )
    is_active: bool | None = None

    @field_validator("district", "state", mode="before")
    @classmethod
    def normalize_optional_text(cls, value: object) -> object:
        return _blank_to_none(value)

    @field_validator("name")
    @classmethod
    def reject_explicit_null_name(cls, value: str | None) -> str | None:
        if value is None:
            raise ValueError("Farm name cannot be null.")
        return value

    @field_validator("is_active")
    @classmethod
    def reject_explicit_null_active(cls, value: bool | None) -> bool | None:
        if value is None:
            raise ValueError("is_active cannot be null.")
        return value


class FarmResponse(BaseModel):
    """Owner-only representation of a farm (exact GPS never exposed publicly)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    owner_id: uuid.UUID
    name: str
    total_area_acres: Decimal | None
    district: str | None
    state: str | None
    latitude: Decimal | None
    longitude: Decimal | None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class FarmListResponse(BaseModel):
    """Standard paginated response for GET /api/v1/farms."""

    items: list[FarmResponse]
    page: int
    page_size: int
    total: int


class PlotCreateRequest(BaseModel):
    """Input payload for POST /api/v1/farms/{farm_id}/plots."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(..., min_length=2, max_length=100)
    area_acres: Decimal | None = Field(
        default=None,
        gt=_AREA_MIN,
        max_digits=10,
        decimal_places=2,
    )
    soil_type: str | None = Field(default=None, max_length=60)
    latitude: Decimal | None = Field(
        default=None,
        ge=_LAT_MIN,
        le=_LAT_MAX,
        max_digits=9,
        decimal_places=6,
    )
    longitude: Decimal | None = Field(
        default=None,
        ge=_LNG_MIN,
        le=_LNG_MAX,
        max_digits=9,
        decimal_places=6,
    )

    @field_validator("soil_type", mode="before")
    @classmethod
    def normalize_optional_soil_type(cls, value: object) -> object:
        return _blank_to_none(value)


class PlotUpdateRequest(BaseModel):
    """Partial update payload for PATCH /api/v1/farms/{farm_id}/plots/{plot_id}."""

    model_config = ConfigDict(str_strip_whitespace=True)

    name: str | None = Field(default=None, min_length=2, max_length=100)
    area_acres: Decimal | None = Field(
        default=None,
        gt=_AREA_MIN,
        max_digits=10,
        decimal_places=2,
    )
    soil_type: str | None = Field(default=None, max_length=60)
    latitude: Decimal | None = Field(
        default=None,
        ge=_LAT_MIN,
        le=_LAT_MAX,
        max_digits=9,
        decimal_places=6,
    )
    longitude: Decimal | None = Field(
        default=None,
        ge=_LNG_MIN,
        le=_LNG_MAX,
        max_digits=9,
        decimal_places=6,
    )
    is_active: bool | None = None

    @field_validator("soil_type", mode="before")
    @classmethod
    def normalize_optional_soil_type(cls, value: object) -> object:
        return _blank_to_none(value)

    @field_validator("name")
    @classmethod
    def reject_explicit_null_name(cls, value: str | None) -> str | None:
        if value is None:
            raise ValueError("Plot name cannot be null.")
        return value

    @field_validator("is_active")
    @classmethod
    def reject_explicit_null_active(cls, value: bool | None) -> bool | None:
        if value is None:
            raise ValueError("is_active cannot be null.")
        return value


class PlotResponse(BaseModel):
    """Owner-only representation of a farm plot."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    farm_id: uuid.UUID
    name: str
    area_acres: Decimal | None
    soil_type: str | None
    latitude: Decimal | None
    longitude: Decimal | None
    is_active: bool
    created_at: datetime
    updated_at: datetime
