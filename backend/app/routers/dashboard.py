"""Dashboard summary and sandbox reset endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import DashboardRead, SandboxResetResponse
from app.seed import SCENARIO_LABEL, reset_and_seed_db
from app.services import get_dashboard_summary

router = APIRouter(tags=["Dashboard & Sandbox"])


@router.get("/dashboard", response_model=DashboardRead)
def read_dashboard(db: Session = Depends(get_db)) -> DashboardRead:
    """Return KPIs, sales orders, and recent stock movements."""
    return get_dashboard_summary(db)


@router.post("/sandbox/reset", response_model=SandboxResetResponse)
def reset_sandbox(db: Session = Depends(get_db)) -> SandboxResetResponse:
    """Wipe all data and restore the initial Plastic Injection 1-week scenario."""
    reset_and_seed_db(db)
    return SandboxResetResponse(
        message="Sandbox başarıyla sıfırlandı ve başlangıç verileri yüklendi.",
        scenario=SCENARIO_LABEL,
    )
