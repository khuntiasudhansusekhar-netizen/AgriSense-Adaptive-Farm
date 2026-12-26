"""CI-safe unit tests for Task 2.4 database foundation (no live PostgreSQL needed)."""

from decimal import Decimal
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
from sqlalchemy import Numeric, String
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Mapped, mapped_column

from app.api.v1.health import _probe_database
from app.core.config import Settings
from app.database.base import (
    NAMING_CONVENTION,
    Base,
    GeoCoordinatesMixin,
    TimestampMixin,
    UUIDPrimaryKeyMixin,
)
from app.database.session import check_db_connection, get_db
from app.main import create_app


def test_database_url_is_secret_str_and_never_leaked_in_repr() -> None:
    cfg = Settings(database_url="postgresql+psycopg://agrisense:SUPER_SECRET_PW@127.0.0.1:5432/db")
    assert "SUPER_SECRET_PW" not in repr(cfg)
    assert "SUPER_SECRET_PW" not in str(cfg.database_url)
    assert cfg.database_url.get_secret_value().endswith("/db")


def test_base_naming_convention_and_mixins_define_expected_columns() -> None:
    assert Base.metadata.naming_convention == NAMING_CONVENTION
    assert {"ix", "uq", "ck", "fk", "pk"}.issubset(NAMING_CONVENTION.keys())

    class _SampleEntity(Base, UUIDPrimaryKeyMixin, TimestampMixin, GeoCoordinatesMixin):
        __tablename__ = "_test_sample_entity_task_24"
        __table_args__ = {"extend_existing": True}

        name: Mapped[str] = mapped_column(String(50))

    cols = _SampleEntity.__table__.c
    assert cols["id"].primary_key is True
    assert cols["created_at"].nullable is False
    assert cols["updated_at"].nullable is False
    assert cols["latitude"].nullable is True
    assert cols["longitude"].nullable is True
    assert isinstance(cols["latitude"].type, Numeric)
    assert cols["latitude"].type.precision == 9
    assert cols["latitude"].type.scale == 6
    assert Decimal("20.296059")  # sanity check precision compatibility

    # Clean up test table from shared Base.metadata so future autogenerate isn't affected.
    Base.metadata.remove(_SampleEntity.__table__)


def test_get_db_closes_session_and_rolls_back_on_error() -> None:
    mock_session = MagicMock()
    mock_factory = MagicMock(return_value=mock_session)

    with patch("app.database.session.get_session_factory", return_value=mock_factory):
        gen = get_db()
        assert next(gen) is mock_session
        try:
            gen.throw(RuntimeError("boom"))
        except RuntimeError:
            pass

    mock_session.rollback.assert_called_once()
    mock_session.close.assert_called_once()


def test_check_db_connection_handles_failure_without_raising() -> None:
    failing_engine = MagicMock()
    failing_engine.connect.side_effect = OperationalError("SELECT 1", {}, Exception("down"))
    assert check_db_connection(engine=failing_engine) is False

    ok_conn = MagicMock()
    ok_engine = MagicMock()
    ok_engine.connect.return_value.__enter__.return_value = ok_conn
    assert check_db_connection(engine=ok_engine) is True
    ok_conn.execute.assert_called_once()


def test_health_db_endpoint_returns_200_when_connected_and_503_when_unavailable() -> None:
    test_app = create_app(Settings(app_env="testing"))
    test_client = TestClient(test_app)

    test_app.dependency_overrides[_probe_database] = lambda: True
    ok_resp = test_client.get("/api/v1/health/db")
    assert ok_resp.status_code == 200
    assert ok_resp.json()["status"] == "ok"
    assert ok_resp.json()["database"] == "connected"

    test_app.dependency_overrides[_probe_database] = lambda: False
    err_resp = test_client.get("/api/v1/health/db")
    assert err_resp.status_code == 503
    assert err_resp.json()["status"] == "error"
    assert err_resp.json()["database"] == "unavailable"
    assert "password" not in err_resp.text.lower()
    assert "postgresql" not in err_resp.text.lower()


def test_openapi_schema_includes_health_and_health_db_without_engine_param() -> None:
    test_app = create_app(Settings(app_env="testing"))
    schema = TestClient(test_app).get("/api/v1/openapi.json").json()
    assert "/api/v1/health" in schema["paths"]
    assert "/api/v1/health/db" in schema["paths"]
    db_op = schema["paths"]["/api/v1/health/db"]["get"]
    assert db_op.get("parameters", []) == []
