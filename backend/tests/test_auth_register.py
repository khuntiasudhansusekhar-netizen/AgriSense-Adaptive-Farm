"""Tests for Task 3.2 registration API and Argon2id password hashing.

- Unit tests run in all environments (including GitHub Actions CI without Postgres).
- PostgreSQL integration tests run inside a rolled-back outer transaction with
  `join_transaction_mode="create_savepoint"`, leaving zero persisted rows behind.
"""

from __future__ import annotations

import uuid
from collections.abc import Generator
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import hash_password, verify_password
from app.database.session import check_db_connection, get_db, get_engine
from app.main import create_app
from app.models.users import BuyerProfile, FarmerProfile, Role, User, UserRole, VendorProfile
from app.modules.auth.schemas import RegisterRequest, UserPublicResponse
from app.modules.auth.service import DisallowedRoleError, DuplicateAccountError, register_user


# ---------------------------------------------------------------------------
# CI-safe unit tests
# ---------------------------------------------------------------------------


def test_argon2_hash_is_salted_not_plaintext_and_verifies() -> None:
    plain = "StrongPaddy#2026"
    h1 = hash_password(plain)
    h2 = hash_password(plain)

    assert h1.startswith("$argon2id$")
    assert h2.startswith("$argon2id$")
    assert h1 != plain
    assert h1 != h2  # unique random salt per hash
    assert verify_password(plain, h1) is True
    assert verify_password("WrongPassword#2026", h1) is False


def test_register_schema_accepts_valid_inputs_and_normalizes() -> None:
    email_only = RegisterRequest(
        full_name="  Ravi Kumar  ",
        email="  RAVI@Example.IN ",
        password="StrongPassword#1",
        roles=["farmer", "farmer"],
    )
    assert email_only.full_name == "Ravi Kumar"
    assert email_only.email == "ravi@example.in"
    assert email_only.phone is None
    assert email_only.roles == ["farmer"]

    phone_only = RegisterRequest(
        full_name="Sita Devi",
        phone=" +91 98765-43210 ",
        password="StrongPassword#2",
        roles=["farmer", "buyer"],
    )
    assert phone_only.phone == "+919876543210"
    assert phone_only.roles == ["farmer", "buyer"]


@pytest.mark.parametrize(
    "payload",
    [
        {"full_name": "No Contact", "password": "StrongPassword#1", "roles": ["farmer"]},
        {"full_name": "Admin Try", "email": "a@example.in", "password": "StrongPassword#1", "roles": ["admin"]},
        {"full_name": "Expert Try", "email": "e@example.in", "password": "StrongPassword#1", "roles": ["expert"]},
        {"full_name": "FPO Try", "email": "f@example.in", "password": "StrongPassword#1", "roles": ["fpo"]},
        {"full_name": "No Role", "email": "n@example.in", "password": "StrongPassword#1", "roles": []},
        {"full_name": "Short Pw", "email": "s@example.in", "password": "short", "roles": ["buyer"]},
        {"full_name": "Long Pw", "email": "l@example.in", "password": "x" * 129, "roles": ["buyer"]},
        {"full_name": "Bad Email", "email": "not-an-email", "password": "StrongPassword#1", "roles": ["buyer"]},
        {"full_name": "Vendor No Biz", "email": "v@example.in", "password": "StrongPassword#1", "roles": ["vendor"]},
    ],
)
def test_register_schema_rejects_invalid_payloads(payload: dict) -> None:
    with pytest.raises(ValidationError):
        RegisterRequest(**payload)


def test_user_public_response_never_exposes_password_fields() -> None:
    field_names = set(UserPublicResponse.model_fields.keys())
    assert "password" not in field_names
    assert "password_hash" not in field_names


def test_service_blocks_disallowed_role_even_if_schema_bypassed() -> None:
    fake_db = MagicMock()
    bypass_payload = RegisterRequest.model_construct(
        full_name="Sneaky Admin",
        email="sneaky@example.in",
        phone=None,
        password="StrongPassword#1",
        roles=["admin"],
        preferred_lang="en",
        vendor_business_name=None,
    )
    with pytest.raises(DisallowedRoleError):
        register_user(fake_db, bypass_payload)


def test_service_rolls_back_and_maps_duplicate_constraint_integrity_error() -> None:
    fake_db = MagicMock()
    fake_db.scalar.return_value = None
    fake_role = Role(id=uuid.uuid4(), name="buyer")
    fake_db.scalars.return_value.all.return_value = [fake_role]
    fake_db.commit.side_effect = IntegrityError(
        "INSERT", {}, Exception('duplicate key value violates unique constraint "uq_users_email"')
    )

    payload = RegisterRequest(
        full_name="Race User",
        email="race@example.in",
        password="StrongPassword#1",
        roles=["buyer"],
    )
    with pytest.raises(DuplicateAccountError):
        register_user(fake_db, payload)
    fake_db.rollback.assert_called_once()


