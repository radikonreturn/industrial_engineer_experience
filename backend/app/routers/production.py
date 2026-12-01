"""Work order creation and status transition endpoints."""

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import WorkOrder
from app.schemas import WorkOrderCreate, WorkOrderRead, WorkOrderStatusUpdate
from app.services import (
    create_work_order,
    serialize_work_order,
    update_work_order_status,
)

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
    """Transition a work order status and run atomic MRP consumption on completion."""
    return update_work_order_status(db, wo_id, payload.status)
