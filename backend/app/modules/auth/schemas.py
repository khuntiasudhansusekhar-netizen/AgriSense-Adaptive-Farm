"""Pydantic schemas for authentication registration (Task 3.2)."""

from __future__ import annotations

import re
import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

AllowedSelfRegisterRole = Literal["farmer", "vendor", "buyer"]
PreferredLanguage = Literal["en", "hi", "or"]

ALLOWED_SELF_REGISTER_ROLES: frozenset[str] = frozenset({"farmer", "vendor", "buyer"})
_PHONE_RE = re.compile(r"^\+?[0-9]{10,15}$")


class RegisterRequest(BaseModel):
    """Input payload for POST /api/v1/auth/register."""

    model_config = ConfigDict(str_strip_whitespace=True)

    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=20)
    password: str = Field(..., min_length=8, max_length=128)
    roles: list[AllowedSelfRegisterRole] = Field(..., min_length=1)
    preferred_lang: PreferredLanguage = "en"
    vendor_business_name: str | None = Field(default=None, min_length=2, max_length=150)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_empty_email(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped or None
        return value

    @field_validator("email", mode="after")
    @classmethod
    def normalize_email(cls, value: EmailStr | None) -> str | None:
        if value is None:
            return None
        return str(value).strip().lower()

    @field_validator("phone", mode="before")
    @classmethod
    def normalize_phone_before_validation(cls, value: object) -> object:
        if isinstance(value, str):
            compact = value.strip().replace(" ", "").replace("-", "")
            return compact or None
        return value

    @field_validator("phone", mode="after")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if not _PHONE_RE.fullmatch(value):
            raise ValueError("Phone number must contain 10 to 15 digits (optional leading +).")
        return value

    @field_validator("roles", mode="after")
    @classmethod
    def deduplicate_roles(cls, value: list[AllowedSelfRegisterRole]) -> list[AllowedSelfRegisterRole]:
        # Preserve caller order while removing duplicate role entries.
        unique: list[AllowedSelfRegisterRole] = list(dict.fromkeys(value))
        return unique

    @field_validator("vendor_business_name", mode="before")
    @classmethod
    def normalize_empty_business_name(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped or None
        return value

    @model_validator(mode="after")
    def validate_cross_field_rules(self) -> RegisterRequest:
        if self.email is None and self.phone is None:
            raise ValueError("Either email or phone must be provided.")
        if "vendor" in self.roles and not self.vendor_business_name:
            raise ValueError("vendor_business_name is required when registering with the vendor role.")
        return self


class UserPublicResponse(BaseModel):
    """Safe public representation of a user account (never exposes secrets)."""

    model_config = ConfigDict(from_attributes=True)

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


class LoginRequest(BaseModel):
    """Input payload for POST /api/v1/auth/login (email or phone identifier)."""

    model_config = ConfigDict(str_strip_whitespace=True)

    identifier: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class RefreshTokenRequest(BaseModel):
    """Input payload for POST /api/v1/auth/refresh."""

    model_config = ConfigDict(str_strip_whitespace=True)

    refresh_token: str = Field(..., min_length=16, max_length=512)


class LogoutRequest(BaseModel):
    """Input payload for POST /api/v1/auth/logout."""

    model_config = ConfigDict(str_strip_whitespace=True)

    refresh_token: str = Field(..., min_length=16, max_length=512)


class TokenResponse(BaseModel):
    """Token pair response returned by login and refresh (Option A: JSON body)."""

    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    user: UserPublicResponse


class LogoutResponse(BaseModel):
    """Safe confirmation returned by POST /api/v1/auth/logout."""

    message: str = "Logged out successfully."
