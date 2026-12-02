"""REST endpoints for simulation day progression, crisis resolution, sector switch, and Scorecard."""

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    CrisisResolveRequest,
    SectorSwitchRequest,
    SimulationEventTriggerRequest,
    SimulationStateRead,
)
from services.qm_pm_events import list_qm_pm_event_catalog, trigger_qm_pm_event
from services.simulation_service import (
    advance_simulation_day,
    finish_simulation_week,
    get_simulation_state,
    resolve_crisis_event,
    switch_active_sector,
)

router = APIRouter(tags=["Simulation, Crises & Scorecard"])


@router.get("/state", response_model=SimulationStateRead)
def read_simulation_state(db: Session = Depends(get_db)) -> SimulationStateRead:
    """Return active sector, current day (1-5), crises, and live/final Factory Scorecard."""
    return get_simulation_state(db)


@router.post("/advance-day", response_model=SimulationStateRead)
def advance_day(db: Session = Depends(get_db)) -> SimulationStateRead:
    """Advance the simulation by one day and trigger scheduled mid-week crises."""
    return advance_simulation_day(db)


@router.post("/crises/{crisis_id}/resolve", response_model=SimulationStateRead)
def resolve_crisis(
    crisis_id: int,
    payload: CrisisResolveRequest,
    db: Session = Depends(get_db),
) -> SimulationStateRead:
    """Apply the student's selected mitigation option for an active crisis."""
    return resolve_crisis_event(db, crisis_id, payload.action_key)


@router.post("/finish", response_model=SimulationStateRead)
def finish_week(db: Session = Depends(get_db)) -> SimulationStateRead:
    """Finalize the 1-week simulation and compute the permanent Factory Scorecard."""
    return finish_simulation_week(db)


@router.post("/switch-sector", response_model=SimulationStateRead)
def switch_sector(
    payload: SectorSwitchRequest,
    db: Session = Depends(get_db),
) -> SimulationStateRead:
    """Switch sandbox to another registered factory sector and reset data cleanly."""
    return switch_active_sector(db, payload.sector)


@router.get("/event-catalog")
def get_event_catalog() -> list[dict[str, Any]]:
    """Return the 5 Quality and 5 Maintenance simulation event definitions."""
    return list_qm_pm_event_catalog()


@router.post("/trigger-event", response_model=SimulationStateRead)
def trigger_event(
    payload: SimulationEventTriggerRequest,
    db: Session = Depends(get_db),
) -> SimulationStateRead:
    """Trigger a Quality or Maintenance simulation event with real ERP/DB effects."""
    trigger_qm_pm_event(db, payload.event_code)
    return get_simulation_state(db)
