"""Tests for Task 3.5 RBAC guards, ownership enforcement, and /api/v1/users/* endpoints.

- Unit tests run everywhere (including GitHub Actions CI without live PostgreSQL).
- PostgreSQL integration tests run inside a rolled-back outer transaction using
  `join_transaction_mode="create_savepoint"`, leaving zero persisted rows behind.
"""

from __future__ import annotations

import threading
import uuid
from collections.abc import Generator
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest
from fastapi import Depends
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import create_access_token
from app.database.session import check_db_connection, get_db, get_engine, get_session_factory
from app.main import create_app
from app.models.users import Address, Role, User, UserRole
from app.modules.auth.authorization import (
    ForbiddenError,
    ResourceNotFoundError,
    get_current_user_roles,
    require_admin,
    require_roles,
    verify_resource_owner,
)
from app.modules.auth.dependencies import get_current_user
from app.modules.users.schemas import AddressCreateRequest
from app.modules.users.service import create_user_address

TEST_STRONG_SECRET = "test-only-hs256-rbac-signing-key-with-plenty-of-length-12345"


def _make_settings(**overrides) -> Settings:
    data = {
        "app_env": "testing",
        "secret_key": TEST_STRONG_SECRET,
        "jwt_algorithm": "HS256",
        "jwt_access_token_expire_minutes": 30,
        "jwt_refresh_token_expire_days": 7,
    }
    data.update(overrides)
    return Settings(**data)


def _fake_user(user_id: uuid.UUID | None = None) -> User:
    return User(
        id=user_id or uuid.uuid4(),
        full_name="Unit Test User",
        email="unit@example.in",
        password_hash="not-a-real-hash",
        is_active=True,
    )


def _attach_rbac_probe_routes(app) -> None:
    """Attach minimal role-protected probe routes strictly on a test app instance."""

    @app.get("/_test/farmer")
    def _farmer_only(user: User = Depends(require_roles("farmer"))) -> dict:
        return {"ok": True, "user_id": str(user.id)}

    @app.get("/_test/vendor")
    def _vendor_only(user: User = Depends(require_roles("vendor"))) -> dict:
        return {"ok": True, "user_id": str(user.id)}

    @app.get("/_test/buyer")
    def _buyer_only(user: User = Depends(require_roles("buyer"))) -> dict:
        return {"ok": True, "user_id": str(user.id)}

    @app.get("/_test/farmer-or-vendor")
    def _farmer_or_vendor(user: User = Depends(require_roles("farmer", "vendor"))) -> dict:
        return {"ok": True, "user_id": str(user.id)}

    @app.get("/_test/admin")
    def _admin_only(user: User = Depends(require_admin)) -> dict:
        return {"ok": True, "user_id": str(user.id)}


def _sample_address_payload(**overrides) -> dict:
    data = {
        "label": "Home",
        "recipient_name": "Ramesh Kumar",
        "phone": "+91 98765-43210",
        "line1": "Plot 12, Main Road",
        "line2": "Near Water Tank",
        "village_city": "Cuttack",
        "district": "Cuttack",
        "state": "Odisha",
        "pincode": "753001",
        "is_default": True,
    }
    data.update(overrides)
    return data


# ---------------------------------------------------------------------------
# CI-safe unit tests
# ---------------------------------------------------------------------------


def test_require_roles_rejects_empty_or_whitespace_configuration() -> None:
    with pytest.raises(ValueError, match="at least one non-empty role"):
        require_roles()

    with pytest.raises(ValueError, match="at least one non-empty role"):
        require_roles("", "   ")


def test_require_roles_single_and_multi_role_matrix_unit() -> None:
    cfg = _make_settings()
    app = create_app(cfg)
    _attach_rbac_probe_routes(app)

    active_user = _fake_user()
    active_roles: frozenset[str] = frozenset()

    app.dependency_overrides[get_current_user] = lambda: active_user
    app.dependency_overrides[get_current_user_roles] = lambda: active_roles
    client = TestClient(app)

    # Single role: farmer
    active_roles = frozenset({"farmer"})
    assert client.get("/_test/farmer").status_code == 200
    assert client.get("/_test/farmer-or-vendor").status_code == 200
    r_denied = client.get("/_test/vendor")
    assert r_denied.status_code == 403
    assert r_denied.json()["error"]["code"] == "INSUFFICIENT_ROLE"
    assert client.get("/_test/admin").status_code == 403

    # Multi-role: farmer + buyer
    active_roles = frozenset({"farmer", "buyer"})
    assert client.get("/_test/farmer").status_code == 200
    assert client.get("/_test/buyer").status_code == 200
    assert client.get("/_test/vendor").status_code == 403
    assert client.get("/_test/admin").status_code == 403

    # Admin role
    active_roles = frozenset({"admin"})
    assert client.get("/_test/admin").status_code == 200
    assert client.get("/_test/farmer").status_code == 403
    assert client.get("/_test/vendor").status_code == 403
    assert client.get("/_test/buyer").status_code == 403


