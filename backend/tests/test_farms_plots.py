"""Tests for Task 4.2 farms and farm_plots models, migration 0003, and /api/v1/farms APIs.

- Unit tests run everywhere (including GitHub Actions CI without live PostgreSQL).
- PostgreSQL integration tests run inside a rolled-back outer transaction using
  `join_transaction_mode="create_savepoint"`, leaving zero persisted rows behind.
"""

from __future__ import annotations

import uuid
from collections.abc import Generator
from decimal import Decimal
from unittest.mock import patch

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.database.session import check_db_connection, get_db, get_engine
from app.main import create_app
from app.models import Base, Farm, FarmPlot
from app.models.users import Role, User, UserRole
from app.modules.auth.authorization import get_current_user_roles
from app.modules.auth.dependencies import get_current_user
from app.modules.farms.schemas import (
    FarmCreateRequest,
    FarmUpdateRequest,
    PlotCreateRequest,
    PlotUpdateRequest,
)
from app.modules.farms.service import (
    _is_duplicate_plot_constraint,
    _owned_farm_stmt,
    archive_farm,
    update_farm,
)

TEST_STRONG_SECRET = "test-only-hs256-farms-signing-key-with-plenty-of-length-12345"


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
        full_name="Unit Farmer",
        email="unitfarmer@example.in",
        password_hash="not-a-real-hash",
        is_active=True,
    )


def _farm_payload(**overrides) -> dict:
    data = {
        "name": "East Paddy Field",
        "total_area_acres": "4.50",
        "district": "Cuttack",
        "state": "Odisha",
        "latitude": "20.462521",
        "longitude": "85.882989",
    }
    data.update(overrides)
    return data


def _plot_payload(**overrides) -> dict:
    data = {
        "name": "North Plot",
        "area_acres": "2.25",
        "soil_type": "Alluvial",
        "latitude": "20.462600",
        "longitude": "85.883100",
    }
    data.update(overrides)
    return data


# ---------------------------------------------------------------------------
# CI-safe unit tests
# ---------------------------------------------------------------------------


def test_farms_and_plots_metadata_constraints_and_delete_rules() -> None:
    assert {"farms", "farm_plots"}.issubset(Base.metadata.tables.keys())

    farms = Base.metadata.tables["farms"]
    farm_fks = list(farms.c["owner_id"].foreign_keys)
    assert len(farm_fks) == 1
    assert farm_fks[0].ondelete == "RESTRICT"
    assert "ix_farms_owner_id" in {idx.name for idx in farms.indexes}
    farm_cks = {c.name for c in farms.constraints if c.name}
    assert {
        "ck_farms_total_area_positive",
        "ck_farms_latitude_range",
        "ck_farms_longitude_range",
    }.issubset(farm_cks)

    plots = Base.metadata.tables["farm_plots"]
    plot_fks = list(plots.c["farm_id"].foreign_keys)
    assert len(plot_fks) == 1
    assert plot_fks[0].ondelete == "CASCADE"
    plot_constraints = {c.name for c in plots.constraints if c.name}
    assert {
        "uq_farm_plots_farm_id_name",
        "ck_farm_plots_area_positive",
        "ck_farm_plots_latitude_range",
        "ck_farm_plots_longitude_range",
    }.issubset(plot_constraints)


def test_alembic_chain_includes_0003_farms_plots_as_single_head() -> None:
    alembic_cfg = Config("alembic.ini")
    script = ScriptDirectory.from_config(alembic_cfg)
    assert script.get_heads() == ["0003_farms_plots"]
    rev = script.get_revision("0003_farms_plots")
    assert rev is not None
    assert rev.down_revision == "0002_auth_users"


