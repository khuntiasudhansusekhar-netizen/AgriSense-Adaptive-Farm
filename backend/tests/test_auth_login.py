"""Tests for Task 3.3 login, JWT access tokens, refresh rotation, replay detection, and logout.

- Unit tests run everywhere (including GitHub Actions CI without live PostgreSQL).
- PostgreSQL integration tests run inside a rolled-back outer transaction using
  `join_transaction_mode="create_savepoint"`, leaving zero persisted rows behind.
"""

from __future__ import annotations

import base64
import json
import uuid
from collections.abc import Generator
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import jwt
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import (
    TokenValidationError,
    create_access_token,
    decode_access_token,
    generate_refresh_token,
    hash_token,
    verify_password,
)
from app.database.session import check_db_connection, get_db, get_engine
from app.main import create_app
from app.models.auth import RefreshToken
from app.models.users import User
from app.modules.auth.service import rotate_refresh_token

TEST_STRONG_SECRET = "test-only-hs256-signing-key-with-plenty-of-length-123456"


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


# ---------------------------------------------------------------------------
# CI-safe unit tests
# ---------------------------------------------------------------------------


def test_jwt_create_and_decode_valid_claims() -> None:
    cfg = _make_settings()
    uid = uuid.uuid4()
    now = datetime.now(timezone.utc)

    token, expires_in = create_access_token(uid, ["farmer", "buyer"], cfg, now=now)
    assert expires_in == 1800

    claims = decode_access_token(token, cfg)
    assert claims["sub"] == str(uid)
    assert claims["roles"] == ["farmer", "buyer"]
    assert claims["type"] == "access"
    assert claims["exp"] - claims["iat"] == 1800


def test_jwt_rejects_expired_token() -> None:
    cfg = _make_settings()
    past = datetime.now(timezone.utc) - timedelta(minutes=31)
    token, _ = create_access_token(uuid.uuid4(), ["buyer"], cfg, now=past)

    with pytest.raises(TokenValidationError) as exc_info:
        decode_access_token(token, cfg)
    assert exc_info.value.code == "ACCESS_TOKEN_EXPIRED"


def test_jwt_rejects_wrong_signature_and_tampered_payload() -> None:
    cfg = _make_settings()
    other_cfg = _make_settings(secret_key="different-signing-secret-with-plenty-of-length-987654")
    token, _ = create_access_token(uuid.uuid4(), ["buyer"], cfg)

    with pytest.raises(TokenValidationError) as exc_wrong_sig:
        decode_access_token(token, other_cfg)
    assert exc_wrong_sig.value.code == "INVALID_ACCESS_TOKEN"

    # Tamper payload segment to attempt privilege escalation to admin
    header_b64, payload_b64, sig_b64 = token.split(".")
    padded = payload_b64 + "=" * (-len(payload_b64) % 4)
    decoded = json.loads(base64.urlsafe_b64decode(padded))
    decoded["roles"] = ["admin"]
    tampered_payload = base64.urlsafe_b64encode(json.dumps(decoded).encode()).decode().rstrip("=")
    tampered_token = f"{header_b64}.{tampered_payload}.{sig_b64}"

    with pytest.raises(TokenValidationError) as exc_tampered:
        decode_access_token(tampered_token, cfg)
    assert exc_tampered.value.code == "INVALID_ACCESS_TOKEN"


def test_jwt_rejects_wrong_type_missing_claim_and_alg_none() -> None:
    cfg = _make_settings()
    now = int(datetime.now(timezone.utc).timestamp())
    secret = cfg.secret_key.get_secret_value()

    wrong_type = jwt.encode(
        {"sub": str(uuid.uuid4()), "roles": ["buyer"], "iat": now, "exp": now + 600, "type": "refresh"},
        secret,
        algorithm="HS256",
    )
    with pytest.raises(TokenValidationError):
        decode_access_token(wrong_type, cfg)

    missing_roles = jwt.encode(
        {"sub": str(uuid.uuid4()), "iat": now, "exp": now + 600, "type": "access"},
        secret,
        algorithm="HS256",
    )
    with pytest.raises(TokenValidationError):
        decode_access_token(missing_roles, cfg)

    alg_none = jwt.encode(
        {"sub": str(uuid.uuid4()), "roles": ["admin"], "iat": now, "exp": now + 600, "type": "access"},
        None,
        algorithm="none",
    )
    with pytest.raises(TokenValidationError):
        decode_access_token(alg_none, cfg)


def test_malformed_password_hash_returns_false_safely() -> None:
    assert verify_password("AnyPassword#1", "not-a-valid-argon2-hash") is False
    assert verify_password("AnyPassword#1", "") is False


