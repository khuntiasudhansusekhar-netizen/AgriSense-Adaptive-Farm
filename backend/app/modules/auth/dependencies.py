"""Reusable FastAPI access-token authentication dependency (Task 3.3+)."""

from __future__ import annotations

import uuid

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.security import TokenValidationError, decode_access_token
from app.database.session import get_db
from app.models.users import User
from app.modules.auth.service import AuthDomainError, UserInactiveError

_bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    """Validate Bearer HS256 access JWT and load the corresponding active user."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise AuthDomainError(
            code="INVALID_ACCESS_TOKEN",
            message="Missing or invalid authentication token.",
            status_code=401,
        )

    try:
        payload = decode_access_token(credentials.credentials, settings)
    except TokenValidationError as exc:
        raise AuthDomainError(code=exc.code, message=exc.message, status_code=401) from exc

    user_id = uuid.UUID(payload["sub"])
    user = db.get(User, user_id)
    if user is None:
        raise AuthDomainError(
            code="INVALID_ACCESS_TOKEN",
            message="Invalid access token.",
            status_code=401,
        )
    if not user.is_active:
        raise UserInactiveError()

    return user