def test_verify_resource_owner_defaults_to_404_and_no_admin_bypass() -> None:
    owner_id = uuid.uuid4()
    owner = _fake_user(owner_id)
    other = _fake_user()
    admin = _fake_user()

    # Exact owner always allowed
    verify_resource_owner(owner_id, owner)
    verify_resource_owner(owner_id, owner, allow_admin=False, current_roles=frozenset())

    # Non-owner gets 404 by default (prevents ID enumeration)
    with pytest.raises(ResourceNotFoundError) as exc_404:
        verify_resource_owner(owner_id, other)
    assert exc_404.value.status_code == 404
    assert exc_404.value.code == "RESOURCE_NOT_FOUND"

    # Non-owner gets 403 OWNERSHIP_DENIED when explicitly requested
    with pytest.raises(ForbiddenError) as exc_403:
        verify_resource_owner(owner_id, other, not_found_on_mismatch=False)
    assert exc_403.value.status_code == 403
    assert exc_403.value.code == "OWNERSHIP_DENIED"

    # Admin bypass is DISABLED by default
    with pytest.raises(ResourceNotFoundError):
        verify_resource_owner(owner_id, admin, current_roles=frozenset({"admin"}))

    # Even with allow_admin=True, missing roles or non-admin role is rejected
    with pytest.raises(ResourceNotFoundError):
        verify_resource_owner(owner_id, admin, allow_admin=True, current_roles=None)
    with pytest.raises(ResourceNotFoundError):
        verify_resource_owner(owner_id, admin, allow_admin=True, current_roles=frozenset({"farmer"}))

    # Admin allowed ONLY when explicitly enabled AND admin role is present
    verify_resource_owner(owner_id, admin, allow_admin=True, current_roles=frozenset({"admin"}))


def test_users_endpoints_require_valid_bearer_token() -> None:
    cfg = _make_settings()
    app = create_app(cfg)
    client = TestClient(app)
    random_id = uuid.uuid4()

    expired_token, _ = create_access_token(
        uuid.uuid4(),
        ["farmer"],
        cfg,
        now=datetime.now(timezone.utc) - timedelta(minutes=35),
    )

    endpoints = [
        ("GET", "/api/v1/users/me", None),
        ("GET", "/api/v1/users/me/addresses", None),
        ("POST", "/api/v1/users/me/addresses", _sample_address_payload()),
        ("GET", f"/api/v1/users/me/addresses/{random_id}", None),
    ]

    for method, path, payload in endpoints:
        r_missing = client.request(method, path, json=payload)
        assert r_missing.status_code == 401
        assert r_missing.json()["error"]["code"] == "INVALID_ACCESS_TOKEN"

        r_bad = client.request(method, path, json=payload, headers={"Authorization": "Bearer not-a-jwt"})
        assert r_bad.status_code == 401
        assert r_bad.json()["error"]["code"] == "INVALID_ACCESS_TOKEN"

        r_expired = client.request(
            method, path, json=payload, headers={"Authorization": f"Bearer {expired_token}"}
        )
        assert r_expired.status_code == 401
        assert r_expired.json()["error"]["code"] == "ACCESS_TOKEN_EXPIRED"


def test_address_create_schema_normalization_and_validation() -> None:
    parsed = AddressCreateRequest(**_sample_address_payload(label="   ", line2="", phone=" +91 98765-43210 "))
    assert parsed.label is None
    assert parsed.line2 is None
    assert parsed.phone == "+919876543210"

    with pytest.raises(ValidationError):
        AddressCreateRequest(**_sample_address_payload(phone="123"))

    with pytest.raises(ValidationError):
        AddressCreateRequest(**_sample_address_payload(pincode="12A"))