def test_farm_and_plot_schema_validation() -> None:
    parsed = FarmCreateRequest(**_farm_payload(district="   ", state=""))
    assert parsed.district is None
    assert parsed.state is None

    for bad_area in ("0", "-1.50"):
        with pytest.raises(ValidationError):
            FarmCreateRequest(**_farm_payload(total_area_acres=bad_area))
        with pytest.raises(ValidationError):
            PlotCreateRequest(**_plot_payload(area_acres=bad_area))

    for bad_lat in ("-90.000001", "90.000001"):
        with pytest.raises(ValidationError):
            FarmCreateRequest(**_farm_payload(latitude=bad_lat))
    for bad_lng in ("-180.000001", "180.000001"):
        with pytest.raises(ValidationError):
            PlotCreateRequest(**_plot_payload(longitude=bad_lng))

    with pytest.raises(ValidationError):
        FarmCreateRequest(**_farm_payload(name=" "))
    with pytest.raises(ValidationError):
        FarmUpdateRequest(name=None)
    with pytest.raises(ValidationError):
        FarmUpdateRequest(is_active=None)
    with pytest.raises(ValidationError):
        PlotUpdateRequest(name=None)
    with pytest.raises(ValidationError):
        PlotUpdateRequest(is_active=None)


def test_unexpected_integrity_error_not_misclassified_as_duplicate_plot() -> None:
    class _FakeDiag:
        constraint_name = "ck_farm_plots_area_positive"

    class _FakeOrig:
        diag = _FakeDiag()

        def __str__(self) -> str:
            return "violates check constraint ck_farm_plots_area_positive"

    err = IntegrityError("INSERT", {}, _FakeOrig())
    assert _is_duplicate_plot_constraint(err) is False


def test_owned_farm_lock_query_emits_for_update() -> None:
    sql_unlocked = str(_owned_farm_stmt(uuid.uuid4(), uuid.uuid4(), for_update=False))
    sql_locked = str(_owned_farm_stmt(uuid.uuid4(), uuid.uuid4(), for_update=True))
    assert "FOR UPDATE" not in sql_unlocked.upper()
    assert sql_locked.upper().endswith("FOR UPDATE")


def test_all_farm_routes_require_auth_and_farmer_role() -> None:
    cfg = _make_settings()
    app = create_app(cfg)
    client = TestClient(app)
    fid = uuid.uuid4()
    pid = uuid.uuid4()

    endpoints = [
        ("POST", "/api/v1/farms", _farm_payload()),
        ("GET", "/api/v1/farms", None),
        ("GET", f"/api/v1/farms/{fid}", None),
        ("PATCH", f"/api/v1/farms/{fid}", {"name": "Updated"}),
        ("DELETE", f"/api/v1/farms/{fid}", None),
        ("POST", f"/api/v1/farms/{fid}/plots", _plot_payload()),
        ("GET", f"/api/v1/farms/{fid}/plots", None),
        ("PATCH", f"/api/v1/farms/{fid}/plots/{pid}", {"name": "Updated"}),
        ("DELETE", f"/api/v1/farms/{fid}/plots/{pid}", None),
    ]

    for method, path, body in endpoints:
        r_unauth = client.request(method, path, json=body)
        assert r_unauth.status_code == 401
        assert r_unauth.json()["error"]["code"] == "INVALID_ACCESS_TOKEN"

    # Non-farmer roles rejected with 403
    app.dependency_overrides[get_current_user] = _fake_user
    for non_farmer_role in ("buyer", "vendor", "admin"):
        app.dependency_overrides[get_current_user_roles] = lambda r=non_farmer_role: frozenset({r})
        for method, path, body in endpoints:
            r_forbidden = client.request(method, path, json=body)
            assert r_forbidden.status_code == 403
            assert r_forbidden.json()["error"]["code"] == "INSUFFICIENT_ROLE"


