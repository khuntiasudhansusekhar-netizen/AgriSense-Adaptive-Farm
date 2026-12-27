"""Tests for Task 3.1 users, roles, profiles, addresses, and refresh tokens.

- Unit tests run everywhere (no live PostgreSQL required on GitHub Actions CI).
- PostgreSQL integration tests run inside a rolled-back outer transaction when
  a reachable PostgreSQL database is configured, leaving zero persisted test rows.
"""

from __future__ import annotations

import uuid
from collections.abc import Generator
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.session import check_db_connection, get_engine
from app.models import (
    DEFAULT_ROLES,
    Address,
    Base,
    BuyerProfile,
    FarmerProfile,
    RefreshToken,
    Role,
    User,
    UserRole,
    VendorProfile,
)

EXPECTED_TABLES = {
    "users",
    "roles",
    "user_roles",
    "refresh_tokens",
    "farmer_profiles",
    "vendor_profiles",
    "buyer_profiles",
    "addresses",
}


# ---------------------------------------------------------------------------
# CI-safe metadata & migration chain tests (always run)
# ---------------------------------------------------------------------------


def test_all_task_31_tables_registered_in_metadata() -> None:
    assert EXPECTED_TABLES.issubset(Base.metadata.tables.keys())


def test_user_table_columns_and_constraints() -> None:
    users = Base.metadata.tables["users"]
    assert users.c["full_name"].nullable is False
    assert users.c["password_hash"].nullable is False
    assert users.c["email"].nullable is True
    assert users.c["phone"].nullable is True
    assert users.c["is_active"].nullable is False
    assert users.c["preferred_lang"].nullable is False

    constraint_names = {c.name for c in users.constraints if c.name}
    assert "uq_users_email" in constraint_names
    assert "uq_users_phone" in constraint_names
    assert "ck_users_email_or_phone_required" in constraint_names


def test_foreign_key_delete_rules_match_database_design() -> None:
    def _fk_ondelete(table_name: str, col_name: str) -> str | None:
        fks = list(Base.metadata.tables[table_name].c[col_name].foreign_keys)
        assert len(fks) == 1
        return fks[0].ondelete

    assert _fk_ondelete("user_roles", "user_id") == "CASCADE"
    assert _fk_ondelete("user_roles", "role_id") == "RESTRICT"
    assert _fk_ondelete("refresh_tokens", "user_id") == "CASCADE"
    assert _fk_ondelete("farmer_profiles", "user_id") == "CASCADE"
    assert _fk_ondelete("vendor_profiles", "user_id") == "CASCADE"
    assert _fk_ondelete("buyer_profiles", "user_id") == "CASCADE"
    assert _fk_ondelete("addresses", "user_id") == "CASCADE"


def test_alembic_migration_chain_has_single_head_from_baseline() -> None:
    alembic_cfg = Config("alembic.ini")
    script = ScriptDirectory.from_config(alembic_cfg)
    heads = script.get_heads()
    assert len(heads) == 1
    rev = script.get_revision("0002_auth_users")
    assert rev is not None
    assert rev.down_revision == "0001_baseline"
    head_revs = {r.revision for r in script.walk_revisions(base="0001_baseline", head=heads[0])}
    assert "0002_auth_users" in head_revs


# ---------------------------------------------------------------------------
# Live PostgreSQL tests (transactional rollback — zero rows left behind)
# ---------------------------------------------------------------------------


def _pg_is_available() -> bool:
    try:
        return check_db_connection()
    except Exception:
        return False


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    """Yield a Session bound to a connection wrapped in a rolled-back transaction."""
    if not _pg_is_available():
        pytest.skip("Live PostgreSQL not available in this environment.")

    engine = get_engine()
    connection = engine.connect()
    outer_tx = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")
    try:
        yield session
    finally:
        session.close()
        outer_tx.rollback()
        connection.close()


def _make_user(suffix: str, **overrides) -> User:
    data = {
        "full_name": f"Test User {suffix}",
        "email": f"test_{suffix}_{uuid.uuid4().hex[:8]}@example.in",
        "phone": f"+91900{uuid.uuid4().int % 10_000_000:07d}",
        "password_hash": "$argon2id$test-placeholder-not-a-real-secret",
    }
    data.update(overrides)
    return User(**data)


def test_seeded_core_roles_exist_in_postgres(db_session: Session) -> None:
    role_names = set(db_session.scalars(select(Role.name)).all())
    expected = {name for name, _desc in DEFAULT_ROLES}
    assert expected.issubset(role_names)


