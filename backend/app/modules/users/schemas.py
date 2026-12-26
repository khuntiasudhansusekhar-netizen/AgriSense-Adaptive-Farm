"""Pydantic schemas for user profile and address self-service endpoints (Task 3.5)."""

from __future__ import annotations

import re
import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

_PHONE_RE = re.compile(r"^\+?[0-9]{10,15}$")
_PINCODE_RE = re.compile(r"^[0-9]{4,10}$")


class FarmerProfileSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    district: str | None
    state: str | None
    primary_crops: list[str] | None
    farming_experience_yrs: int | None


class VendorProfileSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    business_name: str
    gst_number: str | None
    district: str | None
    state: str | None
    verification_status: str
    latitude: Decimal | None
    longitude: Decimal | None


class BuyerProfileSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    buyer_type: str
    organization_name: str | None


class UserMeResponse(BaseModel):
    """Safe representation of the authenticated user's own account & profiles."""

    id: uuid.UUID
    full_name: str
    email: str | None
    phone: str | None
    roles: list[str]
    is_active: bool
    email_verified: bool
    phone_verified: bool
    preferred_lang: str
    created_at: datetime
    updated_at: datetime
    farmer_profile: FarmerProfileSummary | None = None
    vendor_profile: VendorProfileSummary | None = None
    buyer_profile: BuyerProfileSummary | None = None


class AddressCreateRequest(BaseModel):
    """Input payload for POST /api/v1/users/me/addresses."""

    model_config = ConfigDict(str_strip_whitespace=True)

    label: str | None = Field(default=None, max_length=50)
    recipient_name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., max_length=20)
    line1: str = Field(..., min_length=2, max_length=255)
    line2: str | None = Field(default=None, max_length=255)
    village_city: str = Field(..., min_length=2, max_length=100)
    district: str = Field(..., min_length=2, max_length=80)
    state: str = Field(..., min_length=2, max_length=80)
    pincode: str = Field(..., max_length=10)
    is_default: bool = False

    @field_validator("label", "line2", mode="before")
    @classmethod
    def empty_optional_to_none(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped or None
        return value

    @field_validator("phone", mode="before")
    @classmethod
    def compact_phone(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip().replace(" ", "").replace("-", "")
        return value

    @field_validator("phone", mode="after")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        if not _PHONE_RE.fullmatch(value):
            raise ValueError("Phone number must contain 10 to 15 digits (optional leading +).")
        return value

    @field_validator("pincode", mode="after")
    @classmethod
    def validate_pincode(cls, value: str) -> str:
        if not _PINCODE_RE.fullmatch(value):
            raise ValueError("Pincode must contain 4 to 10 digits.")
        return value


class AddressResponse(BaseModel):
    """Safe representation of a saved address owned by the authenticated user."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    label: str | None
    recipient_name: str
    phone: str
    line1: str
    line2: str | None
    village_city: str
    district: str
    state: str
    pincode: str
    is_default: bool
    created_at: datetime
    updated_at: datetime
