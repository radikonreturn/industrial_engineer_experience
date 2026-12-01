"""Inventory items, BOMs with molds, and machine capacity endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Item, ItemType
from app.schemas import (
    BomFinishedGoodRead,
    ItemRead,
    MachineOvertimeUpdate,
    MachineRead,
    SupplierRead,
)
from app.services import (
    list_boms_with_molds,
    list_machines_with_utilization,
    list_suppliers,
    serialize_item,
    toggle_machine_overtime,
)

router = APIRouter(tags=["Inventory, BOM & Machines"])


@router.get("/items", response_model=list[ItemRead])
def list_items(
    type: ItemType | None = Query(default=None, description="Optional item type filter."),
    db: Session = Depends(get_db),
) -> list[ItemRead]:
    """Return all inventory items, optionally filtered by item type."""
    stmt = select(Item).order_by(Item.type, Item.code)
    if type is not None:
        stmt = stmt.where(Item.type == type)
    items = db.scalars(stmt).all()
    return [serialize_item(item) for item in items]


@router.get("/boms", response_model=list[BomFinishedGoodRead])
def list_boms(db: Session = Depends(get_db)) -> list[BomFinishedGoodRead]:
    """Return finished goods with nested BOM components and linked mold specs."""
    return list_boms_with_molds(db)


@router.get("/machines", response_model=list[MachineRead])
def list_machines(db: Session = Depends(get_db)) -> list[MachineRead]:
    """Return machines with calculated allocated hours, overtime, and utilization percentage."""
    return list_machines_with_utilization(db)


@router.patch("/machines/{machine_id}/overtime", response_model=MachineRead)
def patch_machine_overtime(
    machine_id: int,
    payload: MachineOvertimeUpdate,
    db: Session = Depends(get_db),
) -> MachineRead:
    """Enable or disable 3rd shift / overtime capacity on a machine."""
    return toggle_machine_overtime(db, machine_id, payload.overtime_enabled)


@router.get("/suppliers", response_model=list[SupplierRead])
def get_suppliers(db: Session = Depends(get_db)) -> list[SupplierRead]:
    """Return registered Standard and Express suppliers."""
    return list_suppliers(db)
