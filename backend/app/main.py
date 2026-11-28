"""TravelPulse India API."""

from __future__ import annotations

import logging
import time
from collections import defaultdict

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.router import router
from app.config import cors_origins, db_path, supabase_settings
from app.database.factory import open_store

logger = logging.getLogger("travelpulse")


def create_app() -> FastAPI:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    app = FastAPI(
        title="TravelPulse India",
        version="1.0.0",
        summary="Multi-modal travel price index API",
        description="Demo mode serves a simulated Indian fare dataset when Supabase credentials are absent. Simulated rows are never labeled as live scrapes.",
    )
    origins = cors_origins()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=origins != ["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )
    buckets: dict[str, list[float]] = defaultdict(list)

    @app.middleware("http")
    async def rate_limit(request: Request, call_next):
        host = request.client.host if request.client else "local"
        limited = request.url.path == "/api/refresh"
        cap = 30 if limited else 300
        key = f"{host}:{'refresh' if limited else 'api'}"
        now = time.monotonic()
        recent = [stamp for stamp in buckets[key] if now - stamp < 60]
        if len(recent) >= cap:
            return JSONResponse(status_code=429, content={"detail": "Too many requests. Wait a moment and try again."})
        recent.append(now)
        buckets[key] = recent
        return await call_next(request)

    @app.get("/", include_in_schema=False)
    def root():
        return {"name": "TravelPulse India API", "docs": "/docs", "health": "/api/health"}

    app.include_router(router, prefix="/api")
    app.state.store = open_store(db_path(), supabase_settings())
    logger.info("TravelPulse ready using %s", app.state.store.kind)
    return app


app = create_app()
