"""FastAPI application entrypoint for AgriSense Adaptive Farm."""

import re
import uuid

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1.router import api_v1_router
from app.core.config import Settings, get_settings
from app.modules.auth.service import AuthDomainError

_SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
_SENSITIVE_FIELD_KEYWORDS = ("password", "secret", "token")


def _is_sensitive_key(key: object) -> bool:
    text = str(key).lower()
    return any(word in text for word in _SENSITIVE_FIELD_KEYWORDS)


def _redact_sensitive_values(value: object) -> object:
    """Recursively redact sensitive fields (e.g., passwords) from error payloads."""
    if isinstance(value, dict):
        return {
            k: ("[REDACTED]" if _is_sensitive_key(k) else _redact_sensitive_values(v))
            for k, v in value.items()
        }
    if isinstance(value, list):
        return [_redact_sensitive_values(item) for item in value]
    return value


def _sanitize_validation_errors(errors: list) -> list:
    """Ensure Pydantic 422 details never echo passwords or secrets."""
    sanitized: list = []
    for err in errors:
        item = dict(err)
        loc = item.get("loc", ())
        if any(_is_sensitive_key(part) for part in loc):
            if "input" in item:
                item["input"] = "[REDACTED]"
        elif "input" in item:
            item["input"] = _redact_sensitive_values(item["input"])
        if "ctx" in item:
            item["ctx"] = _redact_sensitive_values(item["ctx"])
        sanitized.append(item)
    return sanitized


def _resolve_request_id(header_value: str | None) -> str:
    """Return client X-Request-ID only if safe, otherwise generate a new ID."""
    if header_value and _SAFE_REQUEST_ID_RE.fullmatch(header_value):
        return header_value
    return f"req_{uuid.uuid4().hex[:12]}"


def _error_response(
    status_code: int,
    code: str,
    message: str,
    request_id: str,
    details: dict | list | None = None,
) -> JSONResponse:
    """Format errors using the standard AgriSense API error envelope."""
    return JSONResponse(
        status_code=status_code,
        content={
            "error": {
                "code": code,
                "message": message,
                "details": details,
                "request_id": request_id,
            }
        },
        headers={"X-Request-ID": request_id},
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build and configure the FastAPI application instance."""
    cfg = settings or get_settings()

    application = FastAPI(
        title=cfg.app_name,
        version=cfg.app_version,
        description=(
            "Modular FastAPI backend for AgriSense Adaptive Farm "
            "(Smart Farm IoT/AI + e-AgriMarket)."
        ),
        openapi_url=f"{cfg.api_v1_prefix}/openapi.json",
        docs_url="/docs",
        redoc_url="/redoc",
    )

    # CORS configured strictly from ALLOWED_ORIGINS (no wildcard with credentials)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
    )

    @application.middleware("http")
    async def attach_request_id(request: Request, call_next):
        request_id = _resolve_request_id(request.headers.get("X-Request-ID"))
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response

    @application.exception_handler(AuthDomainError)
    async def auth_domain_exception_handler(request: Request, exc: AuthDomainError):
        request_id = getattr(request.state, "request_id", f"req_{uuid.uuid4().hex[:12]}")
        return _error_response(exc.status_code, exc.code, exc.message, request_id)

    @application.exception_handler(StarletteHTTPException)
    async def http_exception_handler(request: Request, exc: StarletteHTTPException):
        request_id = getattr(request.state, "request_id", f"req_{uuid.uuid4().hex[:12]}")
        code = f"HTTP_{exc.status_code}"
        message = str(exc.detail) if exc.detail else "Request failed."
        return _error_response(exc.status_code, code, message, request_id)

    @application.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        request_id = getattr(request.state, "request_id", f"req_{uuid.uuid4().hex[:12]}")
        return _error_response(
            status_code=422,
            code="VALIDATION_ERROR",
            message="Invalid request input.",
            request_id=request_id,
            details=jsonable_encoder(_sanitize_validation_errors(list(exc.errors()))),
        )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, _exc: Exception):
        request_id = getattr(request.state, "request_id", f"req_{uuid.uuid4().hex[:12]}")
        # Never expose internal stack traces or secrets to API clients
        return _error_response(
            status_code=500,
            code="INTERNAL_SERVER_ERROR",
            message="An unexpected server error occurred.",
            request_id=request_id,
        )

    application.include_router(api_v1_router, prefix=cfg.api_v1_prefix)
    if settings is not None:
        application.dependency_overrides[get_settings] = lambda: cfg
    return application


app = create_app()