def test_refresh_token_generation_and_sha256_hash_format() -> None:
    t1 = generate_refresh_token()
    t2 = generate_refresh_token()
    assert t1 != t2
    assert len(t1) >= 48

    h1 = hash_token(t1)
    assert len(h1) == 64
    assert all(ch in "0123456789abcdef" for ch in h1)
    assert h1 != t1
    assert h1 == hash_token(t1)


def test_settings_reject_placeholder_or_weak_secret_in_staging_and_prod() -> None:
    for env_name in ("staging", "production"):
        with pytest.raises(ValidationError):
            Settings(app_env=env_name, secret_key="dev-only-insecure-placeholder-change-in-env")
        with pytest.raises(ValidationError):
            Settings(app_env=env_name, secret_key="CHANGE_ME_GENERATE_A_LONG_RANDOM_SECRET")
        with pytest.raises(ValidationError):
            Settings(app_env=env_name, secret_key="too-short")

        valid = Settings(app_env=env_name, secret_key=TEST_STRONG_SECRET)
        assert valid.jwt_algorithm == "HS256"

    with pytest.raises(ValidationError):
        Settings(app_env="testing", jwt_algorithm="none")


def test_422_redacts_password_and_refresh_token() -> None:
    client = TestClient(create_app(_make_settings()))

    bad_pw = "MySecretPass99"
    r1 = client.post("/api/v1/auth/login", json={"identifier": "x", "password": bad_pw})
    assert r1.status_code == 422
    assert bad_pw not in r1.text

    bad_rt = "short-rt-secret"
    r2 = client.post("/api/v1/auth/refresh", json={"refresh_token": bad_rt})
    assert r2.status_code == 422
    assert bad_rt not in r2.text


def test_openapi_contains_login_refresh_and_logout_endpoints() -> None:
    schema = TestClient(create_app(_make_settings())).get("/api/v1/openapi.json").json()
    for path in (
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/refresh",
        "/api/v1/auth/logout",
    ):
        assert path in schema["paths"]
        assert "post" in schema["paths"][path]


# ---------------------------------------------------------------------------
# Live PostgreSQL integration tests (outer transaction always rolled back)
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
    test_app.dependency_overrides[get_db] = lambda: session
    client = TestClient(test_app)
    try:
        yield client, session, cfg
    finally:
        session.close()
        outer_tx.rollback()
        connection.close()


def _register(client: TestClient, email: str | None, phone: str | None, password: str, roles=None) -> dict:
    payload: dict = {
        "full_name": "Auth Test User",
        "password": password,
        "roles": roles or ["farmer"],
    }
    if email is not None:
        payload["email"] = email
    if phone is not None:
        payload["phone"] = phone
    resp = client.post("/api/v1/auth/register", json=payload)
    assert resp.status_code == 201
    return resp.json()


def test_pg_login_email_case_insensitive_phone_and_hashed_storage(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, cfg = pg_env
    email = f"login_{uuid.uuid4().hex[:8]}@example.in"
    phone = f"+9195{uuid.uuid4().int % 100_000_000:08d}"
    pw = "LoginStrong#2026"
    created = _register(client, email, phone, pw, roles=["farmer", "buyer"])

    # Login by email (lowercase)
    r_email = client.post("/api/v1/auth/login", json={"identifier": email, "password": pw})
    assert r_email.status_code == 200
    body = r_email.json()
    assert body["token_type"] == "bearer"
    assert body["expires_in"] == 1800
    assert set(body["user"]["roles"]) == {"farmer", "buyer"}
    assert "password" not in body["user"]
    assert "password_hash" not in body["user"]

    # Verify JWT claims
    claims = decode_access_token(body["access_token"], cfg)
    assert claims["sub"] == created["id"]
    assert set(claims["roles"]) == {"farmer", "buyer"}
    assert claims["type"] == "access"

    # Verify refresh token stored ONLY as SHA-256 hash (never plaintext)
    raw_rt = body["refresh_token"]
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_rt)))
    assert row is not None
    assert row.token_hash != raw_rt
    assert len(row.token_hash) == 64

    # Case-insensitive email login
    r_upper = client.post("/api/v1/auth/login", json={"identifier": f"  {email.upper()} ", "password": pw})
    assert r_upper.status_code == 200

    # Formatted phone login
    formatted_phone = f" {phone[:3]} {phone[3:8]}-{phone[8:]} "
    r_phone = client.post("/api/v1/auth/login", json={"identifier": formatted_phone, "password": pw})
    assert r_phone.status_code == 200


