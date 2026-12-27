"""Owner-scoped business logic for farms and farm plots (Task 4.2)."""

from __future__ import annotations

import uuid

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.farms import Farm, FarmPlot
from app.models.users import User
from app.modules.auth.authorization import ResourceNotFoundError, verify_resource_owner
from app.modules.auth.service import AuthDomainError
from app.modules.farms.schemas import (
    FarmCreateRequest,
    FarmListResponse,
    FarmResponse,
    FarmUpdateRequest,
    PlotCreateRequest,
    PlotUpdateRequest,
)

_PLOT_UNIQUE_CONSTRAINT = "uq_farm_plots_farm_id_name"


class DuplicatePlotNameError(AuthDomainError):
    """Raised when a plot name already exists within the same farm (409)."""

    def __init__(self) -> None:
        super().__init__(
            code="DUPLICATE_PLOT_NAME",
            message="A plot with this name already exists in this farm.",
            status_code=409,
        )


class FarmArchivedError(AuthDomainError):
    """Raised when creating or reactivating a plot under an archived farm (409)."""

    def __init__(self) -> None:
        super().__init__(
            code="FARM_ARCHIVED",
            message="Cannot create or reactivate a plot under an archived farm.",
            status_code=409,
        )


def _is_duplicate_plot_constraint(exc: IntegrityError) -> bool:
    orig = getattr(exc, "orig", None)
    diag = getattr(orig, "diag", None)
    constraint_name = getattr(diag, "constraint_name", None)
    if isinstance(constraint_name, str) and constraint_name == _PLOT_UNIQUE_CONSTRAINT:
        return True
    return _PLOT_UNIQUE_CONSTRAINT in str(orig or exc)


def _owned_farm_stmt(
    farm_id: uuid.UUID,
    owner_id: uuid.UUID,
    *,
    for_update: bool = False,
):
    stmt = select(Farm).where(Farm.id == farm_id, Farm.owner_id == owner_id)
    if for_update:
        stmt = stmt.with_for_update()
    return stmt


def _get_owned_farm(
    db: Session,
    farm_id: uuid.UUID,
    current_user: User,
    *,
    for_update: bool = False,
) -> Farm:
    """Fetch a farm strictly owned by `current_user`; return 404 otherwise.

    When `for_update=True`, acquires a PostgreSQL row-level `FOR UPDATE` lock
    on the parent farm so archive/create/reactivate transitions serialize cleanly.
    """
    farm = db.scalar(_owned_farm_stmt(farm_id, current_user.id, for_update=for_update))
    if farm is None:
        raise ResourceNotFoundError("Farm not found.")

    # Defense-in-depth owner guard (no automatic admin bypass; default 404).
    verify_resource_owner(farm.owner_id, current_user)
    return farm


def _get_owned_plot_with_farm(
    db: Session,
    farm_id: uuid.UUID,
    plot_id: uuid.UUID,
    current_user: User,
    *,
    lock_farm: bool = False,
) -> tuple[Farm, FarmPlot]:
    """Fetch an owned farm and child plot belonging strictly to that farm."""
    farm = _get_owned_farm(db, farm_id, current_user, for_update=lock_farm)
    stmt = select(FarmPlot).where(
        FarmPlot.id == plot_id,
        FarmPlot.farm_id == farm.id,
    )
    plot = db.scalar(stmt)
    if plot is None:
        raise ResourceNotFoundError("Plot not found.")
    return farm, plot


def _cascade_archive_active_plots(db: Session, farm_id: uuid.UUID) -> None:
    """Soft-archive all currently active child plots for the given farm (D3)."""
    db.execute(
        update(FarmPlot)
        .where(FarmPlot.farm_id == farm_id, FarmPlot.is_active.is_(True))
        .values(is_active=False)
    )


def create_farm(
    db: Session,
    current_user: User,
    payload: FarmCreateRequest,
) -> Farm:
    farm = Farm(
        owner_id=current_user.id,
        name=payload.name,
        total_area_acres=payload.total_area_acres,
        district=payload.district,
        state=payload.state,
        latitude=payload.latitude,
        longitude=payload.longitude,
        is_active=True,
    )
    try:
        db.add(farm)
        db.commit()
        db.refresh(farm)
    except Exception:
        db.rollback()
        raise
    return farm


