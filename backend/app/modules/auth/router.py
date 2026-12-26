"""REST endpoints for authentication (Task 3.2: POST /api/v1/auth/register)."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.database.session import get_db
from app.models.users import User
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.schemas import (
    LoginRequest,
    LogoutRequest,
    LogoutResponse,
    RefreshTokenRequest,
    RegisterRequest,
    TokenResponse,
    UserPublicResponse,
)
from app.modules.auth.service import (
    AuthServiceError,
    authenticate_and_login,
    register_user,
    revoke_refresh_token,
    rotate_refresh_token,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=UserPublicResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user account",
    responses={
        status.HTTP_409_CONFLICT: {"description": "Email or phone already registered."},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Validation failed."},
    },
)
def register(
    payload: RegisterRequest,
    db: Session = Depends(get_db),
) -> UserPublicResponse:
    """Create a Farmer, Vendor, and/or Buyer account with Argon2id password hashing."""
    try:
        return register_user(db, payload)
    except AuthServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Log in with email or phone",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Invalid credentials."},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Validation failed."},
    },
)
def login(
    payload: LoginRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> TokenResponse:
    """Authenticate an active user and issue an access JWT + opaque refresh token."""
    return authenticate_and_login(db, payload, settings)


@router.post(
    "/refresh",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Rotate refresh token and issue a new token pair",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Invalid, expired, revoked, or reused token."},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Validation failed."},
    },
)
def refresh(
    payload: RefreshTokenRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> TokenResponse:
    """Atomically rotate a valid refresh token and detect revoked-token replay."""
    return rotate_refresh_token(db, payload.refresh_token, settings)


@router.post(
    "/logout",
    response_model=LogoutResponse,
    status_code=status.HTTP_200_OK,
    summary="Revoke the authenticated user's refresh token",
    responses={
        status.HTTP_401_UNAUTHORIZED: {"description": "Invalid or expired access/refresh token."},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Validation failed."},
    },
)
def logout(
    payload: LogoutRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LogoutResponse:
    """Revoke a refresh token belonging strictly to the authenticated user."""
    return revoke_refresh_token(db, current_user, payload.refresh_token)
