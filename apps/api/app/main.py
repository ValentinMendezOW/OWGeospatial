import logging
import secrets
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from . import __version__
from .config import settings
from .database import SessionLocal, engine, init_db
from .routers.analyses import (
    provider_router,
    router as analyses_router,
)
from .routers.datasets import router as datasets_router
from .schemas import HealthResponse


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.ensure_directories()
    init_db()
    try:
        yield
    finally:
        engine.dispose()


app = FastAPI(
    title="GeoSpatial Capabilities API",
    description="Local, consulting-grade geospatial analytics.",
    version=__version__,
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def require_proxy_token(request: Request, call_next):
    health_path = f"{settings.api_prefix.rstrip('/')}/health"
    api_path = f"{settings.api_prefix.rstrip('/')}/"
    if (
        settings.proxy_token
        and request.url.path.startswith(api_path)
        and request.url.path != health_path
        and not secrets.compare_digest(
            request.headers.get("x-owgeo-proxy-token", ""),
            settings.proxy_token,
        )
    ):
        return JSONResponse(
            status_code=401,
            content={"detail": "This API route is available through GeoSpatial Capabilities."},
        )
    return await call_next(request)


app.include_router(datasets_router, prefix=settings.api_prefix)
app.include_router(provider_router, prefix=settings.api_prefix)
app.include_router(analyses_router, prefix=settings.api_prefix)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    _: Request, exc: RequestValidationError
) -> JSONResponse:
    messages = [
        {
            "field": ".".join(str(part) for part in error["loc"] if part != "body"),
            "message": error["msg"],
        }
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={
            "detail": "Please correct the highlighted request fields.",
            "errors": messages,
        },
    )


@app.exception_handler(Exception)
async def unexpected_error_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled API error on %s", request.url.path, exc_info=exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected error occurred. Please try again."},
    )


@app.get(f"{settings.api_prefix}/health", response_model=HealthResponse, tags=["system"])
def health() -> HealthResponse:
    with SessionLocal() as session:
        session.execute(text("SELECT 1"))
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=__version__,
        database="ok",
        max_upload_mb=settings.max_upload_mb,
    )
