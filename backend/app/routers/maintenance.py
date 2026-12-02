"""REST endpoints for Plant Maintenance (PM): Equipment, Schedules, MWOs, Alternatives, and KPIs."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import MaintenanceStatus
from app.schemas import (
    MaintenanceScheduleCreate,
    MaintenanceScheduleRead,
    MaintenanceWorkOrderComplete,
    MaintenanceWorkOrderCreate,
    MaintenanceWorkOrderRead,
)
from services.maintenance_service import (
    complete_maintenance_order,
    create_maintenance_order,
    create_schedule,
    get_alternative_machines,
    get_maintenance_dashboard,
    list_maintenance_orders,
    list_schedules,
    start_maintenance_order,
    trigger_preventive_schedule,
)

router = APIRouter(tags=["Plant Maintenance (PM)"])


@router.get("/dashboard")
def maintenance_dashboard(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return calculated PM KPIs (MTBF, MTTR, Availability, Costs), equipment health, and schedules."""
    return get_maintenance_dashboard(db)


@router.get("/schedules", response_model=list[MaintenanceScheduleRead])
def get_schedules(db: Session = Depends(get_db)) -> list[MaintenanceScheduleRead]:
    """Return all preventive maintenance schedules."""
    return list_schedules(db)


@router.post(
    "/schedules",
    response_model=MaintenanceScheduleRead,
    status_code=status.HTTP_201_CREATED,
)
def add_schedule(
    payload: MaintenanceScheduleCreate, db: Session = Depends(get_db)
) -> MaintenanceScheduleRead:
    """Create a preventive maintenance schedule for an existing machine."""
    return create_schedule(db, payload)


@router.post(
    "/schedules/{schedule_id}/trigger",
    response_model=MaintenanceWorkOrderRead,
    status_code=status.HTTP_201_CREATED,
)
def run_schedule(
    schedule_id: int, db: Session = Depends(get_db)
) -> MaintenanceWorkOrderRead:
    """Create and start a preventive maintenance work order from a schedule."""
    return trigger_preventive_schedule(db, schedule_id)


@router.get("/work-orders", response_model=list[MaintenanceWorkOrderRead])
def get_mwos(
    status_filter: MaintenanceStatus | None = Query(default=None, alias="status"),
    machine_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[MaintenanceWorkOrderRead]:
    """Return all preventive, corrective, and breakdown maintenance work orders."""
    return list_maintenance_orders(db, status_filter=status_filter, machine_id=machine_id)


@router.post(
    "/work-orders",
    response_model=MaintenanceWorkOrderRead,
    status_code=status.HTTP_201_CREATED,
)
def add_mwo(
    payload: MaintenanceWorkOrderCreate, db: Session = Depends(get_db)
) -> MaintenanceWorkOrderRead:
    """Create a new maintenance work order and apply capacity/status impact."""
    return create_maintenance_order(db, payload)


@router.post("/work-orders/{mwo_id}/start", response_model=MaintenanceWorkOrderRead)
def start_mwo(mwo_id: int, db: Session = Depends(get_db)) -> MaintenanceWorkOrderRead:
    """Start a planned maintenance work order."""
    return start_maintenance_order(db, mwo_id)


@router.post("/work-orders/{mwo_id}/complete", response_model=MaintenanceWorkOrderRead)
def finish_mwo(
    mwo_id: int,
    payload: MaintenanceWorkOrderComplete | None = Body(default=None),
    db: Session = Depends(get_db),
) -> MaintenanceWorkOrderRead:
    """Complete a maintenance work order, consume spare parts, and restore machine availability."""
    return complete_maintenance_order(db, mwo_id, payload)


@router.get("/machines/{machine_id}/alternatives")
def suggest_alternatives(
    machine_id: int,
    required_tonnage: int | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    """Suggest available compatible alternative machines when a press is down."""
    return get_alternative_machines(db, machine_id, required_tonnage=required_tonnage)
