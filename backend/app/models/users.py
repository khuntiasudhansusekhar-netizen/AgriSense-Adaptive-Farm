"""ORM models for users, roles, role assignments, profiles, and addresses.

Follows `docs/DATABASE_DESIGN.md` Section 4.1 (Task 3.1).
Uses approved Option A coordinates (`GeoCoordinatesMixin`) instead of PostGIS.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    Uuid,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import (
    Base,
    GeoCoordinatesMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
)

if TYPE_CHECKING:
    from app.models.auth import RefreshToken

# Core role names seeded in migration 0002_auth_users (`expert` & `fpo` reserved for P2).
DEFAULT_ROLES: tuple[tuple[str, str], ...] = (
    ("farmer", "Manages own farms, devices, crops, produce listings, and sales orders."),
    ("vendor", "Manages own business profile, input listings, stock, and sales orders."),
    ("buyer", "Browses marketplace, manages cart, addresses, orders, and reviews."),
    ("admin", "Verifies sellers, moderates listings, handles disputes, views audit logs."),
)

VENDOR_VERIFICATION_STATUSES: tuple[str, ...] = (
    "PENDING",
    "VERIFIED",
    "REJECTED",
    "SUSPENDED",
)


class User(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Shared account entity for Farmer, Vendor, Buyer, and Admin roles."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "email IS NOT NULL OR phone IS NOT NULL",
            name="email_or_phone_required",
        ),
    )

    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True, unique=True)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True, unique=True)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="true", default=True)
    email_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false", default=False)
    phone_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false", default=False)
    preferred_lang: Mapped[str] = mapped_column(String(8), nullable=False, server_default="en", default="en")

    # Relationships
    user_roles: Mapped[list[UserRole]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )
    refresh_tokens: Mapped[list[RefreshToken]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )
    farmer_profile: Mapped[FarmerProfile | None] = relationship(
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    vendor_profile: Mapped[VendorProfile | None] = relationship(
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    buyer_profile: Mapped[BuyerProfile | None] = relationship(
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    addresses: Mapped[list[Address]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )


class Role(Base, UUIDPrimaryKeyMixin):
    """Named authorization role assignable to one or more users."""

    __tablename__ = "roles"

    name: Mapped[str] = mapped_column(String(32), nullable=False, unique=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    user_roles: Mapped[list[UserRole]] = relationship(
        back_populates="role",
        passive_deletes="all",
    )


class UserRole(Base):
    """Many-to-many join table allowing one account to hold multiple roles."""

    __tablename__ = "user_roles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    role_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("roles.id", ondelete="RESTRICT"),
        primary_key=True,
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    user: Mapped[User] = relationship(back_populates="user_roles")
    role: Mapped[Role] = relationship(back_populates="user_roles")


class FarmerProfile(Base, TimestampMixin):
    """Role-specific profile details for Farmer accounts."""

    __tablename__ = "farmer_profiles"
    __table_args__ = (
        CheckConstraint(
            "farming_experience_yrs IS NULL OR farming_experience_yrs >= 0",
            name="farming_experience_non_negative",
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    district: Mapped[str | None] = mapped_column(String(80), nullable=True)
    state: Mapped[str | None] = mapped_column(String(80), nullable=True)
    primary_crops: Mapped[list[str] | None] = mapped_column(ARRAY(String(80)), nullable=True)
    farming_experience_yrs: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)

    user: Mapped[User] = relationship(back_populates="farmer_profile")


class VendorProfile(Base, GeoCoordinatesMixin, TimestampMixin):
    """Role-specific business profile for Agricultural Vendor accounts."""

    __tablename__ = "vendor_profiles"
    __table_args__ = (
        CheckConstraint(
            "verification_status IN ('PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED')",
            name="valid_verification_status",
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    business_name: Mapped[str] = mapped_column(String(150), nullable=False)
    gst_number: Mapped[str | None] = mapped_column(String(20), nullable=True)
    district: Mapped[str | None] = mapped_column(String(80), nullable=True)
    state: Mapped[str | None] = mapped_column(String(80), nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        server_default="PENDING",
        default="PENDING",
    )

    user: Mapped[User] = relationship(back_populates="vendor_profile")


class BuyerProfile(Base, TimestampMixin):
    """Role-specific profile details for Buyer accounts."""

    __tablename__ = "buyer_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    buyer_type: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        server_default="INDIVIDUAL",
        default="INDIVIDUAL",
    )
    organization_name: Mapped[str | None] = mapped_column(String(150), nullable=True)

    user: Mapped[User] = relationship(back_populates="buyer_profile")


class Address(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Saved delivery/contact address owned by a user account."""

    __tablename__ = "addresses"
    __table_args__ = (
        Index("ix_addresses_user_id", "user_id"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    label: Mapped[str | None] = mapped_column(String(50), nullable=True)
    recipient_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    line1: Mapped[str] = mapped_column(String(255), nullable=False)
    line2: Mapped[str | None] = mapped_column(String(255), nullable=True)
    village_city: Mapped[str] = mapped_column(String(100), nullable=False)
    district: Mapped[str] = mapped_column(String(80), nullable=False)
    state: Mapped[str] = mapped_column(String(80), nullable=False)
    pincode: Mapped[str] = mapped_column(String(10), nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default="false", default=False)

    user: Mapped[User] = relationship(back_populates="addresses")