def list_farms(
    db: Session,
    current_user: User,
    *,
    page: int = 1,
    page_size: int = 20,
    include_archived: bool = False,
) -> FarmListResponse:
    filters = [Farm.owner_id == current_user.id]
    if not include_archived:
        filters.append(Farm.is_active.is_(True))

    total = db.scalar(select(func.count()).select_from(Farm).where(*filters)) or 0
    offset = (page - 1) * page_size
    stmt = (
        select(Farm)
        .where(*filters)
        .order_by(Farm.created_at.desc(), Farm.id.desc())
        .offset(offset)
        .limit(page_size)
    )
    rows = list(db.scalars(stmt).all())
    return FarmListResponse(
        items=[FarmResponse.model_validate(row) for row in rows],
        page=page,
        page_size=page_size,
        total=total,
    )


def get_farm(
    db: Session,
    farm_id: uuid.UUID,
    current_user: User,
) -> Farm:
    return _get_owned_farm(db, farm_id, current_user)


def update_farm(
    db: Session,
    farm_id: uuid.UUID,
    current_user: User,
    payload: FarmUpdateRequest,
) -> Farm:
    updates = payload.model_dump(exclude_unset=True)
    is_archiving = updates.get("is_active") is False

    # Lock parent farm row before checking/updating archive state to serialize
    # against concurrent plot creations or reactivations.
    farm = _get_owned_farm(db, farm_id, current_user, for_update=is_archiving)
    for field, value in updates.items():
        setattr(farm, field, value)

    try:
        if is_archiving:
            _cascade_archive_active_plots(db, farm.id)
        db.commit()
        db.refresh(farm)
    except Exception:
        db.rollback()
        raise
    return farm


def archive_farm(
    db: Session,
    farm_id: uuid.UUID,
    current_user: User,
) -> Farm:
    """Soft-archive the farm and all currently active child plots atomically (D3)."""
    farm = _get_owned_farm(db, farm_id, current_user, for_update=True)
    try:
        farm.is_active = False
        _cascade_archive_active_plots(db, farm.id)
        db.commit()
        db.refresh(farm)
    except Exception:
        db.rollback()
        raise
    return farm


def create_plot(
    db: Session,
    farm_id: uuid.UUID,
    current_user: User,
    payload: PlotCreateRequest,
) -> FarmPlot:
    # Acquire parent-farm row lock before checking farm.is_active so a concurrent
    # archive cannot commit an active plot under an archived farm.
    farm = _get_owned_farm(db, farm_id, current_user, for_update=True)
    if not farm.is_active:
        raise FarmArchivedError()

    plot = FarmPlot(
        farm_id=farm.id,
        name=payload.name,
        area_acres=payload.area_acres,
        soil_type=payload.soil_type,
        latitude=payload.latitude,
        longitude=payload.longitude,
        is_active=True,
    )
    try:
        db.add(plot)
        db.commit()
        db.refresh(plot)
    except IntegrityError as exc:
        db.rollback()
        if _is_duplicate_plot_constraint(exc):
            raise DuplicatePlotNameError() from exc
        raise
    except Exception:
        db.rollback()
        raise
    return plot


def list_plots(
    db: Session,
    farm_id: uuid.UUID,
    current_user: User,
    *,
    include_archived: bool = False,
) -> list[FarmPlot]:
    farm = _get_owned_farm(db, farm_id, current_user)
    filters = [FarmPlot.farm_id == farm.id]
    if not include_archived:
        filters.append(FarmPlot.is_active.is_(True))

    stmt = (
        select(FarmPlot)
        .where(*filters)
        .order_by(FarmPlot.created_at.desc(), FarmPlot.id.desc())
    )
    return list(db.scalars(stmt).all())


def update_plot(
    db: Session,
    farm_id: uuid.UUID,
    plot_id: uuid.UUID,
    current_user: User,
    payload: PlotUpdateRequest,
) -> FarmPlot:
    updates = payload.model_dump(exclude_unset=True)
    is_reactivating = updates.get("is_active") is True

    # Lock parent farm row when reactivating so a concurrent archive cannot race.
    farm, plot = _get_owned_plot_with_farm(
        db,
        farm_id,
        plot_id,
        current_user,
        lock_farm=is_reactivating,
    )
    if is_reactivating and not farm.is_active:
        raise FarmArchivedError()

    for field, value in updates.items():
        setattr(plot, field, value)

    try:
        db.commit()
        db.refresh(plot)
    except IntegrityError as exc:
        db.rollback()
        if _is_duplicate_plot_constraint(exc):
            raise DuplicatePlotNameError() from exc
        raise
    except Exception:
        db.rollback()
        raise
    return plot


def archive_plot(
    db: Session,
    farm_id: uuid.UUID,
    plot_id: uuid.UUID,
    current_user: User,
) -> FarmPlot:
    _farm, plot = _get_owned_plot_with_farm(db, farm_id, plot_id, current_user)
    try:
        plot.is_active = False
        db.commit()
        db.refresh(plot)
    except Exception:
        db.rollback()
        raise
    return plot