def test_service_reraises_unexpected_integrity_error_after_rollback() -> None:
    fake_db = MagicMock()
    fake_db.scalar.return_value = None
    fake_role = Role(id=uuid.uuid4(), name="buyer")
    fake_db.scalars.return_value.all.return_value = [fake_role]
    fake_db.commit.side_effect = IntegrityError(
        "INSERT", {}, Exception('violates check constraint "ck_unrelated_rule"')
    )

    payload = RegisterRequest(
        full_name="Other Error User",
        email="other@example.in",
        password="StrongPassword#1",
        roles=["buyer"],
    )
    with pytest.raises(IntegrityError):
        register_user(fake_db, payload)
    fake_db.rollback.assert_called_once()


def test_whitespace_email_and_formatted_phone_and_business_name_edge_cases() -> None:
    # Whitespace-only email becomes None when valid formatted phone (>20 raw chars) is supplied.
    formatted = RegisterRequest(
        full_name="Phone Format User",
        email="   ",
        phone="  +91  98765 - 43210  ",
        password="StrongPassword#1",
        roles=["buyer"],
    )
    assert formatted.email is None
    assert formatted.phone == "+919876543210"

    # Whitespace-only vendor_business_name rejected for vendor role.
    with pytest.raises(ValidationError):
        RegisterRequest(
            full_name="Vendor Blank",
            email="vendor-blank@example.in",
            password="StrongPassword#1",
            roles=["vendor"],
            vendor_business_name="   ",
        )


@pytest.mark.parametrize("pw_len", [8, 128])
def test_password_boundary_lengths_accepted(pw_len: int) -> None:
    req = RegisterRequest(
        full_name="Boundary OK",
        email="boundary@example.in",
        password="A" * pw_len,
        roles=["buyer"],
    )
    assert len(req.password) == pw_len


@pytest.mark.parametrize("pw_len", [7, 129])
def test_password_boundary_lengths_rejected(pw_len: int) -> None:
    with pytest.raises(ValidationError):
        RegisterRequest(
            full_name="Boundary Bad",
            email="boundary-bad@example.in",
            password="A" * pw_len,
            roles=["buyer"],
        )


def test_422_validation_errors_never_echo_password_and_admin_returns_422() -> None:
    test_app = create_app(Settings(app_env="testing"))
    test_app.dependency_overrides[get_db] = lambda: MagicMock()
    client = TestClient(test_app)

    # Field-level error (short password) must NOT echo password
    short_secret = "BadPw9"
    r1 = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Short Password User",
            "email": "short@example.in",
            "password": short_secret,
            "roles": ["farmer"],
        },
    )
    assert r1.status_code == 422
    assert r1.json()["error"]["code"] == "VALIDATION_ERROR"
    assert short_secret not in r1.text

    # Model-level error (missing email & phone) must NOT echo password
    strong_secret = "UltraSecretPass#99"
    r2 = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "No Contact User",
            "password": strong_secret,
            "roles": ["farmer"],
        },
    )
    assert r2.status_code == 422
    assert strong_secret not in r2.text

    # Admin self-registration must be rejected with HTTP 422
    r3 = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Admin Attempt",
            "email": "admin-try@example.in",
            "password": strong_secret,
            "roles": ["admin"],
        },
    )
    assert r3.status_code == 422
    assert strong_secret not in r3.text

    # Oversized password (>128 chars) must NOT be echoed in HTTP 422 response
    too_long_secret = "LongSecret9_" * 12  # 144 chars
    r4 = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Long Password User",
            "email": "longpw@example.in",
            "password": too_long_secret,
            "roles": ["buyer"],
        },
    )
    assert r4.status_code == 422
    assert too_long_secret not in r4.text

    # Non-string password (e.g., integer 12345) must NOT be echoed in HTTP 422 response
    r5 = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Int Password User",
            "email": "intpw@example.in",
            "password": 12345,
            "roles": ["buyer"],
        },
    )
    assert r5.status_code == 422
    assert "12345" not in r5.text


def test_openapi_registers_auth_register_endpoint() -> None:
    schema = TestClient(create_app(Settings(app_env="testing"))).get("/api/v1/openapi.json").json()
    assert "/api/v1/auth/register" in schema["paths"]
    assert "post" in schema["paths"]["/api/v1/auth/register"]


# ---------------------------------------------------------------------------
# Live PostgreSQL integration tests (outer transaction always rolled back)
# ---------------------------------------------------------------------------


def _pg_is_available() -> bool:
    try:
        return check_db_connection()
    except Exception:
        return False


@pytest.fixture()
def pg_client() -> Generator[tuple[TestClient, Session], None, None]:
    if not _pg_is_available():
        pytest.skip("Live PostgreSQL not available in this environment.")

    engine = get_engine()
    connection = engine.connect()
    outer_tx = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")

    test_app = create_app(Settings(app_env="testing"))
    test_app.dependency_overrides[get_db] = lambda: session
    client = TestClient(test_app)
    try:
        yield client, session
    finally:
        session.close()
        outer_tx.rollback()
        connection.close()