def test_openapi_registers_all_farm_and_plot_paths() -> None:
    schema = create_app(_make_settings()).openapi()
    paths = schema["paths"]
    for expected in (
        "/api/v1/farms",
        "/api/v1/farms/{farm_id}",
        "/api/v1/farms/{farm_id}/plots",
        "/api/v1/farms/{farm_id}/plots/{plot_id}",
    ):
        assert expected in paths

    # Confirm page_size max cap of 100 in OpenAPI schema
    get_params = {p["name"]: p for p in paths["/api/v1/farms"]["get"]["parameters"]}
    assert get_params["page_size"]["schema"]["maximum"] == 100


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
) -> tuple[dict, dict[str, str]]:
    email = f"farm_{uuid.uuid4().hex[:8]}@example.in"
    pw = "FarmStrong#2026"
    payload: dict = {
        "full_name": "Farm Test User",
        "email": email,
        "password": pw,
        "roles": roles,
    }
    if vendor_business_name:
        payload["vendor_business_name"] = vendor_business_name
    r_reg = client.post("/api/v1/auth/register", json=payload)
    assert r_reg.status_code == 201
    r_login = client.post("/api/v1/auth/login", json={"identifier": email, "password": pw})
    assert r_login.status_code == 200
    body = r_login.json()
    return body["user"], {"Authorization": f"Bearer {body['access_token']}"}


def _grant_role(db: Session, user_id: uuid.UUID, role_name: str) -> None:
    role = db.scalar(select(Role).where(Role.name == role_name))
    assert role is not None
    db.add(UserRole(user_id=user_id, role_id=role.id))
    db.commit()


