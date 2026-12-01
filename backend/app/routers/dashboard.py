"""Dashboard summary and sandbox reset endpoints."""

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import DashboardRead, SandboxResetRequest, SandboxResetResponse
from app.seed import reset_and_seed_db
from app.services import get_dashboard_summary

router = APIRouter(tags=["Dashboard & Sandbox"])


@router.get("/dashboard", response_model=DashboardRead)
def read_dashboard(db: Session = Depends(get_db)) -> DashboardRead:
    """Return KPIs, sales orders, and recent stock movements."""
    return get_dashboard_summary(db)


@router.post("/sandbox/reset", response_model=SandboxResetResponse)
def reset_sandbox(
    payload: SandboxResetRequest | None = Body(default=None),
    db: Session = Depends(get_db),
) -> SandboxResetResponse:
    """Wipe all data and restore the initial scenario for the current or requested sector."""
    requested_sector = payload.sector if payload else None
    try:
        sector_def = reset_and_seed_db(db, sector=requested_sector)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Geçersiz sektör: {requested_sector}",
        ) from exc

    return SandboxResetResponse(
        message=f"Sandbox sıfırlandı ve {sector_def['name']} başlangıç verileri yüklendi.",
        scenario=sector_def["short_label"],
    )
