"""Tests for FastAPI foundation, health check, CORS, docs, and error envelope."""

from fastapi.testclient import TestClient
from pydantic import BaseModel, field_validator

from app.core.config import Settings
from app.main import app, create_app

client = TestClient(app)


def test_health_endpoint_returns_ok_and_safe_flags() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.headers.get("X-Request-ID")

    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "AgriSense Adaptive Farm"
    assert data["default_currency"] == "INR"
    assert data["iot_simulator_mode"] is True
    assert data["physical_pump_automation_enabled"] is False
    assert data["auto_irrigation_enabled"] is False
    assert data["regulated_inputs_enabled"] is False
    assert "timestamp_utc" in data

    # Ensure secrets are never exposed in health payload
    lowered_keys = {k.lower() for k in data.keys()}
    assert not any(word in key for key in lowered_keys for word in ("secret", "password", "token"))


def test_swagger_docs_and_openapi_schema_load() -> None:
    docs_response = client.get("/docs")
    assert docs_response.status_code == 200
    assert "Swagger UI" in docs_response.text

    openapi_response = client.get("/api/v1/openapi.json")
    assert openapi_response.status_code == 200
    schema = openapi_response.json()
    assert "/api/v1/health" in schema["paths"]


def test_cors_allows_configured_origin_and_blocks_unknown_origin() -> None:
    allowed = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert blocked.headers.get("access-control-allow-origin") is None


def test_unknown_route_returns_standard_error_envelope() -> None:
    response = client.get("/api/v1/does-not-exist")
    assert response.status_code == 404
    body = response.json()
    assert "error" in body
    assert body["error"]["code"] == "HTTP_404"
    assert body["error"]["request_id"] == response.headers.get("X-Request-ID")


def test_settings_parses_custom_env_values() -> None:
    custom = Settings(
        app_env="testing",
        allowed_origins="https://app.example.in, http://localhost:3000 ",
        physical_pump_automation_enabled=False,
    )
    test_app = create_app(custom)
    test_client = TestClient(test_app)

    assert custom.cors_origins == ["https://app.example.in", "http://localhost:3000"]
    resp = test_client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.json()["environment"] == "testing"
    assert resp.json()["physical_pump_automation_enabled"] is False


def test_request_id_accepts_safe_value_and_replaces_invalid_values() -> None:
    valid_id = "client_req-123_ABC"
    valid_resp = client.get("/api/v1/health", headers={"X-Request-ID": valid_id})
    assert valid_resp.status_code == 200
    assert valid_resp.headers.get("X-Request-ID") == valid_id

    for bad_id in ("bad id with spaces", "bad/id;drop", "a" * 65):
        resp = client.get("/api/v1/health", headers={"X-Request-ID": bad_id})
        returned = resp.headers.get("X-Request-ID")
        assert resp.status_code == 200
        assert returned is not None
        assert returned != bad_id
        assert returned.startswith("req_")


def test_cors_exposes_request_id_header() -> None:
    response = client.get("/api/v1/health", headers={"Origin": "http://localhost:5173"})
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"
    exposed = response.headers.get("access-control-expose-headers", "")
    assert "x-request-id" in exposed.lower()


def test_validation_error_returns_standard_422_envelope_with_json_safe_details() -> None:
    class SamplePayload(BaseModel):
        value: int

        @field_validator("value")
        @classmethod
        def must_be_positive(cls, v: int) -> int:
            if v <= 0:
                raise ValueError("must be positive")
            return v

    test_app = create_app(Settings(app_env="testing"))

    @test_app.post("/api/v1/_test-validate")
    def _validate(payload: SamplePayload) -> dict[str, int]:
        return {"value": payload.value}

    test_client = TestClient(test_app)
    resp = test_client.post("/api/v1/_test-validate", json={"value": -5})
    assert resp.status_code == 422
    body = resp.json()
    assert body["error"]["code"] == "VALIDATION_ERROR"
    assert body["error"]["message"] == "Invalid request input."
    assert body["error"]["request_id"] == resp.headers.get("X-Request-ID")
    assert isinstance(body["error"]["details"], list)
    assert len(body["error"]["details"]) == 1


def test_unhandled_exception_returns_safe_500_envelope_without_stack_trace() -> None:
    test_app = create_app(Settings(app_env="testing"))

    @test_app.get("/api/v1/_test-boom")
    def _boom() -> None:
        raise RuntimeError("SECRET_INTERNAL_TRACE_DETAIL")

    test_client = TestClient(test_app, raise_server_exceptions=False)
    resp = test_client.get("/api/v1/_test-boom")
    assert resp.status_code == 500
    body = resp.json()
    assert body["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert body["error"]["message"] == "An unexpected server error occurred."
    assert body["error"]["details"] is None
    assert body["error"]["request_id"] == resp.headers.get("X-Request-ID")
    assert "SECRET_INTERNAL_TRACE_DETAIL" not in resp.text
    assert "Traceback" not in resp.text
