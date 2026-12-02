"""Work order creation and status transition endpoints."""

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import WorkOrder
from app.schemas import (
    WorkOrderCreate,
    WorkOrderRead,
    WorkOrderReassignRequest,
    WorkOrderStatusUpdate,
)
from app.services import (
    create_work_order,
    serialize_work_order,
    update_work_order_status,
)
from services.maintenance_service import reassign_work_order_machine

router = APIRouter(tags=["Production & Work Orders"])


@router.get("/work-orders", response_model=list[WorkOrderRead])
def list_work_orders(db: Session = Depends(get_db)) -> list[WorkOrderRead]:
    """Return all work orders ordered newest first."""
    work_orders = db.scalars(
        select(WorkOrder)
        .options(
            joinedload(WorkOrder.item),
            joinedload(WorkOrder.machine),
            joinedload(WorkOrder.mold),
        )
        .order_by(WorkOrder.created_at.desc(), WorkOrder.id.desc())
    ).all()
    return [serialize_work_order(wo) for wo in work_orders]


@router.post(
    "/work-orders",
    response_model=WorkOrderRead,
    status_code=status.HTTP_201_CREATED,
)
def create_wo(
    payload: WorkOrderCreate, db: Session = Depends(get_db)
) -> WorkOrderRead:
    """Create a validated production work order."""
    return create_work_order(db, payload)


@router.patch("/work-orders/{wo_id}/status", response_model=WorkOrderRead)
def patch_wo_status(
    wo_id: int,
    payload: WorkOrderStatusUpdate,
    db: Session = Depends(get_db),
) -> WorkOrderRead:
    """Transition a work order status with atomic MRP, scrap tracking, and optional final QC."""
    return update_work_order_status(
        db,
        wo_id,
        payload.status,
        scrap_qty=payload.scrap_qty,
        require_final_qc=payload.require_final_qc,
    )


@router.post("/work-orders/{wo_id}/reassign", response_model=WorkOrderRead)
def reassign_wo(
    wo_id: int,
    payload: WorkOrderReassignRequest,
    db: Session = Depends(get_db),
) -> WorkOrderRead:
    """Transfer a planned/active work order to a compatible available alternative machine."""
    return reassign_work_order_machine(db, wo_id, payload.target_machine_id)
