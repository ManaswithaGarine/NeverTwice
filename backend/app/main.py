from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.agents.incident_agent import IncidentAgent
from app.config import Settings
from app.database import Database
from app.errors import AppError
from app.routes import evaluation as evaluation_routes
from app.routes import incidents as incident_routes
from app.routes import memory as memory_routes
from app.schemas import ErrorBody, ErrorResponse, HealthResponse
from app.services.evaluation import EvaluationService
from app.services.hindsight_service import HindsightService
from app.services.llm_service import LLMService
from app.services.sanitize import redact_structure

logger = logging.getLogger(__name__)


def _error_response(
    status_code: int,
    code: str,
    message: str,
    *,
    details: Any = None,
    retryable: bool = False,
) -> JSONResponse:
    body = ErrorResponse(
        error=ErrorBody(
            code=code,
            message=message,
            details=redact_structure(details) if details is not None else None,
            retryable=retryable,
        )
    )
    return JSONResponse(status_code=status_code, content=body.model_dump(mode="json"))


def create_app(
    settings: Settings | None = None,
    hindsight_service: HindsightService | None = None,
    llm_service: LLMService | None = None,
) -> FastAPI:
    resolved_settings = settings or Settings.from_env()
    logger.info(
        "Provider configuration loaded app_env=%s groq_configured=%s groq_model=%s "
        "groq_key_source=%s hindsight_configured=%s hindsight_key_source=%s",
        resolved_settings.app_env,
        resolved_settings.groq_configured,
        resolved_settings.groq_model,
        resolved_settings.groq_key_source,
        resolved_settings.hindsight_configured,
        resolved_settings.hindsight_key_source,
    )
    if not resolved_settings.groq_configured:
        logger.warning("Groq is not configured; reasoning requests will fail visibly.")
    if not resolved_settings.hindsight_configured:
        logger.warning("Hindsight is not configured; memory requests will fail visibly.")
    db = Database(resolved_settings.database_path)
    hindsight = hindsight_service or HindsightService(resolved_settings)
    llm = llm_service or LLMService(resolved_settings)
    agent = IncidentAgent(resolved_settings, db, hindsight, llm)
    evaluation_service = EvaluationService(agent, db)

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        yield
        client = getattr(application.state.hindsight, "_client", None)
        close = getattr(client, "aclose", None)
        if callable(close):
            try:
                await close()
            except Exception:
                logger.warning("Failed to close Hindsight client during shutdown", exc_info=True)

    application = FastAPI(
        title=resolved_settings.app_name,
        version=resolved_settings.app_version,
        description=(
            "NeverTwice: an advisory incident response analyst with Hindsight persistent memory, "
            "deterministic failure intelligence, and stateless baseline evaluation."
        ),
        lifespan=lifespan,
    )
    application.state.settings = resolved_settings
    application.state.db = db
    application.state.hindsight = hindsight
    application.state.llm = llm
    application.state.agent = agent
    application.state.evaluation = evaluation_service
    application.state.last_successful_health_check = None

    application.add_middleware(
        CORSMiddleware,
        allow_origins=list(resolved_settings.cors_origins),
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
        return _error_response(
            exc.status_code,
            exc.code,
            exc.message,
            details=exc.details,
            retryable=exc.retryable,
        )

    @application.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        details = [
            {
                "loc": [str(part) for part in error.get("loc", ())],
                "msg": str(error.get("msg", "Invalid value")),
                "type": str(error.get("type", "value_error")),
            }
            for error in exc.errors()
        ]
        return _error_response(
            422,
            "VALIDATION_ERROR",
            "Request validation failed.",
            details=details,
            retryable=False,
        )

    @application.exception_handler(StarletteHTTPException)
    async def http_error_handler(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        code = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}.get(exc.status_code, "HTTP_ERROR")
        message = str(exc.detail) if exc.detail else "HTTP request failed."
        return _error_response(exc.status_code, code, message, retryable=False)

    @application.exception_handler(Exception)
    async def unhandled_error_handler(request: Request, exc: Exception) -> JSONResponse:
        logger.exception(
            "Unhandled error method=%s path=%s", request.method, request.url.path
        )
        return _error_response(
            500,
            "INTERNAL_SERVER_ERROR",
            "An unexpected internal error occurred.",
            retryable=False,
        )

    @application.get("/health", response_model=HealthResponse, tags=["health"])
    async def health(request: Request) -> HealthResponse:
        current_settings: Settings = request.app.state.settings
        database_ok = request.app.state.db.ping()
        hindsight_service = request.app.state.hindsight
        llm_service = request.app.state.llm

        def component_status(service: Any) -> str:
            if not service.configured:
                return "not_configured"
            status = getattr(service, "health_status", "unknown")
            return status if status in {"ok", "unknown", "error"} else "unknown"

        hindsight_status = component_status(hindsight_service)
        groq_status = component_status(llm_service)
        if database_ok and hindsight_status == "ok" and groq_status == "ok":
            request.app.state.last_successful_health_check = datetime.now(timezone.utc)
        return HealthResponse(
            status=(
                "ok"
                if database_ok and hindsight_status == "ok" and groq_status == "ok"
                else "degraded"
            ),
            app=current_settings.app_name,
            version=current_settings.app_version,
            app_env=current_settings.app_env,
            database="ok" if database_ok else "error",
            hindsight_configured=hindsight_service.configured,
            hindsight_status=hindsight_status,
            groq_configured=llm_service.configured,
            groq_status=groq_status,
            hindsight_bank_id=current_settings.hindsight_bank_id,
            mocks_allowed=current_settings.mocks_allowed,
            last_successful_health_check=request.app.state.last_successful_health_check,
        )

    application.include_router(incident_routes.router)
    application.include_router(memory_routes.router)
    application.include_router(evaluation_routes.router)
    return application


app = create_app()
