"""Sales order fulfillment and purchase order management endpoints."""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import PurchaseOrder, SalesOrder
from app.schemas import PurchaseOrderCreate, PurchaseOrderRead, SalesOrderRead
from app.services import (
    create_purchase_order,
    fulfill_sales_order,
    receive_purchase_order,
    serialize_purchase_order,
    serialize_sales_order,
)

router = APIRouter(tags=["Sales & Purchase Orders"])


@router.get("/sales-orders", response_model=list[SalesOrderRead])
def list_sales_orders(db: Session = Depends(get_db)) -> list[SalesOrderRead]:
    """Return all customer sales orders ordered by due day."""
    orders = db.scalars(
        select(SalesOrder)
        .options(joinedload(SalesOrder.item))
        .order_by(SalesOrder.due_day, SalesOrder.order_no)
    ).all()
    return [serialize_sales_order(so) for so in orders]


@router.post("/sales-orders/{order_id}/fulfill", response_model=SalesOrderRead)
def fulfill_order(order_id: int, db: Session = Depends(get_db)) -> SalesOrderRead:
    """Fulfill and ship an open sales order if finished good stock is sufficient."""
    return fulfill_sales_order(db, order_id)


@router.get("/purchase-orders", response_model=list[PurchaseOrderRead])
def list_purchase_orders(db: Session = Depends(get_db)) -> list[PurchaseOrderRead]:
    """Return all purchase orders ordered newest first."""
    orders = db.scalars(
        select(PurchaseOrder)
        .options(joinedload(PurchaseOrder.item), joinedload(PurchaseOrder.supplier))
        .order_by(PurchaseOrder.created_at.desc(), PurchaseOrder.id.desc())
    ).all()
    return [serialize_purchase_order(po) for po in orders]


@router.post(
    "/purchase-orders",
    response_model=PurchaseOrderRead,
    status_code=status.HTTP_201_CREATED,
)
def create_po(
    payload: PurchaseOrderCreate, db: Session = Depends(get_db)
) -> PurchaseOrderRead:
    """Create a new purchase order for raw materials or packaging."""
    return create_purchase_order(db, payload)


@router.post("/purchase-orders/{po_id}/receive", response_model=PurchaseOrderRead)
def receive_po(
    po_id: int,
    require_qc: bool = Query(
        default=False,
        description="If true, route delivered lot into pending QC hold for incoming inspection.",
    ),
    db: Session = Depends(get_db),
) -> PurchaseOrderRead:
    """Mark an ordered PO as received; either release directly or route to incoming QC."""
    return receive_purchase_order(db, po_id, require_qc=require_qc)
