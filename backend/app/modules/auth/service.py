"""Authentication service layer (Task 3.2: transactional user registration)."""

from __future__ import annotations

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.users import BuyerProfile, FarmerProfile, Role, User, UserRole, VendorProfile
from app.modules.auth.schemas import ALLOWED_SELF_REGISTER_ROLES, RegisterRequest, UserPublicResponse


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