def test_pg_register_farmer_hashes_password_and_creates_profile(
    pg_client: tuple[TestClient, Session],
) -> None:
    client, db = pg_client
    email = f"farmer_{uuid.uuid4().hex[:8]}@example.in"
    plain_pw = "FarmerStrong#2026"

    resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Ravi Farmer",
            "email": email.upper(),
            "password": plain_pw,
            "roles": ["farmer"],
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["email"] == email
    assert body["roles"] == ["farmer"]
    assert body["is_active"] is True
    assert "password" not in body
    assert "password_hash" not in body
    assert plain_pw not in resp.text

    stored = db.scalar(select(User).where(User.email == email))
    assert stored is not None
    assert stored.password_hash.startswith("$argon2id$")
    assert stored.password_hash != plain_pw
    assert verify_password(plain_pw, stored.password_hash) is True
    assert db.get(FarmerProfile, stored.id) is not None
    assert db.get(BuyerProfile, stored.id) is None
    assert db.get(VendorProfile, stored.id) is None


def test_pg_register_multi_role_and_vendor_profiles_created(
    pg_client: tuple[TestClient, Session],
) -> None:
    client, db = pg_client
    email = f"multi_{uuid.uuid4().hex[:8]}@example.in"

    resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Asha Seller",
            "email": email,
            "phone": f"+9198{uuid.uuid4().int % 100_000_000:08d}",
            "password": "VendorStrong#2026",
            "roles": ["farmer", "vendor", "buyer"],
            "vendor_business_name": "Asha Agro Supplies",
            "preferred_lang": "or",
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    assert set(body["roles"]) == {"farmer", "vendor", "buyer"}
    assert body["preferred_lang"] == "or"

    user = db.scalar(select(User).where(User.email == email))
    assert user is not None
    assigned = db.scalars(select(UserRole).where(UserRole.user_id == user.id)).all()
    assert len(assigned) == 3
    assert db.get(FarmerProfile, user.id) is not None
    assert db.get(BuyerProfile, user.id) is not None
    vendor_profile = db.get(VendorProfile, user.id)
    assert vendor_profile is not None
    assert vendor_profile.business_name == "Asha Agro Supplies"
    assert vendor_profile.verification_status == "PENDING"


def test_pg_register_duplicate_email_and_phone_return_409(
    pg_client: tuple[TestClient, Session],
) -> None:
    client, _db = pg_client
    email = f"dup_{uuid.uuid4().hex[:8]}@example.in"
    phone = f"+9197{uuid.uuid4().int % 100_000_000:08d}"

    first = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "First User",
            "email": email,
            "phone": phone,
            "password": "StrongPassword#1",
            "roles": ["buyer"],
        },
    )
    assert first.status_code == 201

    dup_email = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Second User",
            "email": email.upper(),
            "password": "StrongPassword#2",
            "roles": ["buyer"],
        },
    )
    assert dup_email.status_code == 409
    assert dup_email.json()["error"]["code"] == "HTTP_409"

    dup_phone = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Third User",
            "phone": phone,
            "password": "StrongPassword#3",
            "roles": ["buyer"],
        },
    )
    assert dup_phone.status_code == 409
    assert dup_phone.json()["error"]["code"] == "HTTP_409"


def test_pg_register_phone_only_with_whitespace_email(
    pg_client: tuple[TestClient, Session],
) -> None:
    client, db = pg_client
    raw_digits = f"{uuid.uuid4().int % 10_000_000:07d}"
    expected_phone = f"+9196{raw_digits}"
    formatted_phone = f" +91 96{raw_digits[:3]} - {raw_digits[3:]} "

    resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Phone Only Farmer",
            "email": "   ",
            "phone": formatted_phone,
            "password": "PhoneOnlyStrong#1",
            "roles": ["farmer"],
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["email"] is None
    assert body["phone"] == expected_phone
    assert body["roles"] == ["farmer"]

    user = db.scalar(select(User).where(User.phone == expected_phone))
    assert user is not None
    assert user.password_hash.startswith("$argon2id$")
    assert db.get(FarmerProfile, user.id) is not None


def test_pg_duplicate_registration_leaves_no_orphan_records(
    pg_client: tuple[TestClient, Session],
) -> None:
    client, db = pg_client
    email = f"noorphan_{uuid.uuid4().hex[:8]}@example.in"

    first = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Original Multi",
            "email": email,
            "password": "StrongPassword#1",
            "roles": ["farmer", "vendor", "buyer"],
            "vendor_business_name": "Original Seeds Co",
        },
    )
    assert first.status_code == 201

    def _counts() -> dict[str, int]:
        return {
            "users": db.scalar(select(func.count()).select_from(User)) or 0,
            "user_roles": db.scalar(select(func.count()).select_from(UserRole)) or 0,
            "farmer_profiles": db.scalar(select(func.count()).select_from(FarmerProfile)) or 0,
            "vendor_profiles": db.scalar(select(func.count()).select_from(VendorProfile)) or 0,
            "buyer_profiles": db.scalar(select(func.count()).select_from(BuyerProfile)) or 0,
        }

    before = _counts()

    dup = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Duplicate Attempt",
            "email": email.upper(),
            "password": "StrongPassword#2",
            "roles": ["farmer", "vendor", "buyer"],
            "vendor_business_name": "Duplicate Seeds Co",
        },
    )
    assert dup.status_code == 409

    after = _counts()
    assert after == before