def test_openapi_registers_task_3_5_routes() -> None:
    app = create_app(_make_settings())
    paths = app.openapi()["paths"]
    for expected in (
        "/api/v1/health",
        "/api/v1/health/db",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/refresh",
        "/api/v1/auth/logout",
        "/api/v1/users/me",
        "/api/v1/users/me/addresses",
        "/api/v1/users/me/addresses/{address_id}",
    ):
        assert expected in paths


# ---------------------------------------------------------------------------
# Live PostgreSQL integration tests (rolled back cleanly; zero persisted rows)
# ---------------------------------------------------------------------------


def _pg_is_available() -> bool:
    try:
        return check_db_connection()
    except Exception:
        return False


@pytest.fixture()
def pg_env() -> Generator[tuple[TestClient, Session, Settings], None, None]:
    if not _pg_is_available():
        pytest.skip("Live PostgreSQL not available in this environment.")

    cfg = _make_settings()
    engine = get_engine()
    connection = engine.connect()
    outer_tx = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")

    test_app = create_app(cfg)
    _attach_rbac_probe_routes(test_app)
    test_app.dependency_overrides[get_db] = lambda: session
    client = TestClient(test_app)
    try:
        yield client, session, cfg
    finally:
        session.close()
        outer_tx.rollback()
        connection.close()


def _register_and_login(
    client: TestClient,
    roles: list[str],
    vendor_business_name: str | None = None,
) -> tuple[dict, str]:
    email = f"rbac_{uuid.uuid4().hex[:8]}@example.in"
    password = "RbacStrong#2026"
    reg_payload: dict = {
        "full_name": "RBAC Test User",
        "email": email,
        "password": password,
        "roles": roles,
    }
    if vendor_business_name is not None:
        reg_payload["vendor_business_name"] = vendor_business_name
    r_reg = client.post("/api/v1/auth/register", json=reg_payload)
    assert r_reg.status_code == 201

    r_login = client.post("/api/v1/auth/login", json={"identifier": email, "password": password})
    assert r_login.status_code == 200
    body = r_login.json()
    return body["user"], body["access_token"]


def _grant_role(db: Session, user_id: uuid.UUID, role_name: str) -> None:
    role = db.scalar(select(Role).where(Role.name == role_name))
    assert role is not None
    db.add(UserRole(user_id=user_id, role_id=role.id))
    db.commit()


