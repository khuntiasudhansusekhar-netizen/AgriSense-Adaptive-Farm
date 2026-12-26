"""ORM models for farms and farm plots (Task 4.2).

Follows `docs/DATABASE_DESIGN.md` Section 4.2 with approved Option A (`OQ-05`)
coordinates (`GeoCoordinatesMixin`: nullable `latitude`/`longitude NUMERIC(9,6)`).
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    Numeric,
    String,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import (
    Base,
    GeoCoordinatesMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
)


class Farm(Base, UUIDPrimaryKeyMixin, GeoCoordinatesMixin, TimestampMixin):
    """Agricultural farm owned by a single user account."""

    __tablename__ = "farms"
    __table_args__ = (
        CheckConstraint(
            "total_area_acres IS NULL OR total_area_acres > 0",
            name="total_area_positive",
        ),
        CheckConstraint(
            "latitude IS NULL OR (latitude >= -90 AND latitude <= 90)",
            name="latitude_range",
        ),
        CheckConstraint(
            "longitude IS NULL OR (longitude >= -180 AND longitude <= 180)",
            name="longitude_range",
        ),
        Index("ix_farms_owner_id", "owner_id"),
    )

    owner_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    total_area_acres: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    district: Mapped[str | None] = mapped_column(String(80), nullable=True)
    state: Mapped[str | None] = mapped_column(String(80), nullable=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default="true",
        default=True,
    )

    plots: Mapped[list[FarmPlot]] = relationship(
        back_populates="farm",
        cascade="all, delete-orphan",
    )


class FarmPlot(Base, UUIDPrimaryKeyMixin, GeoCoordinatesMixin, TimestampMixin):
    """Sub-plot belonging to a parent farm."""

    __tablename__ = "farm_plots"
    __table_args__ = (
        UniqueConstraint("farm_id", "name", name="uq_farm_plots_farm_id_name"),
        CheckConstraint(
            "area_acres IS NULL OR area_acres > 0",
            name="area_positive",
        ),
        CheckConstraint(
            "latitude IS NULL OR (latitude >= -90 AND latitude <= 90)",
            name="latitude_range",
        ),
        CheckConstraint(
            "longitude IS NULL OR (longitude >= -180 AND longitude <= 180)",
            name="longitude_range",
        ),
    )

    farm_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("farms.id", ondelete="CASCADE"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    area_acres: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    soil_type: Mapped[str | None] = mapped_column(String(60), nullable=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default="true",
        default=True,
    )

    farm: Mapped[Farm] = relationship(back_populates="plots")