def test_create_multi_role_user_profiles_address_and_refresh_token(db_session: Session) -> None:
    user = _make_user("multi")
    db_session.add(user)
    db_session.flush()

    farmer_role = db_session.scalar(select(Role).where(Role.name == "farmer"))
    buyer_role = db_session.scalar(select(Role).where(Role.name == "buyer"))
    assert farmer_role is not None and buyer_role is not None

    db_session.add_all(
        [
            UserRole(user_id=user.id, role_id=farmer_role.id),
            UserRole(user_id=user.id, role_id=buyer_role.id),
            FarmerProfile(
                user_id=user.id,
                district="Cuttack",
                state="Odisha",
                primary_crops=["paddy", "vegetables"],
                farming_experience_yrs=12,
            ),
            VendorProfile(
                user_id=user.id,
                business_name="Green Tools Depot",
                district="Bhubaneswar",
                state="Odisha",
                latitude=Decimal("20.296059"),
                longitude=Decimal("85.824539"),
            ),
            BuyerProfile(user_id=user.id, buyer_type="INDIVIDUAL"),
            Address(
                user_id=user.id,
                label="Home",
                recipient_name=user.full_name,
                phone=user.phone or "+919000000000",
                line1="Main Road",
                village_city="Cuttack",
                district="Cuttack",
                state="Odisha",
                pincode="753001",
                is_default=True,
            ),
            RefreshToken(
                user_id=user.id,
                token_hash=uuid.uuid4().hex + uuid.uuid4().hex,
                expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            ),
        ]
    )
    db_session.flush()
    db_session.refresh(user)

    assert len(user.user_roles) == 2
    assert user.farmer_profile is not None
    assert user.farmer_profile.primary_crops == ["paddy", "vegetables"]
    assert user.vendor_profile is not None
    assert user.vendor_profile.verification_status == "PENDING"
    assert user.vendor_profile.latitude == Decimal("20.296059")
    assert user.buyer_profile is not None
    assert len(user.addresses) == 1
    assert len(user.refresh_tokens) == 1


def test_user_requires_email_or_phone_and_enforces_uniqueness(db_session: Session) -> None:
    missing_contact = _make_user("nocontact", email=None, phone=None)
    with pytest.raises(IntegrityError):
        with db_session.begin_nested():
            db_session.add(missing_contact)
            db_session.flush()

    user_a = _make_user("dup")
    db_session.add(user_a)
    db_session.flush()

    dup_email = _make_user("dupemail", email=user_a.email)
    with pytest.raises(IntegrityError):
        with db_session.begin_nested():
            db_session.add(dup_email)
            db_session.flush()

    dup_phone = _make_user("dupphone", phone=user_a.phone)
    with pytest.raises(IntegrityError):
        with db_session.begin_nested():
            db_session.add(dup_phone)
            db_session.flush()


def test_profile_and_role_constraints_and_fk_enforcement(db_session: Session) -> None:
    # Duplicate role name
    with pytest.raises(IntegrityError):
        with db_session.begin_nested():
            db_session.add(Role(name="farmer", description="duplicate"))
            db_session.flush()

    user = _make_user("constraints")
    db_session.add(user)
    db_session.flush()

    # Invalid vendor verification status
    with pytest.raises(IntegrityError):
        with db_session.begin_nested():
            db_session.add(
                VendorProfile(
                    user_id=user.id,
                    business_name="Bad Status Shop",
                    verification_status="UNKNOWN_STATUS",
                )
            )
            db_session.flush()

    # Negative farming experience
    with pytest.raises(IntegrityError):
        with db_session.begin_nested():
            db_session.add(FarmerProfile(user_id=user.id, farming_experience_yrs=-1))
            db_session.flush()

    # Non-existent role FK in user_roles
    with pytest.raises(IntegrityError):
        with db_session.begin_nested():
            db_session.add(UserRole(user_id=user.id, role_id=uuid.uuid4()))
            db_session.flush()


def test_role_delete_restricted_and_user_delete_cascades(db_session: Session) -> None:
    user = _make_user("cascade")
    temp_role = Role(name=f"tmp_{uuid.uuid4().hex[:8]}", description="temp role")
    db_session.add_all([user, temp_role])
    db_session.flush()

    db_session.add_all(
        [
            UserRole(user_id=user.id, role_id=temp_role.id),
            FarmerProfile(user_id=user.id, district="Puri", state="Odisha"),
            Address(
                user_id=user.id,
                recipient_name=user.full_name,
                phone=user.phone or "+919000000001",
                line1="Line 1",
                village_city="Puri",
                district="Puri",
                state="Odisha",
                pincode="752001",
            ),
            RefreshToken(
                user_id=user.id,
                token_hash=uuid.uuid4().hex + uuid.uuid4().hex,
                expires_at=datetime.now(timezone.utc) + timedelta(days=1),
            ),
        ]
    )
    db_session.flush()

    # Deleting an assigned role must be RESTRICTED by PostgreSQL FK constraint.
    with pytest.raises(IntegrityError):
        with db_session.begin_nested():
            db_session.delete(temp_role)
            db_session.flush()

    # Deleting the user cascades to user_roles, profiles, addresses, refresh_tokens.
    user_id = user.id
    db_session.delete(db_session.get(User, user_id))
    db_session.flush()

    assert db_session.scalar(select(func.count()).select_from(UserRole).where(UserRole.user_id == user_id)) == 0
    assert db_session.scalar(select(func.count()).select_from(FarmerProfile).where(FarmerProfile.user_id == user_id)) == 0
    assert db_session.scalar(select(func.count()).select_from(Address).where(Address.user_id == user_id)) == 0
    assert db_session.scalar(select(func.count()).select_from(RefreshToken).where(RefreshToken.user_id == user_id)) == 0