def test_pg_users_me_returns_live_roles_and_profiles_without_secrets(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, _db, _cfg = pg_env
    user, token = _register_and_login(
        client,
        roles=["farmer", "vendor", "buyer"],
        vendor_business_name="Kisan Seeds Store",
    )

    resp = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["id"] == user["id"]
    assert body["roles"] == ["buyer", "farmer", "vendor"]
    assert body["farmer_profile"] is not None
    assert body["vendor_profile"] is not None
    assert body["vendor_profile"]["business_name"] == "Kisan Seeds Store"
    assert body["buyer_profile"] is not None
    assert "password" not in body
    assert "password_hash" not in body


def test_pg_vertical_escalation_forged_jwt_admin_claim_blocked(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, _db, cfg = pg_env
    user, _real_token = _register_and_login(client, roles=["farmer"])

    # Sign a valid HS256 JWT claiming ["admin"] for a user who only holds ["farmer"] in DB
    forged_claim_token, _ = create_access_token(uuid.UUID(user["id"]), ["admin"], cfg)
    headers = {"Authorization": f"Bearer {forged_claim_token}"}

    r_admin = client.get("/_test/admin", headers=headers)
    assert r_admin.status_code == 403
    assert r_admin.json()["error"]["code"] == "INSUFFICIENT_ROLE"

    r_me = client.get("/api/v1/users/me", headers=headers)
    assert r_me.status_code == 200
    assert r_me.json()["roles"] == ["farmer"]


def test_pg_immediate_role_revocation_with_unexpired_jwt(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    user, token = _register_and_login(client, roles=["farmer"])
    headers = {"Authorization": f"Bearer {token}"}

    assert client.get("/_test/farmer", headers=headers).status_code == 200

    # Revoke farmer role directly in PostgreSQL while JWT is still unexpired
    farmer_role = db.scalar(select(Role).where(Role.name == "farmer"))
    assert farmer_role is not None
    db.execute(
        delete(UserRole).where(
            UserRole.user_id == uuid.UUID(user["id"]),
            UserRole.role_id == farmer_role.id,
        )
    )
    db.commit()

    r_after = client.get("/_test/farmer", headers=headers)
    assert r_after.status_code == 403
    assert r_after.json()["error"]["code"] == "INSUFFICIENT_ROLE"


def test_pg_role_matrix_enforced_against_live_user_roles(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    _farmer, farmer_tok = _register_and_login(client, roles=["farmer"])
    _vendor, vendor_tok = _register_and_login(client, roles=["vendor"], vendor_business_name="Agri Mart")
    _buyer, buyer_tok = _register_and_login(client, roles=["buyer"])
    multi_user, multi_tok = _register_and_login(client, roles=["farmer", "buyer"])
    admin_user, admin_tok = _register_and_login(client, roles=["buyer"])
    _grant_role(db, uuid.UUID(admin_user["id"]), "admin")

    assert client.get("/_test/farmer", headers={"Authorization": f"Bearer {farmer_tok}"}).status_code == 200
    assert client.get("/_test/vendor", headers={"Authorization": f"Bearer {farmer_tok}"}).status_code == 403

    assert client.get("/_test/vendor", headers={"Authorization": f"Bearer {vendor_tok}"}).status_code == 200
    assert client.get("/_test/buyer", headers={"Authorization": f"Bearer {vendor_tok}"}).status_code == 403

    assert client.get("/_test/buyer", headers={"Authorization": f"Bearer {buyer_tok}"}).status_code == 200
    assert client.get("/_test/admin", headers={"Authorization": f"Bearer {buyer_tok}"}).status_code == 403

    assert client.get("/_test/farmer", headers={"Authorization": f"Bearer {multi_tok}"}).status_code == 200
    assert client.get("/_test/buyer", headers={"Authorization": f"Bearer {multi_tok}"}).status_code == 200
    assert client.get("/_test/vendor", headers={"Authorization": f"Bearer {multi_tok}"}).status_code == 403
    assert client.get("/_test/admin", headers={"Authorization": f"Bearer {multi_tok}"}).status_code == 403
    assert set(multi_user["roles"]) == {"farmer", "buyer"}

    assert client.get("/_test/admin", headers={"Authorization": f"Bearer {admin_tok}"}).status_code == 200


def test_pg_address_horizontal_isolation_and_no_admin_bypass(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    user_a, tok_a = _register_and_login(client, roles=["farmer"])
    _user_b, tok_b = _register_and_login(client, roles=["buyer"])
    admin_user, tok_admin = _register_and_login(client, roles=["buyer"])
    _grant_role(db, uuid.UUID(admin_user["id"]), "admin")

    headers_a = {"Authorization": f"Bearer {tok_a}"}
    headers_b = {"Authorization": f"Bearer {tok_b}"}
    headers_admin = {"Authorization": f"Bearer {tok_admin}"}

    # User A creates two default addresses; only the newest stays default for User A
    r_a1 = client.post(
        "/api/v1/users/me/addresses",
        json=_sample_address_payload(label="Farm Gate", is_default=True),
        headers=headers_a,
    )
    assert r_a1.status_code == 201
    addr_a1 = r_a1.json()
    assert addr_a1["user_id"] == user_a["id"]
    assert addr_a1["is_default"] is True
    assert addr_a1["phone"] == "+919876543210"

    r_a2 = client.post(
        "/api/v1/users/me/addresses",
        json=_sample_address_payload(label="Home", is_default=True),
        headers=headers_a,
    )
    assert r_a2.status_code == 201
    addr_a2 = r_a2.json()
    assert addr_a2["is_default"] is True

    # Confirm addr_a1 was cleared
    db.expire_all()
    refreshed_a1 = db.get(Address, uuid.UUID(addr_a1["id"]))
    assert refreshed_a1 is not None and refreshed_a1.is_default is False

    # User B creates their own default address; must NOT clear User A's default
    r_b1 = client.post(
        "/api/v1/users/me/addresses",
        json=_sample_address_payload(label="Shop", is_default=True),
        headers=headers_b,
    )
    assert r_b1.status_code == 201
    addr_b1 = r_b1.json()

    db.expire_all()
    refreshed_a2 = db.get(Address, uuid.UUID(addr_a2["id"]))
    assert refreshed_a2 is not None and refreshed_a2.is_default is True

    # List isolation
    list_b = client.get("/api/v1/users/me/addresses", headers=headers_b)
    assert list_b.status_code == 200
    assert [item["id"] for item in list_b.json()] == [addr_b1["id"]]

    # Cross-user direct lookup returns 404 RESOURCE_NOT_FOUND
    r_cross = client.get(f"/api/v1/users/me/addresses/{addr_a2['id']}", headers=headers_b)
    assert r_cross.status_code == 404
    assert r_cross.json()["error"]["code"] == "RESOURCE_NOT_FOUND"

    # Admin CANNOT bypass ownership on private user addresses (returns 404)
    r_admin_cross = client.get(f"/api/v1/users/me/addresses/{addr_a2['id']}", headers=headers_admin)
    assert r_admin_cross.status_code == 404
    assert r_admin_cross.json()["error"]["code"] == "RESOURCE_NOT_FOUND"

    # Owner lookup succeeds
    r_owner = client.get(f"/api/v1/users/me/addresses/{addr_a2['id']}", headers=headers_a)
    assert r_owner.status_code == 200
    assert r_owner.json()["id"] == addr_a2["id"]

    # Non-existent random UUID returns 404; malformed UUID returns 422
    r_missing = client.get(f"/api/v1/users/me/addresses/{uuid.uuid4()}", headers=headers_a)
    assert r_missing.status_code == 404
    assert r_missing.json()["error"]["code"] == "RESOURCE_NOT_FOUND"

    r_bad_uuid = client.get("/api/v1/users/me/addresses/not-a-uuid", headers=headers_a)
    assert r_bad_uuid.status_code == 422
    assert r_bad_uuid.json()["error"]["code"] == "VALIDATION_ERROR"


def test_pg_create_user_address_commit_failure_rolls_back_atomically(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    user_data, tok = _register_and_login(client, roles=["farmer"])
    user_id = uuid.UUID(user_data["id"])
    headers = {"Authorization": f"Bearer {tok}"}

    r_first = client.post(
        "/api/v1/users/me/addresses",
        json=_sample_address_payload(label="Primary", is_default=True),
        headers=headers,
    )
    assert r_first.status_code == 201
    first_id = uuid.UUID(r_first.json()["id"])

    # Non-default creation must leave existing default intact
    r_second = client.post(
        "/api/v1/users/me/addresses",
        json=_sample_address_payload(label="Backup", is_default=False),
        headers=headers,
    )
    assert r_second.status_code == 201
    db.expire_all()
    assert db.get(Address, first_id).is_default is True

    # Simulate DB commit failure during a new default-address creation
    user_ref = User(id=user_id)
    fail_payload = AddressCreateRequest(**_sample_address_payload(label="ShouldRollback", is_default=True))
    before_count = db.scalar(select(func.count()).select_from(Address).where(Address.user_id == user_id))

    with patch.object(db, "commit", side_effect=RuntimeError("simulated DB failure")):
        with pytest.raises(RuntimeError, match="simulated DB failure"):
            create_user_address(db, user_ref, fail_payload)

    db.expire_all()
    after_count = db.scalar(select(func.count()).select_from(Address).where(Address.user_id == user_id))
    assert after_count == before_count
    assert db.get(Address, first_id).is_default is True


def test_pg_concurrent_default_addresses_same_user_serialized_and_cross_user_nonblocking() -> None:
    """Verify real PostgreSQL row-level locking across separate DB connections.

    Uses temporary committed users deleted unconditionally in `finally:` so zero
    test rows remain in PostgreSQL.
    """
    if not _pg_is_available():
        pytest.skip("Live PostgreSQL not available in this environment.")

    session_factory = get_session_factory()
    user_a_id = uuid.uuid4()
    user_b_id = uuid.uuid4()
    suffix = uuid.uuid4().hex[:8]

    with session_factory() as setup_db:
        setup_db.add_all(
            [
                User(
                    id=user_a_id,
                    full_name="Concurrency User A",
                    email=f"conc_a_{suffix}@example.in",
                    password_hash="not-used-in-address-test",
                    is_active=True,
                ),
                User(
                    id=user_b_id,
                    full_name="Concurrency User B",
                    email=f"conc_b_{suffix}@example.in",
                    password_hash="not-used-in-address-test",
                    is_active=True,
                ),
            ]
        )
        setup_db.commit()

    try:
        # Part A: Deterministic proof that User A's second default-address request
        # blocks while Session 1 holds FOR UPDATE on User A's row.
        t2_started = threading.Event()
        t2_done = threading.Event()
        t2_errors: list[BaseException] = []

        def _worker_a_blocked() -> None:
            try:
                with session_factory() as s2:
                    s2.execute(text("SET LOCAL statement_timeout = '5000'"))
                    t2_started.set()
                    create_user_address(
                        s2,
                        User(id=user_a_id),
                        AddressCreateRequest(**_sample_address_payload(label="Worker A2", is_default=True)),
                    )
            except BaseException as exc:  # pragma: no cover - surfaced by assertion below
                t2_errors.append(exc)
            finally:
                t2_done.set()

        with session_factory() as s1:
            s1.execute(text("SET LOCAL statement_timeout = '5000'"))
            s1.execute(select(User.id).where(User.id == user_a_id).with_for_update()).scalar_one()

            thread_a = threading.Thread(target=_worker_a_blocked)
            thread_a.start()
            assert t2_started.wait(timeout=2.0)
            # Worker A2 must stay blocked until s1 commits and releases User A's row lock.
            assert not t2_done.wait(timeout=0.4)

            # Part B: Different user (User B) must NOT be blocked by User A's row lock.
            with session_factory() as s_b:
                s_b.execute(text("SET LOCAL statement_timeout = '2000'"))
                addr_b = create_user_address(
                    s_b,
                    User(id=user_b_id),
                    AddressCreateRequest(**_sample_address_payload(label="User B Default", is_default=True)),
                )
                assert addr_b.is_default is True

            # Complete s1: insert User A's first default address and commit to release lock.
            s1.execute(
                update(Address)
                .where(Address.user_id == user_a_id, Address.is_default.is_(True))
                .values(is_default=False)
            )
            s1.add(
                Address(
                    user_id=user_a_id,
                    label="Session 1 Default",
                    recipient_name="Ramesh Kumar",
                    phone="+919876543210",
                    line1="Plot 1",
                    village_city="Cuttack",
                    district="Cuttack",
                    state="Odisha",
                    pincode="753001",
                    is_default=True,
                )
            )
            s1.commit()

        thread_a.join(timeout=5.0)
        assert t2_done.is_set(), "Worker A2 did not finish after User A lock was released."
        assert not t2_errors, f"Unexpected worker error: {t2_errors}"

        # Part C: Concurrent barrier burst of 2 default-address creations for User A.
        barrier = threading.Barrier(2)
        burst_errors: list[BaseException] = []

        def _burst_worker(label: str) -> None:
            try:
                with session_factory() as sb:
                    sb.execute(text("SET LOCAL statement_timeout = '5000'"))
                    barrier.wait(timeout=5.0)
                    create_user_address(
                        sb,
                        User(id=user_a_id),
                        AddressCreateRequest(**_sample_address_payload(label=label, is_default=True)),
                    )
            except BaseException as exc:  # pragma: no cover - surfaced by assertion below
                burst_errors.append(exc)

        t_b1 = threading.Thread(target=_burst_worker, args=("Burst 1",))
        t_b2 = threading.Thread(target=_burst_worker, args=("Burst 2",))
        t_b1.start()
        t_b2.start()
        t_b1.join(timeout=5.0)
        t_b2.join(timeout=5.0)
        assert not burst_errors, f"Unexpected burst error: {burst_errors}"

        # Verify invariants on a fresh session
        with session_factory() as verify_db:
            a_total = verify_db.scalar(
                select(func.count()).select_from(Address).where(Address.user_id == user_a_id)
            )
            a_defaults = verify_db.scalar(
                select(func.count())
                .select_from(Address)
                .where(Address.user_id == user_a_id, Address.is_default.is_(True))
            )
            b_total = verify_db.scalar(
                select(func.count()).select_from(Address).where(Address.user_id == user_b_id)
            )
            b_defaults = verify_db.scalar(
                select(func.count())
                .select_from(Address)
                .where(Address.user_id == user_b_id, Address.is_default.is_(True))
            )
            assert a_total == 4
            assert a_defaults == 1
            assert b_total == 1
            assert b_defaults == 1
    finally:
        with session_factory() as cleanup_db:
            cleanup_db.execute(delete(User).where(User.id.in_([user_a_id, user_b_id])))
            cleanup_db.commit()
