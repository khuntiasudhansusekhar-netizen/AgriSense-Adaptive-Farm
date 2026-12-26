"""Reusable database-backed RBAC and resource ownership guards (Task 3.5).

Design rules:
- Authorization NEVER trusts the `roles` claim inside a JWT. Current role names are
  loaded directly from PostgreSQL (`user_roles JOIN roles`) on every protected request.
- Default-deny: `require_roles()` refuses an empty role list at definition time.
- Ownership checks default to HTTP 404 (prevents cross-user ID enumeration) and NEVER
  allow automatic admin bypass (`allow_admin=False` by default).
"""

from __future__ import annotations

import uuid
from collections.abc import Callable, Collection

from fastapi import Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.users import Role, User, UserRole
from app.modules.auth.dependencies import get_current_user
from app.modules.auth.service import AuthDomainError


class ForbiddenError(AuthDomainError):
    """Raised when an authenticated user lacks required role or permission."""

    def __init__(self, code: str = "INSUFFICIENT_ROLE", message: str = "Access denied.") -> None:
        super().__init__(code=code, message=message, status_code=403)


class ResourceNotFoundError(AuthDomainError):
    """Raised when a resource does not exist or belongs to another user (404)."""

    def __init__(self, message: str = "Resource not found.") -> None:
        super().__init__(code="RESOURCE_NOT_FOUND", message=message, status_code=404)


def get_current_user_roles(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> frozenset[str]:
    """Load the authenticated user's live assigned roles directly from PostgreSQL."""
    stmt = (
        select(Role.name)
        .join(UserRole, UserRole.role_id == Role.id)
        .where(UserRole.user_id == current_user.id)
    )
    return frozenset(db.scalars(stmt).all())


def require_roles(*allowed_roles: str) -> Callable[..., User]:
    """Build a FastAPI dependency enforcing at least one DB-backed role.

    Returns 401 when unauthenticated (via `get_current_user`) and 403
    `INSUFFICIENT_ROLE` when the authenticated user holds none of `allowed_roles`.
    """
    required = frozenset(role.strip() for role in allowed_roles if role and role.strip())
    if not required:
        raise ValueError("require_roles() requires at least one non-empty role name.")

    def _role_guard(
        current_user: User = Depends(get_current_user),
        roles: frozenset[str] = Depends(get_current_user_roles),
    ) -> User:
        if roles.isdisjoint(required):
            raise ForbiddenError(
                code="INSUFFICIENT_ROLE",
                message="You do not have permission to perform this action.",
            )
        return current_user

    return _role_guard


require_admin = require_roles("admin")


def verify_resource_owner(
    resource_owner_id: uuid.UUID,
    current_user: User,
    *,
    allow_admin: bool = False,
    current_roles: Collection[str] | None = None,
    not_found_on_mismatch: bool = True,
) -> None:
    """Enforce resource ownership, defaulting to HTTP 404 and NO admin bypass."""
    if resource_owner_id == current_user.id:
        return

    if allow_admin and current_roles is not None and "admin" in current_roles:
        return

    if not_found_on_mismatch:
        raise ResourceNotFoundError()
    raise ForbiddenError(
        code="OWNERSHIP_DENIED",
        message="You do not have permission to access this resource.",
    )
