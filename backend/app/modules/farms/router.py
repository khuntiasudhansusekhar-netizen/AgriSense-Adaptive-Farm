"""REST endpoints for farmer-owned farms and plots (Task 4.2)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.users import User
from app.modules.auth.authorization import require_roles
from app.modules.farms.schemas import (
    FarmCreateRequest,
    FarmListResponse,
    FarmResponse,
    FarmUpdateRequest,
    PlotCreateRequest,
    PlotResponse,
    PlotUpdateRequest,
)
from app.modules.farms.service import (
    archive_farm,
    archive_plot,
    create_farm,
    create_plot,
    get_farm,
    list_farms,
    list_plots,
    update_farm,
    update_plot,
)

router = APIRouter(prefix="/farms", tags=["farms"])
require_farmer = require_roles("farmer")


@router.post(
    "",
    response_model=FarmResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a farm owned by the authenticated farmer",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."},
        status.HTTP_403_FORBIDDEN: {"description": "Farmer role required."},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Validation failed."},
    },
)
def create_my_farm(
    payload: FarmCreateRequest,
    current_user: User = Depends(require_farmer),
    db: Session = Depends(get_db),
) -> FarmResponse:
    farm = create_farm(db, current_user, payload)
    return FarmResponse.model_validate(farm)


@router.get(
    "",
    response_model=FarmListResponse,
    summary="List farms owned by the authenticated farmer",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."},
        status.HTTP_403_FORBIDDEN: {"description": "Farmer role required."},
    },
)
def list_my_farms(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    include_archived: bool = Query(default=False),
    current_user: User = Depends(require_farmer),
    db: Session = Depends(get_db),
) -> FarmListResponse:
    return list_farms(
        db,
        current_user,
        page=page,
        page_size=page_size,
        include_archived=include_archived,
    )


@router.get(
    "/{farm_id}",
    response_model=FarmResponse,
    summary="Get one farm owned by the authenticated farmer",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."},
        status.HTTP_403_FORBIDDEN: {"description": "Farmer role required."},
        status.HTTP_404_NOT_FOUND: {"description": "Farm not found."},
    },
)
def get_my_farm(
    farm_id: uuid.UUID,
    current_user: User = Depends(require_farmer),
    db: Session = Depends(get_db),
) -> FarmResponse:
    farm = get_farm(db, farm_id, current_user)
    return FarmResponse.model_validate(farm)


@router.patch(
    "/{farm_id}",
    response_model=FarmResponse,
    summary="Update a farm owned by the authenticated farmer",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."},
        status.HTTP_403_FORBIDDEN: {"description": "Farmer role required."},
        status.HTTP_404_NOT_FOUND: {"description": "Farm not found."},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Validation failed."},
    },
)
def update_my_farm(
    farm_id: uuid.UUID,
    payload: FarmUpdateRequest,
    current_user: User = Depends(require_farmer),
    db: Session = Depends(get_db),
) -> FarmResponse:
    farm = update_farm(db, farm_id, current_user, payload)
    return FarmResponse.model_validate(farm)


@router.delete(
    "/{farm_id}",
    response_model=FarmResponse,
    summary="Soft-archive a farm and its active plots",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."},
        status.HTTP_403_FORBIDDEN: {"description": "Farmer role required."},
        status.HTTP_404_NOT_FOUND: {"description": "Farm not found."},
    },
)
def delete_my_farm(
    farm_id: uuid.UUID,
    current_user: User = Depends(require_farmer),
    db: Session = Depends(get_db),
) -> FarmResponse:
    farm = archive_farm(db, farm_id, current_user)
    return FarmResponse.model_validate(farm)


@router.post(
    "/{farm_id}/plots",
    response_model=PlotResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a plot inside an owned farm",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."},
        status.HTTP_403_FORBIDDEN: {"description": "Farmer role required."},
        status.HTTP_404_NOT_FOUND: {"description": "Farm not found."},
        status.HTTP_409_CONFLICT: {
            "description": "Plot name already exists in this farm, or parent farm is archived."
        },
        status.HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Validation failed."},
    },
)
def create_my_plot(
    farm_id: uuid.UUID,
    payload: PlotCreateRequest,
    current_user: User = Depends(require_farmer),
    db: Session = Depends(get_db),
) -> PlotResponse:
    plot = create_plot(db, farm_id, current_user, payload)
    return PlotResponse.model_validate(plot)


@router.get(
    "/{farm_id}/plots",
    response_model=list[PlotResponse],
    summary="List plots inside an owned farm",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."},
        status.HTTP_403_FORBIDDEN: {"description": "Farmer role required."},
        status.HTTP_404_NOT_FOUND: {"description": "Farm not found."},
    },
)
def list_my_plots(
    farm_id: uuid.UUID,
    include_archived: bool = Query(default=False),
    current_user: User = Depends(require_farmer),
    db: Session = Depends(get_db),
) -> list[PlotResponse]:
    plots = list_plots(db, farm_id, current_user, include_archived=include_archived)
    return [PlotResponse.model_validate(plot) for plot in plots]


@router.patch(
    "/{farm_id}/plots/{plot_id}",
    response_model=PlotResponse,
    summary="Update a plot inside an owned farm",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."},
        status.HTTP_403_FORBIDDEN: {"description": "Farmer role required."},
        status.HTTP_404_NOT_FOUND: {"description": "Farm or plot not found."},
        status.HTTP_409_CONFLICT: {
            "description": "Plot name already exists in this farm, or parent farm is archived."
        },
        status.HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Validation failed."},
    },
)
def update_my_plot(
    farm_id: uuid.UUID,
    plot_id: uuid.UUID,
    payload: PlotUpdateRequest,
    current_user: User = Depends(require_farmer),
    db: Session = Depends(get_db),
) -> PlotResponse:
    plot = update_plot(db, farm_id, plot_id, current_user, payload)
    return PlotResponse.model_validate(plot)


@router.delete(
    "/{farm_id}/plots/{plot_id}",
    response_model=PlotResponse,
    summary="Soft-archive a plot inside an owned farm",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."},
        status.HTTP_403_FORBIDDEN: {"description": "Farmer role required."},
        status.HTTP_404_NOT_FOUND: {"description": "Farm or plot not found."},
    },
)
def delete_my_plot(
    farm_id: uuid.UUID,
    plot_id: uuid.UUID,
    current_user: User = Depends(require_farmer),
    db: Session = Depends(get_db),
) -> PlotResponse:
    plot = archive_plot(db, farm_id, plot_id, current_user)
    return PlotResponse.model_validate(plot)
