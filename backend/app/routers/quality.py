"""REST endpoints for Quality Management (QM): Plans, Inspections, NCR/CAPA, SPC, and Dashboard."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import InspectionStatus, InspectionType
from app.schemas import (
    InspectionPlanCreate,
    InspectionPlanRead,
    NcrAnalysisUpdate,
    NcrDispositionRequest,
    NcrRead,
    QualityInspectionCreate,
    QualityInspectionRead,
    QualityInspectionRecord,
)
from services.quality_service import (
    apply_ncr_disposition,
    calculate_quality_mrp_impact,
    calculate_spc_charts,
    create_inspection,
    create_inspection_plan,
    get_quality_dashboard,
    list_inspection_plans,
    list_inspections,
    list_ncrs,
    record_inspection_result,
    update_ncr_analysis,
)

router = APIRouter(tags=["Quality Management (QM)"])


@router.get("/dashboard")
def quality_dashboard(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return calculated Quality KPIs, Pareto, Supplier Quality, SPC, and MRP impact."""
    return get_quality_dashboard(db)


@router.get("/plans", response_model=list[InspectionPlanRead])
def get_plans(db: Session = Depends(get_db)) -> list[InspectionPlanRead]:
    """Return all product and stage quality inspection plans."""
    return list_inspection_plans(db)


@router.post("/plans", response_model=InspectionPlanRead, status_code=status.HTTP_201_CREATED)
def add_plan(
    payload: InspectionPlanCreate, db: Session = Depends(get_db)
) -> InspectionPlanRead:
    """Create a new quality inspection plan."""
    return create_inspection_plan(db, payload)


@router.get("/inspections", response_model=list[QualityInspectionRead])
def get_inspections(
    inspection_type: InspectionType | None = Query(default=None),
    status_filter: InspectionStatus | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
) -> list[QualityInspectionRead]:
    """Return incoming, in-process, and final quality inspections."""
    return list_inspections(db, inspection_type=inspection_type, status_filter=status_filter)


@router.post(
    "/inspections",
    response_model=QualityInspectionRead,
    status_code=status.HTTP_201_CREATED,
)
def add_inspection(
    payload: QualityInspectionCreate, db: Session = Depends(get_db)
) -> QualityInspectionRead:
    """Create a new pending quality inspection."""
    return create_inspection(db, payload)


@router.post("/inspections/{inspection_id}/record", response_model=QualityInspectionRead)
def submit_inspection_result(
    inspection_id: int,
    payload: QualityInspectionRecord,
    db: Session = Depends(get_db),
) -> QualityInspectionRead:
    """Record measurements and pass/fail/quarantine decision for a pending inspection."""
    return record_inspection_result(db, inspection_id, payload)


@router.get("/ncrs", response_model=list[NcrRead])
def get_ncrs(db: Session = Depends(get_db)) -> list[NcrRead]:
    """Return all Non-Conformance Reports (NCR) with 5-Why and CAPA fields."""
    return list_ncrs(db)


@router.patch("/ncrs/{ncr_id}/analysis", response_model=NcrRead)
def patch_ncr_analysis(
    ncr_id: int,
    payload: NcrAnalysisUpdate,
    db: Session = Depends(get_db),
) -> NcrRead:
    """Update 5-Why root cause analysis and CAPA action on an NCR."""
    return update_ncr_analysis(db, ncr_id, payload)


@router.post("/ncrs/{ncr_id}/disposition", response_model=NcrRead)
def post_ncr_disposition(
    ncr_id: int,
    payload: NcrDispositionRequest,
    db: Session = Depends(get_db),
) -> NcrRead:
    """Apply SCRAP, REWORK, RETURN_TO_SUPPLIER, or USE_AS_IS disposition."""
    return apply_ncr_disposition(db, ncr_id, payload)


@router.get("/spc")
def get_spc(
    item_id: int | None = Query(default=None), db: Session = Depends(get_db)
) -> dict[str, Any]:
    """Return calculated X-bar/R and P control charts from real inspection data."""
    return calculate_spc_charts(db, item_id=item_id)


@router.get("/mrp-impact")
def get_mrp_impact(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    """Recalculate MRP net material shortages excluding quarantined/unapproved stock."""
    return calculate_quality_mrp_impact(db)
