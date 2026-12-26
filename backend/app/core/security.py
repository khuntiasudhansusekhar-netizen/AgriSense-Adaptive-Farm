"""Security utilities: Argon2id passwords, HS256 JWT access tokens, and opaque refresh tokens.

Never logs or exposes plaintext passwords, tokens, token hashes, or signing secrets.
"""

from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from pwdlib import PasswordHash
from pwdlib.exceptions import UnknownHashError

from app.core.config import Settings

# OWASP-recommended Argon2id configuration managed by pwdlib.
_password_hasher = PasswordHash.recommended()
# Precomputed dummy hash used to reduce timing differences on unknown-user logins.
_DUMMY_PASSWORD_HASH = _password_hasher.hash("dummy-timing-equalizer-never-matches")


class TokenValidationError(Exception):
    """Raised when a JWT access token is invalid or expired."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using Argon2id with a unique random salt."""
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored Argon2id hash safely.

    Returns False for wrong passwords or malformed stored hashes instead of crashing.
    """
    if not password_hash:
        return False
    try:
        return _password_hasher.verify(plain_password, password_hash)
    except (UnknownHashError, ValueError, TypeError):
        return False


def verify_dummy_password(plain_password: str) -> None:
    """Run Argon2id verification against a dummy hash to equalize unknown-user timing."""
    verify_password(plain_password, _DUMMY_PASSWORD_HASH)


def generate_refresh_token() -> str:
    """Generate a cryptographically random opaque refresh token."""
    return secrets.token_urlsafe(48)


def hash_token(raw_token: str) -> str:
    """Compute SHA-256 hex digest (64 chars) of an opaque refresh token."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_access_token(
    user_id: uuid.UUID,
    roles: list[str],
    settings: Settings,
    now: datetime | None = None,
) -> tuple[str, int]:
    """Create a signed HS256 JWT access token returning (token, expires_in_seconds)."""
    issued_at = now if now is not None else datetime.now(timezone.utc)
    if issued_at.tzinfo is None:
        issued_at = issued_at.replace(tzinfo=timezone.utc)
    expires_in = settings.jwt_access_token_expire_minutes * 60
    expires_at = issued_at + timedelta(seconds=expires_in)

    payload: dict[str, Any] = {
        "sub": str(user_id),
        "roles": list(roles),
        "iat": int(issued_at.timestamp()),
        "exp": int(expires_at.timestamp()),
        "type": "access",
    }
    token = jwt.encode(
        payload,
        settings.secret_key.get_secret_value(),
        algorithm=settings.jwt_algorithm,
    )
    return token, expires_in


def decode_access_token(token: str, settings: Settings) -> dict[str, Any]:
    """Validate HS256 signature, expiration, token type, and required claims."""
    if not token or not isinstance(token, str):
        raise TokenValidationError("INVALID_ACCESS_TOKEN", "Invalid access token.")

    try:
        payload = jwt.decode(
            token,
            settings.secret_key.get_secret_value(),
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "roles", "iat", "exp", "type"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise TokenValidationError("ACCESS_TOKEN_EXPIRED", "Access token has expired.") from exc
    except jwt.InvalidTokenError as exc:
        raise TokenValidationError("INVALID_ACCESS_TOKEN", "Invalid access token.") from exc

    if payload.get("type") != "access":
        raise TokenValidationError("INVALID_ACCESS_TOKEN", "Invalid access token type.")

    sub = payload.get("sub")
    roles = payload.get("roles")
    if not isinstance(sub, str) or not isinstance(roles, list) or not all(isinstance(r, str) for r in roles):
        raise TokenValidationError("INVALID_ACCESS_TOKEN", "Invalid access token claims.")

    try:
        uuid.UUID(sub)
    except ValueError as exc:
        raise TokenValidationError("INVALID_ACCESS_TOKEN", "Invalid access token subject.") from exc

    return payload
