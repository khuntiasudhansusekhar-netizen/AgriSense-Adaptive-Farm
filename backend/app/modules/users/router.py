"""REST endpoints for authenticated user self-service profile & addresses (Task 3.5)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.users import User
from app.modules.auth.authorization import get_current_user_roles
from app.modules.auth.dependencies import get_current_user
from app.modules.users.schemas import AddressCreateRequest, AddressResponse, UserMeResponse
from app.modules.users.service import (
    create_user_address,
    get_user_address_by_id,
    get_user_me_profile,
    list_user_addresses,
)

router = APIRouter(prefix="/users", tags=["users"])


@router.get(
    "/me",
    response_model=UserMeResponse,
    summary="Get authenticated user profile and roles",
    responses={status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."}},
)
def get_me(
    current_user: User = Depends(get_current_user),
    roles: frozenset[str] = Depends(get_current_user_roles),
    db: Session = Depends(get_db),
) -> UserMeResponse:
    """Return the signed-in user's profile, live DB roles, and role summaries."""
    return get_user_me_profile(db, current_user, roles)


@router.get(
    "/me/addresses",
    response_model=list[AddressResponse],
    summary="List authenticated user's addresses",
    responses={status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."}},
)
def list_my_addresses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AddressResponse]:
    """Return only addresses owned by the signed-in user."""
    addresses = list_user_addresses(db, current_user)
    return [AddressResponse.model_validate(addr) for addr in addresses]


@router.post(
    "/me/addresses",
    response_model=AddressResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a delivery address for the authenticated user",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Validation failed."},
    },
)
def create_my_address(
    payload: AddressCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AddressResponse:
    """Create a delivery address owned strictly by the signed-in user."""
    address = create_user_address(db, current_user, payload)
    return AddressResponse.model_validate(address)


@router.get(
    "/me/addresses/{address_id}",
    response_model=AddressResponse,
    summary="Get one address owned by the authenticated user",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Authentication required."},
        status.HTTP_404_NOT_FOUND: {"description": "Address not found."},
    },
)
def get_my_address(
    address_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AddressResponse:
    """Return an address only if owned by the signed-in user (404 otherwise)."""
    address = get_user_address_by_id(db, current_user, address_id)
    return AddressResponse.model_validate(address)