def test_pg_login_rejects_wrong_password_unknown_and_inactive_with_same_401(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    email = f"neg_{uuid.uuid4().hex[:8]}@example.in"
    pw = "ValidPass#2026"
    created = _register(client, email, None, pw)

    r_wrong = client.post("/api/v1/auth/login", json={"identifier": email, "password": "WrongPassword#1"})
    r_unknown = client.post("/api/v1/auth/login", json={"identifier": "ghost@example.in", "password": pw})

    user = db.get(User, uuid.UUID(created["id"]))
    assert user is not None
    user.is_active = False
    db.commit()
    r_inactive = client.post("/api/v1/auth/login", json={"identifier": email, "password": pw})

    for resp in (r_wrong, r_unknown, r_inactive):
        assert resp.status_code == 401
        assert resp.json()["error"]["code"] == "INVALID_CREDENTIALS"
        assert resp.json()["error"]["message"] == "Invalid email/phone or password."


def test_pg_refresh_rotation_reuse_detection_and_expiry(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    email_a = f"rot_a_{uuid.uuid4().hex[:8]}@example.in"
    email_b = f"rot_b_{uuid.uuid4().hex[:8]}@example.in"
    pw = "RotatePass#2026"
    _register(client, email_a, None, pw)
    _register(client, email_b, None, pw)

    # Create two sessions for User A and one session for User B
    login_a1 = client.post("/api/v1/auth/login", json={"identifier": email_a, "password": pw}).json()
    login_a2 = client.post("/api/v1/auth/login", json={"identifier": email_a, "password": pw}).json()
    login_b1 = client.post("/api/v1/auth/login", json={"identifier": email_b, "password": pw}).json()

    # Rotate A1 -> A1_new
    rot_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": login_a1["refresh_token"]})
    assert rot_resp.status_code == 200
    a1_new = rot_resp.json()["refresh_token"]
    assert a1_new != login_a1["refresh_token"]

    old_row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(login_a1["refresh_token"])))
    assert old_row is not None and old_row.revoked_at is not None

    # Reuse old revoked A1 -> 401 REFRESH_TOKEN_REUSE_DETECTED AND revokes ALL of User A's active sessions
    replay_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": login_a1["refresh_token"]})
    assert replay_resp.status_code == 401
    assert replay_resp.json()["error"]["code"] == "REFRESH_TOKEN_REUSE_DETECTED"

    db.expire_all()
    user_a = db.scalar(select(User).where(User.email == email_a))
    user_b = db.scalar(select(User).where(User.email == email_b))
    assert user_a is not None and user_b is not None

    active_a = db.scalar(
        select(func.count()).select_from(RefreshToken).where(
            RefreshToken.user_id == user_a.id, RefreshToken.revoked_at.is_(None)
        )
    )
    active_b = db.scalar(
        select(func.count()).select_from(RefreshToken).where(
            RefreshToken.user_id == user_b.id, RefreshToken.revoked_at.is_(None)
        )
    )
    assert active_a == 0  # both A1_new and A2 revoked!
    assert active_b == 1  # User B unaffected!

    # Expired refresh token rejected with REFRESH_TOKEN_EXPIRED
    b_row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(login_b1["refresh_token"])))
    assert b_row is not None
    b_row.expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
    db.commit()

    exp_resp = client.post("/api/v1/auth/refresh", json={"refresh_token": login_b1["refresh_token"]})
    assert exp_resp.status_code == 401
    assert exp_resp.json()["error"]["code"] == "REFRESH_TOKEN_EXPIRED"


def test_pg_logout_revokes_only_own_token_and_requires_valid_jwt(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, _db, _cfg = pg_env
    email_a = f"out_a_{uuid.uuid4().hex[:8]}@example.in"
    email_b = f"out_b_{uuid.uuid4().hex[:8]}@example.in"
    pw = "LogoutPass#2026"
    _register(client, email_a, None, pw)
    _register(client, email_b, None, pw)

    tok_a = client.post("/api/v1/auth/login", json={"identifier": email_a, "password": pw}).json()
    tok_b = client.post("/api/v1/auth/login", json={"identifier": email_b, "password": pw}).json()

    # Missing access token -> 401
    r_no_auth = client.post("/api/v1/auth/logout", json={"refresh_token": tok_a["refresh_token"]})
    assert r_no_auth.status_code == 401
    assert r_no_auth.json()["error"]["code"] == "INVALID_ACCESS_TOKEN"

    # Invalid access token -> 401
    r_bad_auth = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": "Bearer not.a.jwt"},
        json={"refresh_token": tok_a["refresh_token"]},
    )
    assert r_bad_auth.status_code == 401
    assert r_bad_auth.json()["error"]["code"] == "INVALID_ACCESS_TOKEN"

    # User A cannot revoke User B's refresh token
    r_cross = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {tok_a['access_token']}"},
        json={"refresh_token": tok_b["refresh_token"]},
    )
    assert r_cross.status_code == 401
    assert r_cross.json()["error"]["code"] == "INVALID_REFRESH_TOKEN"

    # User A logs out cleanly
    r_ok = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {tok_a['access_token']}"},
        json={"refresh_token": tok_a["refresh_token"]},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["message"] == "Logged out successfully."

    # Refresh after logout is rejected (reuse detected!)
    r_after = client.post("/api/v1/auth/refresh", json={"refresh_token": tok_a["refresh_token"]})
    assert r_after.status_code == 401
    assert r_after.json()["error"]["code"] == "REFRESH_TOKEN_REUSE_DETECTED"

    # User B's token still works cleanly
    r_b_ok = client.post("/api/v1/auth/refresh", json={"refresh_token": tok_b["refresh_token"]})
    assert r_b_ok.status_code == 200


