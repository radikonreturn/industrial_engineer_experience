"""FastAPI application entry point for the Virtual Factory Mini-ERP."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, SessionLocal, engine, ensure_schema_migrations
from app.routers import (
    dashboard,
    excel,
    industries,
    inventory,
    maintenance,
    orders,
    production,
    quality,
    simulation,
)
from app.seed import SCENARIO_LABEL, seed_if_empty


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize database schema, apply migrations, and seed pilot data on first startup."""
    Base.metadata.create_all(bind=engine)
    ensure_schema_migrations()
    with SessionLocal() as db:
        seed_if_empty(db)
    yield


app = FastAPI(
    title="Virtual Factory Simulator – Plastic Injection Mini-ERP API",
    version="1.0.0",
    description="Phase 1 MVP REST API for Industrial Engineering production planning & MRP.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "X-Excel-Session-Id"],
)

app.include_router(dashboard.router, prefix="/api")
app.include_router(inventory.router, prefix="/api")
app.include_router(orders.router, prefix="/api")
app.include_router(production.router, prefix="/api")
app.include_router(excel.router, prefix="/api/excel")
app.include_router(simulation.router, prefix="/api/simulation")
app.include_router(quality.router, prefix="/api/quality")
app.include_router(maintenance.router, prefix="/api/maintenance")
app.include_router(industries.router, prefix="/api/industries")


@app.get("/api/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Simple liveness probe."""
    return {"status": "ok", "scenario": SCENARIO_LABEL}
