"""REST endpoints for authentication (Task 3.2: POST /api/v1/auth/register)."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.modules.auth.schemas import RegisterRequest, UserPublicResponse
from app.modules.auth.service import AuthServiceError, register_user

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