def test_pg_failed_refresh_rotation_rolls_back_atomically(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, cfg = pg_env
    email = f"rollback_{uuid.uuid4().hex[:8]}@example.in"
    pw = "RollbackPass#2026"
    _register(client, email, None, pw)

    login_data = client.post("/api/v1/auth/login", json={"identifier": email, "password": pw}).json()
    raw_rt = login_data["refresh_token"]
    digest = hash_token(raw_rt)

    before_count = db.scalar(select(func.count()).select_from(RefreshToken))

    with patch.object(db, "commit", side_effect=RuntimeError("simulated DB failure")):
        with pytest.raises(RuntimeError, match="simulated DB failure"):
            rotate_refresh_token(db, raw_rt, cfg)

    db.expire_all()
    after_count = db.scalar(select(func.count()).select_from(RefreshToken))
    old_row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == digest))
    assert after_count == before_count  # no orphan replacement inserted
    assert old_row is not None and old_row.revoked_at is None  # old token NOT left revoked!


def test_pg_inactive_user_refresh_rejected_and_token_revoked(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    email = f"inact_ref_{uuid.uuid4().hex[:8]}@example.in"
    pw = "InactiveRef#2026"
    created = _register(client, email, None, pw)

    login_data = client.post("/api/v1/auth/login", json={"identifier": email, "password": pw}).json()
    raw_rt = login_data["refresh_token"]
    digest = hash_token(raw_rt)

    user = db.get(User, uuid.UUID(created["id"]))
    assert user is not None
    user.is_active = False
    db.commit()

    before_count = db.scalar(select(func.count()).select_from(RefreshToken))
    resp = client.post("/api/v1/auth/refresh", json={"refresh_token": raw_rt})
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "USER_INACTIVE"

    db.expire_all()
    after_count = db.scalar(select(func.count()).select_from(RefreshToken))
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == digest))
    assert row is not None and row.revoked_at is not None
    assert after_count == before_count  # no replacement token issued


def test_pg_logout_with_expired_access_token_rejected_without_revoking(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, cfg = pg_env
    email = f"exp_out_{uuid.uuid4().hex[:8]}@example.in"
    pw = "ExpLogout#2026"
    created = _register(client, email, None, pw)

    login_data = client.post("/api/v1/auth/login", json={"identifier": email, "password": pw}).json()
    raw_rt = login_data["refresh_token"]
    digest = hash_token(raw_rt)

    past = datetime.now(timezone.utc) - timedelta(minutes=31)
    expired_access, _ = create_access_token(uuid.UUID(created["id"]), ["farmer"], cfg, now=past)

    resp = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {expired_access}"},
        json={"refresh_token": raw_rt},
    )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "ACCESS_TOKEN_EXPIRED"

    db.expire_all()
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == digest))
    assert row is not None and row.revoked_at is None  # token unchanged


def test_pg_repeated_logout_returns_refresh_token_revoked_without_affecting_other_user(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    email_a = f"rep_a_{uuid.uuid4().hex[:8]}@example.in"
    email_b = f"rep_b_{uuid.uuid4().hex[:8]}@example.in"
    pw = "RepeatOut#2026"
    _register(client, email_a, None, pw)
    _register(client, email_b, None, pw)

    tok_a = client.post("/api/v1/auth/login", json={"identifier": email_a, "password": pw}).json()
    tok_b = client.post("/api/v1/auth/login", json={"identifier": email_b, "password": pw}).json()

    first = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {tok_a['access_token']}"},
        json={"refresh_token": tok_a["refresh_token"]},
    )
    assert first.status_code == 200
    assert first.json()["message"] == "Logged out successfully."

    second = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {tok_a['access_token']}"},
        json={"refresh_token": tok_a["refresh_token"]},
    )
    assert second.status_code == 401
    assert second.json()["error"]["code"] == "REFRESH_TOKEN_REVOKED"

    db.expire_all()
    b_row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(tok_b["refresh_token"])))
    assert b_row is not None and b_row.revoked_at is None  # User B unaffected
