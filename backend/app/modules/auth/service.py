"""Authentication service layer (Task 3.2: transactional user registration)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_token,
    verify_dummy_password,
    verify_password,
)
from app.models.auth import RefreshToken
from app.models.users import BuyerProfile, FarmerProfile, Role, User, UserRole, VendorProfile
from app.modules.auth.schemas import (
    ALLOWED_SELF_REGISTER_ROLES,
    LoginRequest,
    LogoutResponse,
    RegisterRequest,
    TokenResponse,
    UserPublicResponse,
)


class AuthServiceError(Exception):
    """Base domain exception for auth service errors."""

    def __init__(self, code: str, message: str, status_code: int) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


class DuplicateAccountError(AuthServiceError):
    """Raised when registering with an email or phone that already exists."""

    def __init__(self) -> None:
        super().__init__(
            code="DUPLICATE_ACCOUNT",
            message="An account with this email or phone already exists.",
            status_code=409,
        )


class DisallowedRoleError(AuthServiceError):
    """Defense-in-depth error if a disallowed role ever bypasses schema validation."""

    def __init__(self) -> None:
        super().__init__(
            code="ROLE_NOT_ALLOWED",
            message="One or more requested roles are not allowed for self-registration.",
            status_code=422,
        )


class RoleNotSeededError(AuthServiceError):
    """Raised if a required role row is missing from the database."""

    def __init__(self, missing_roles: list[str]) -> None:
        super().__init__(
            code="ROLE_CONFIGURATION_ERROR",
            message=f"Required role(s) not configured: {', '.join(sorted(missing_roles))}.",
            status_code=500,
        )


class AuthDomainError(AuthServiceError):
    """Domain exception handled directly by main.py to preserve error.code (Task 3.3+).

    Kept separate from AuthServiceError so Task 3.2 POST /auth/register continues
    returning its established HTTP_409 contract unchanged.
    """


class InvalidCredentialsError(AuthDomainError):
    def __init__(self) -> None:
        super().__init__(
            code="INVALID_CREDENTIALS",
            message="Invalid email/phone or password.",
            status_code=401,
        )


class InvalidRefreshTokenError(AuthDomainError):
    def __init__(self) -> None:
        super().__init__(
            code="INVALID_REFRESH_TOKEN",
            message="Invalid refresh token.",
            status_code=401,
        )


class RefreshTokenExpiredError(AuthDomainError):
    def __init__(self) -> None:
        super().__init__(
            code="REFRESH_TOKEN_EXPIRED",
            message="Refresh token has expired.",
            status_code=401,
        )


class RefreshTokenRevokedError(AuthDomainError):
    def __init__(self) -> None:
        super().__init__(
            code="REFRESH_TOKEN_REVOKED",
            message="Refresh token has already been revoked.",
            status_code=401,
        )


class RefreshTokenReuseDetectedError(AuthDomainError):
    def __init__(self) -> None:
        super().__init__(
            code="REFRESH_TOKEN_REUSE_DETECTED",
            message="Refresh token reuse detected. Active sessions have been revoked.",
            status_code=401,
        )


class UserInactiveError(AuthDomainError):
    def __init__(self) -> None:
        super().__init__(
            code="USER_INACTIVE",
            message="Account is inactive.",
            status_code=401,
        )


_DUPLICATE_USER_CONSTRAINTS = frozenset({"uq_users_email", "uq_users_phone"})


def _is_duplicate_user_constraint(exc: IntegrityError) -> bool:
    """Return True only when IntegrityError originates from users email/phone unique constraints."""
    orig = getattr(exc, "orig", None)
    diag = getattr(orig, "diag", None)
    constraint_name = getattr(diag, "constraint_name", None)
    if isinstance(constraint_name, str) and constraint_name in _DUPLICATE_USER_CONSTRAINTS:
        return True
    orig_text = str(orig or exc)
    return any(name in orig_text for name in _DUPLICATE_USER_CONSTRAINTS)


def register_user(db: Session, payload: RegisterRequest) -> UserPublicResponse:
    """Create a user, role assignments, and role profile(s) atomically.

    Note: Password is hashed with Argon2id before persistence and is never logged or returned.
    """
    requested_roles = list(dict.fromkeys(payload.roles))

    # Defense-in-depth role guard on the service layer (mirrors schema Literal check).
    if not requested_roles or not set(requested_roles).issubset(ALLOWED_SELF_REGISTER_ROLES):
        raise DisallowedRoleError()

    if "vendor" in requested_roles and not payload.vendor_business_name:
        raise AuthServiceError(
            code="VENDOR_BUSINESS_NAME_REQUIRED",
            message="vendor_business_name is required when registering with the vendor role.",
            status_code=422,
        )

    # Pre-check duplicates cleanly (IntegrityError handler below still covers races).
    filters = []
    if payload.email is not None:
        filters.append(User.email == payload.email)
    if payload.phone is not None:
        filters.append(User.phone == payload.phone)

    if filters:
        existing = db.scalar(select(User.id).where(or_(*filters)).limit(1))
        if existing is not None:
            raise DuplicateAccountError()

    role_rows = db.scalars(select(Role).where(Role.name.in_(requested_roles))).all()
    roles_by_name = {role.name: role for role in role_rows}
    missing = [name for name in requested_roles if name not in roles_by_name]
    if missing:
        raise RoleNotSeededError(missing)

    user = User(
        full_name=payload.full_name,
        email=payload.email,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        preferred_lang=payload.preferred_lang,
        is_active=True,
        email_verified=False,
        phone_verified=False,
    )

    try:
        db.add(user)
        db.flush()  # Obtain user.id within the active transaction.

        for role_name in requested_roles:
            db.add(UserRole(user_id=user.id, role_id=roles_by_name[role_name].id))

        if "farmer" in requested_roles:
            db.add(FarmerProfile(user_id=user.id))
        if "buyer" in requested_roles:
            db.add(BuyerProfile(user_id=user.id))
        if "vendor" in requested_roles:
            assert payload.vendor_business_name is not None
            db.add(
                VendorProfile(
                    user_id=user.id,
                    business_name=payload.vendor_business_name,
                    verification_status="PENDING",
                )
            )

        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        if _is_duplicate_user_constraint(exc):
            raise DuplicateAccountError() from exc
        raise
    except Exception:
        db.rollback()
        raise

    return UserPublicResponse(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        roles=requested_roles,
        is_active=user.is_active,
        email_verified=user.email_verified,
        phone_verified=user.phone_verified,
        preferred_lang=user.preferred_lang,
        created_at=user.created_at,
    )


def _normalize_identifier(identifier: str) -> tuple[bool, str]:
    """Return (is_email, normalized_value) matching Task 3.2 registration normalization."""
    stripped = identifier.strip()
    if "@" in stripped:
        return True, stripped.lower()
    return False, stripped.replace(" ", "").replace("-", "")


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _load_user_roles(db: Session, user_id) -> list[str]:
    stmt = (
        select(Role.name)
        .join(UserRole, UserRole.role_id == Role.id)
        .where(UserRole.user_id == user_id)
        .order_by(Role.name)
    )
    return list(db.scalars(stmt).all())


def _build_token_response(
    user: User,
    roles: list[str],
    settings: Settings,
    now: datetime,
) -> tuple[TokenResponse, RefreshToken]:
    access_token, expires_in = create_access_token(user.id, roles, settings, now=now)
    raw_refresh = generate_refresh_token()
    refresh_row = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(raw_refresh),
        expires_at=now + timedelta(days=settings.jwt_refresh_token_expire_days),
    )
    response = TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        token_type="bearer",
        expires_in=expires_in,
        user=UserPublicResponse(
            id=user.id,
            full_name=user.full_name,
            email=user.email,
            phone=user.phone,
            roles=roles,
            is_active=user.is_active,
            email_verified=user.email_verified,
            phone_verified=user.phone_verified,
            preferred_lang=user.preferred_lang,
            created_at=user.created_at,
        ),
    )
    return response, refresh_row


def authenticate_and_login(
    db: Session,
    payload: LoginRequest,
    settings: Settings,
) -> TokenResponse:
    """Verify email/phone + Argon2id password and issue an access/refresh token pair."""
    is_email, normalized = _normalize_identifier(payload.identifier)
    stmt = select(User).where(User.email == normalized if is_email else User.phone == normalized)
    user = db.scalar(stmt)

    if user is None:
        # Equalize timing to reduce account-enumeration signals.
        verify_dummy_password(payload.password)
        raise InvalidCredentialsError()

    password_ok = verify_password(payload.password, user.password_hash)
    if not password_ok or not user.is_active:
        raise InvalidCredentialsError()

    roles = _load_user_roles(db, user.id)
    now = datetime.now(timezone.utc)
    response, refresh_row = _build_token_response(user, roles, settings, now)

    try:
        db.add(refresh_row)
        db.commit()
    except Exception:
        db.rollback()
        raise

    return response


def rotate_refresh_token(
    db: Session,
    raw_refresh_token: str,
    settings: Settings,
) -> TokenResponse:
    """Atomically rotate a refresh token with row locking and replay detection."""
    token_digest = hash_token(raw_refresh_token)
    now = datetime.now(timezone.utc)

    stmt = (
        select(RefreshToken)
        .where(RefreshToken.token_hash == token_digest)
        .with_for_update()
    )
    token_row = db.scalar(stmt)

    if token_row is None:
        raise InvalidRefreshTokenError()

    if token_row.revoked_at is not None:
        # Replay of a revoked token: revoke ALL active sessions for this user and commit
        # BEFORE raising 401 so exception handling never rolls back the security action.
        try:
            db.execute(
                update(RefreshToken)
                .where(
                    RefreshToken.user_id == token_row.user_id,
                    RefreshToken.revoked_at.is_(None),
                )
                .values(revoked_at=now)
            )
            db.commit()
        except Exception:
            db.rollback()
            raise
        raise RefreshTokenReuseDetectedError()

    if _ensure_utc(token_row.expires_at) <= now:
        raise RefreshTokenExpiredError()

    user = db.get(User, token_row.user_id)
    if user is None or not user.is_active:
        try:
            token_row.revoked_at = now
            db.commit()
        except Exception:
            db.rollback()
            raise
        raise UserInactiveError()

    roles = _load_user_roles(db, user.id)
    response, new_refresh_row = _build_token_response(user, roles, settings, now)

    try:
        token_row.revoked_at = now
        db.add(new_refresh_row)
        db.commit()
    except Exception:
        db.rollback()
        raise

    return response


def revoke_refresh_token(
    db: Session,
    current_user: User,
    raw_refresh_token: str,
) -> LogoutResponse:
    """Revoke a refresh token belonging strictly to the authenticated user."""
    token_digest = hash_token(raw_refresh_token)
    now = datetime.now(timezone.utc)

    stmt = (
        select(RefreshToken)
        .where(
            RefreshToken.token_hash == token_digest,
            RefreshToken.user_id == current_user.id,
        )
        .with_for_update()
    )
    token_row = db.scalar(stmt)

    if token_row is None:
        raise InvalidRefreshTokenError()

    if token_row.revoked_at is not None:
        raise RefreshTokenRevokedError()

    try:
        token_row.revoked_at = now
        db.commit()
    except Exception:
        db.rollback()
        raise

    return LogoutResponse()