def test_pg_farm_crud_pagination_soft_archive_and_child_plot_cascade(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    farmer, headers = _register_and_login(client, ["farmer"])
    spoof_owner_id = str(uuid.uuid4())

    # Create farm; spoofed owner_id must be ignored
    r_create = client.post(
        "/api/v1/farms",
        json=_farm_payload(owner_id=spoof_owner_id),
        headers=headers,
    )
    assert r_create.status_code == 201
    farm = r_create.json()
    assert farm["owner_id"] == farmer["id"]
    assert farm["total_area_acres"] == "4.50"
    assert farm["latitude"] == "20.462521"
    assert farm["is_active"] is True
    assert "phone" not in farm
    assert "email" not in farm

    # Create two plots
    r_p1 = client.post(f"/api/v1/farms/{farm['id']}/plots", json=_plot_payload(name="Plot A"), headers=headers)
    r_p2 = client.post(f"/api/v1/farms/{farm['id']}/plots", json=_plot_payload(name="Plot B"), headers=headers)
    assert r_p1.status_code == 201
    assert r_p2.status_code == 201

    # Update farm partially
    r_patch = client.patch(
        f"/api/v1/farms/{farm['id']}",
        json={"name": "East Paddy Updated", "total_area_acres": "5.00"},
        headers=headers,
    )
    assert r_patch.status_code == 200
    assert r_patch.json()["name"] == "East Paddy Updated"
    assert r_patch.json()["total_area_acres"] == "5.00"
    assert r_patch.json()["district"] == "Cuttack"

    # Paginated list (default active only)
    r_list = client.get("/api/v1/farms?page=1&page_size=20", headers=headers)
    assert r_list.status_code == 200
    list_body = r_list.json()
    assert list_body["page"] == 1
    assert list_body["page_size"] == 20
    assert list_body["total"] == 1
    assert [i["id"] for i in list_body["items"]] == [farm["id"]]

    # page_size > 100 rejected
    assert client.get("/api/v1/farms?page_size=101", headers=headers).status_code == 422

    # Soft-archive farm (D3): atomically archives active plots too, no physical delete
    r_del = client.delete(f"/api/v1/farms/{farm['id']}", headers=headers)
    assert r_del.status_code == 200
    assert r_del.json()["is_active"] is False

    # Hidden by default, visible with include_archived=true
    assert client.get("/api/v1/farms", headers=headers).json()["total"] == 0
    assert client.get("/api/v1/farms?include_archived=true", headers=headers).json()["total"] == 1
    assert client.get(f"/api/v1/farms/{farm['id']}/plots", headers=headers).json() == []
    archived_plots = client.get(f"/api/v1/farms/{farm['id']}/plots?include_archived=true", headers=headers).json()
    assert len(archived_plots) == 2
    assert all(p["is_active"] is False for p in archived_plots)

    # Confirm rows physically remain in PostgreSQL
    assert db.scalar(select(func.count()).select_from(Farm).where(Farm.id == uuid.UUID(farm["id"]))) == 1
    assert (
        db.scalar(select(func.count()).select_from(FarmPlot).where(FarmPlot.farm_id == uuid.UUID(farm["id"]))) == 2
    )


def test_pg_plot_duplicate_names_reactivation_and_parent_scoping(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, _db, _cfg = pg_env
    _farmer, headers = _register_and_login(client, ["farmer"])

    f1 = client.post("/api/v1/farms", json=_farm_payload(name="Farm One"), headers=headers).json()
    f2 = client.post("/api/v1/farms", json=_farm_payload(name="Farm Two"), headers=headers).json()

    p1 = client.post(f"/api/v1/farms/{f1['id']}/plots", json=_plot_payload(name="Main Plot"), headers=headers).json()
    p2 = client.post(f"/api/v1/farms/{f1['id']}/plots", json=_plot_payload(name="Side Plot"), headers=headers).json()

    # Duplicate name within same farm -> 409 DUPLICATE_PLOT_NAME
    r_dup_create = client.post(f"/api/v1/farms/{f1['id']}/plots", json=_plot_payload(name="Main Plot"), headers=headers)
    assert r_dup_create.status_code == 409
    assert r_dup_create.json()["error"]["code"] == "DUPLICATE_PLOT_NAME"

    r_dup_rename = client.patch(
        f"/api/v1/farms/{f1['id']}/plots/{p2['id']}",
        json={"name": "Main Plot"},
        headers=headers,
    )
    assert r_dup_rename.status_code == 409
    assert r_dup_rename.json()["error"]["code"] == "DUPLICATE_PLOT_NAME"

    # Same plot name in a DIFFERENT farm succeeds
    assert (
        client.post(f"/api/v1/farms/{f2['id']}/plots", json=_plot_payload(name="Main Plot"), headers=headers).status_code
        == 201
    )

    # Archive plot; duplicate name still blocked (D4), reactivation via PATCH succeeds
    assert client.delete(f"/api/v1/farms/{f1['id']}/plots/{p1['id']}", headers=headers).json()["is_active"] is False
    assert (
        client.post(f"/api/v1/farms/{f1['id']}/plots", json=_plot_payload(name="Main Plot"), headers=headers).status_code
        == 409
    )
    r_reactivate = client.patch(
        f"/api/v1/farms/{f1['id']}/plots/{p1['id']}",
        json={"is_active": True},
        headers=headers,
    )
    assert r_reactivate.status_code == 200
    assert r_reactivate.json()["is_active"] is True

    # Parent-farm scoping: modifying p1 using f2's ID returns 404 even for the same owner
    assert client.patch(f"/api/v1/farms/{f2['id']}/plots/{p1['id']}", json={"name": "Wrong"}, headers=headers).status_code == 404
    assert client.delete(f"/api/v1/farms/{f2['id']}/plots/{p1['id']}", headers=headers).status_code == 404


def test_pg_farmer_isolation_non_farmer_403_and_no_admin_bypass(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    _farmer_a, headers_a = _register_and_login(client, ["farmer"])
    _farmer_b, headers_b = _register_and_login(client, ["farmer"])
    _buyer, headers_buyer = _register_and_login(client, ["buyer"])
    _vendor, headers_vendor = _register_and_login(client, ["vendor"], vendor_business_name="Agri Tools")
    admin_only, headers_admin_only = _register_and_login(client, ["buyer"])
    _grant_role(db, uuid.UUID(admin_only["id"]), "admin")
    # Remove buyer role so account holds admin only
    buyer_role = db.scalar(select(Role).where(Role.name == "buyer"))
    assert buyer_role is not None
    db.query(UserRole).filter_by(user_id=uuid.UUID(admin_only["id"]), role_id=buyer_role.id).delete()
    db.commit()

    dual_admin, headers_dual_admin = _register_and_login(client, ["farmer"])
    _grant_role(db, uuid.UUID(dual_admin["id"]), "admin")

    farm_a = client.post("/api/v1/farms", json=_farm_payload(), headers=headers_a).json()
    plot_a = client.post(f"/api/v1/farms/{farm_a['id']}/plots", json=_plot_payload(), headers=headers_a).json()

    # Non-farmers (buyer, vendor, admin-only) get 403
    for hdrs in (headers_buyer, headers_vendor, headers_admin_only):
        assert client.get("/api/v1/farms", headers=hdrs).status_code == 403
        assert client.get(f"/api/v1/farms/{farm_a['id']}", headers=hdrs).status_code == 403

    # Farmer B and dual-role Farmer+Admin cannot access Farmer A's farm or plot (404)
    for hdrs in (headers_b, headers_dual_admin):
        assert client.get("/api/v1/farms", headers=hdrs).json()["total"] == 0
        for method, path, body in (
            ("GET", f"/api/v1/farms/{farm_a['id']}", None),
            ("PATCH", f"/api/v1/farms/{farm_a['id']}", {"name": "Hacked"}),
            ("DELETE", f"/api/v1/farms/{farm_a['id']}", None),
            ("POST", f"/api/v1/farms/{farm_a['id']}/plots", _plot_payload(name="Injected")),
            ("GET", f"/api/v1/farms/{farm_a['id']}/plots", None),
            ("PATCH", f"/api/v1/farms/{farm_a['id']}/plots/{plot_a['id']}", {"name": "Hacked"}),
            ("DELETE", f"/api/v1/farms/{farm_a['id']}/plots/{plot_a['id']}", None),
        ):
            resp = client.request(method, path, json=body, headers=hdrs)
            assert resp.status_code == 404
            assert resp.json()["error"]["code"] == "RESOURCE_NOT_FOUND"


def test_pg_db_check_constraints_and_archive_rollback(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    farmer, headers = _register_and_login(client, ["farmer"])
    owner_id = uuid.UUID(farmer["id"])

    # Invalid farm area & coordinates rejected directly by PostgreSQL CHECK constraints (D5)
    for bad_kwargs in (
        {"total_area_acres": Decimal("0.00")},
        {"total_area_acres": Decimal("-2.00")},
        {"latitude": Decimal("91.000000")},
        {"longitude": Decimal("-181.000000")},
    ):
        with pytest.raises(IntegrityError):
            with db.begin_nested():
                db.add(Farm(owner_id=owner_id, name="Invalid Farm", **bad_kwargs))
                db.flush()

    farm = client.post("/api/v1/farms", json=_farm_payload(), headers=headers).json()
    farm_id = uuid.UUID(farm["id"])
    plot = client.post(f"/api/v1/farms/{farm['id']}/plots", json=_plot_payload(), headers=headers).json()
    plot_id = uuid.UUID(plot["id"])

    for bad_plot_kwargs in (
        {"area_acres": Decimal("0.00")},
        {"latitude": Decimal("-91.000000")},
        {"longitude": Decimal("181.000000")},
    ):
        with pytest.raises(IntegrityError):
            with db.begin_nested():
                db.add(FarmPlot(farm_id=farm_id, name="Invalid Plot", **bad_plot_kwargs))
                db.flush()

    # Simulated commit failure during archive_farm() rolls back BOTH farm and plot
    with patch.object(db, "commit", side_effect=RuntimeError("simulated DB failure")):
        with pytest.raises(RuntimeError, match="simulated DB failure"):
            archive_farm(db, farm_id, User(id=owner_id))

    db.expire_all()
    assert db.get(Farm, farm_id).is_active is True
    assert db.get(FarmPlot, plot_id).is_active is True


def test_pg_patch_archive_cascade_and_archived_farm_rejects_active_plots(
    pg_env: tuple[TestClient, Session, Settings],
) -> None:
    client, db, _cfg = pg_env
    farmer, headers = _register_and_login(client, ["farmer"])
    owner_id = uuid.UUID(farmer["id"])

    farm = client.post("/api/v1/farms", json=_farm_payload(name="Cascade Farm"), headers=headers).json()
    farm_id = uuid.UUID(farm["id"])
    p1 = client.post(f"/api/v1/farms/{farm['id']}/plots", json=_plot_payload(name="Plot 1"), headers=headers).json()
    p2 = client.post(f"/api/v1/farms/{farm['id']}/plots", json=_plot_payload(name="Plot 2"), headers=headers).json()
    p1_id, p2_id = uuid.UUID(p1["id"]), uuid.UUID(p2["id"])

    # Simulated commit failure during PATCH archive rolls back BOTH farm and active plots
    with patch.object(db, "commit", side_effect=RuntimeError("simulated PATCH failure")):
        with pytest.raises(RuntimeError, match="simulated PATCH failure"):
            update_farm(db, farm_id, User(id=owner_id), FarmUpdateRequest(is_active=False))

    db.expire_all()
    assert db.get(Farm, farm_id).is_active is True
    assert db.get(FarmPlot, p1_id).is_active is True
    assert db.get(FarmPlot, p2_id).is_active is True

    # PATCH {"is_active": false} cascades soft-archive to ALL active child plots (no deletes)
    r_patch_archive = client.patch(
        f"/api/v1/farms/{farm['id']}",
        json={"is_active": False},
        headers=headers,
    )
    assert r_patch_archive.status_code == 200
    assert r_patch_archive.json()["is_active"] is False

    db.expire_all()
    assert db.scalar(select(func.count()).select_from(Farm).where(Farm.id == farm_id)) == 1
    assert db.scalar(select(func.count()).select_from(FarmPlot).where(FarmPlot.farm_id == farm_id)) == 2
    assert db.get(FarmPlot, p1_id).is_active is False
    assert db.get(FarmPlot, p2_id).is_active is False

    # POST plot under archived farm returns 409 FARM_ARCHIVED (zero new rows inserted)
    r_create_under_archived = client.post(
        f"/api/v1/farms/{farm['id']}/plots",
        json=_plot_payload(name="Plot 3"),
        headers=headers,
    )
    assert r_create_under_archived.status_code == 409
    assert r_create_under_archived.json()["error"]["code"] == "FARM_ARCHIVED"
    assert db.scalar(select(func.count()).select_from(FarmPlot).where(FarmPlot.farm_id == farm_id)) == 2

    # PATCH plot reactivation under archived farm returns 409 FARM_ARCHIVED
    r_reactivate_under_archived = client.patch(
        f"/api/v1/farms/{farm['id']}/plots/{p1['id']}",
        json={"is_active": True},
        headers=headers,
    )
    assert r_reactivate_under_archived.status_code == 409
    assert r_reactivate_under_archived.json()["error"]["code"] == "FARM_ARCHIVED"
    db.expire_all()
    assert db.get(FarmPlot, p1_id).is_active is False

    # Harmless non-reactivating PATCH on an archived plot still succeeds
    r_metadata_update = client.patch(
        f"/api/v1/farms/{farm['id']}/plots/{p1['id']}",
        json={"soil_type": "Clay Loam"},
        headers=headers,
    )
    assert r_metadata_update.status_code == 200
    assert r_metadata_update.json()["soil_type"] == "Clay Loam"
    assert r_metadata_update.json()["is_active"] is False

    # Reactivating the farm allows reactivating the plot again
    assert client.patch(f"/api/v1/farms/{farm['id']}", json={"is_active": True}, headers=headers).status_code == 200
    r_reactivate_ok = client.patch(
        f"/api/v1/farms/{farm['id']}/plots/{p1['id']}",
        json={"is_active": True},
        headers=headers,
    )
    assert r_reactivate_ok.status_code == 200
    assert r_reactivate_ok.json()["is_active"] is True
