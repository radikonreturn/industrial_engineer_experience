"""Sector-agnostic relational ORM models for the Virtual Factory Mini-ERP."""

from __future__ import annotations

import enum
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Enum as SqlEnum,
    Float,
    ForeignKey,
    Integer,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utc_now() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class ItemType(str, enum.Enum):
    """Inventory item classification."""

    RAW_MATERIAL = "RAW_MATERIAL"
    SEMI_FINISHED = "SEMI_FINISHED"
    FINISHED_GOOD = "FINISHED_GOOD"
    PACKAGING = "PACKAGING"


class MachineType(str, enum.Enum):
    """Production asset category."""

    INJECTION_PRESS = "INJECTION_PRESS"
    ASSEMBLY_LINE = "ASSEMBLY_LINE"


class SupplierTier(str, enum.Enum):
    """Supplier service level tier."""

    STANDARD = "STANDARD"
    EXPRESS = "EXPRESS"


class MachineStatus(str, enum.Enum):
    """Operational state of a production machine."""

    IDLE = "IDLE"
    RUNNING = "RUNNING"
    MAINTENANCE = "MAINTENANCE"


class SalesOrderStatus(str, enum.Enum):
    """Fulfillment state of a customer sales order."""

    OPEN = "OPEN"
    FULFILLED = "FULFILLED"
    LATE = "LATE"


class PurchaseOrderStatus(str, enum.Enum):
    """Receiving state of a supplier purchase order."""

    ORDERED = "ORDERED"
    RECEIVED = "RECEIVED"


class WorkOrderStatus(str, enum.Enum):
    """Execution state of a production work order."""

    PLANNED = "PLANNED"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"


class ExcelSubmissionStatus(str, enum.Enum):
    """Lifecycle status of an exported/graded Excel workbook submission."""

    GENERATED = "GENERATED"
    GRADED = "GRADED"


class SimulationStatus(str, enum.Enum):
    """Lifecycle status of a 5-day factory simulation run."""

    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"


class CrisisEventType(str, enum.Enum):
    """Category of mid-week factory disruption."""

    MACHINE_BREAKDOWN = "MACHINE_BREAKDOWN"
    URGENT_ORDER = "URGENT_ORDER"
    SUPPLIER_DELAY = "SUPPLIER_DELAY"


class CrisisEventStatus(str, enum.Enum):
    """Resolution lifecycle of a factory crisis event."""

    PENDING = "PENDING"
    ACTIVE = "ACTIVE"
    RESOLVED = "RESOLVED"


class Item(Base):
    """Master item table covering raw materials, packaging, and finished goods."""

    __tablename__ = "items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    type: Mapped[ItemType] = mapped_column(SqlEnum(ItemType), nullable=False, index=True)
    unit: Mapped[str] = mapped_column(String(20), nullable=False)
    current_stock: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    safety_stock: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    unit_cost: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    specs: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)

    bom_components: Mapped[list[BomItem]] = relationship(
        "BomItem",
        foreign_keys="BomItem.parent_item_id",
        back_populates="parent_item",
        cascade="all, delete-orphan",
    )
    molds: Mapped[list[Mold]] = relationship(
        "Mold",
        back_populates="finished_good",
        cascade="all, delete-orphan",
    )


class BomItem(Base):
    """Bill of Materials linking a parent finished good to its required components."""

    __tablename__ = "bom_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    parent_item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    component_item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("items.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    quantity_per_unit: Mapped[float] = mapped_column(Float, nullable=False)
    scrap_rate: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    parent_item: Mapped[Item] = relationship(
        "Item", foreign_keys=[parent_item_id], back_populates="bom_components"
    )
    component_item: Mapped[Item] = relationship("Item", foreign_keys=[component_item_id])


class Machine(Base):
    """Production asset with horizon capacity, overtime toggle, and sequence tracking."""

    __tablename__ = "machines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    machine_type: Mapped[MachineType] = mapped_column(
        SqlEnum(MachineType), nullable=False, default=MachineType.INJECTION_PRESS
    )
    status: Mapped[MachineStatus] = mapped_column(
        SqlEnum(MachineStatus), nullable=False, default=MachineStatus.IDLE
    )
    base_capacity_hours: Mapped[float] = mapped_column(Float, nullable=False, default=160.0)
    weekly_capacity_hours: Mapped[float] = mapped_column(Float, nullable=False, default=160.0)
    overtime_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_resin: Mapped[str | None] = mapped_column(String(50), nullable=True)
    last_color: Mapped[str | None] = mapped_column(String(50), nullable=True)
    specs: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)

    work_orders: Mapped[list[WorkOrder]] = relationship("WorkOrder", back_populates="machine")


class Supplier(Base):
    """Material supplier offering Standard or Express lead times, pricing, and MOQ multipliers."""

    __tablename__ = "suppliers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    tier: Mapped[SupplierTier] = mapped_column(
        SqlEnum(SupplierTier), nullable=False, default=SupplierTier.STANDARD
    )
    lead_time_days: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    price_multiplier: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    moq_multiplier: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)


class Mold(Base):
    """Injection mold tooling associated with a finished good."""

    __tablename__ = "molds"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    finished_good_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    cavity_count: Mapped[int] = mapped_column(Integer, nullable=False)
    cycle_time_sec: Mapped[float] = mapped_column(Float, nullable=False)
    setup_time_min: Mapped[float] = mapped_column(Float, nullable=False)
    required_tonnage: Mapped[int] = mapped_column(Integer, nullable=False)

    finished_good: Mapped[Item] = relationship("Item", back_populates="molds")


class SalesOrder(Base):
    """Customer demand record for finished goods."""

    __tablename__ = "sales_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_no: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    customer_name: Mapped[str] = mapped_column(String(150), nullable=False)
    item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("items.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    due_day: Mapped[int] = mapped_column(Integer, nullable=False)
    fulfilled_day: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[SalesOrderStatus] = mapped_column(
        SqlEnum(SalesOrderStatus), nullable=False, default=SalesOrderStatus.OPEN
    )

    item: Mapped[Item] = relationship("Item")


class PurchaseOrder(Base):
    """Procurement order for replenishing raw materials or packaging."""

    __tablename__ = "purchase_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    po_no: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("items.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    supplier_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("suppliers.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    lead_time_days: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    delivery_day: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total_cost: Mapped[float | None] = mapped_column(Float, nullable=True)
    status: Mapped[PurchaseOrderStatus] = mapped_column(
        SqlEnum(PurchaseOrderStatus), nullable=False, default=PurchaseOrderStatus.ORDERED
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    item: Mapped[Item] = relationship("Item")
    supplier: Mapped[Supplier | None] = relationship("Supplier")


class WorkOrder(Base):
    """Production work order assigning a semi-finished or finished good to a machine."""

    __tablename__ = "work_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    wo_no: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("items.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    machine_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("machines.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    mold_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("molds.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    planned_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    estimated_hours: Mapped[float] = mapped_column(Float, nullable=False)
    purging_setup_min: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    purging_note: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[WorkOrderStatus] = mapped_column(
        SqlEnum(WorkOrderStatus), nullable=False, default=WorkOrderStatus.PLANNED
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    item: Mapped[Item] = relationship("Item")
    machine: Mapped[Machine] = relationship("Machine", back_populates="work_orders")
    mold: Mapped[Mold] = relationship("Mold")


class StockMovement(Base):
    """Audit trail recording every stock addition or deduction."""

    __tablename__ = "stock_movements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("items.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    change_qty: Mapped[float] = mapped_column(Float, nullable=False)
    reason: Mapped[str] = mapped_column(String(50), nullable=False)
    reference_no: Mapped[str] = mapped_column(String(50), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    item: Mapped[Item] = relationship("Item")


class ExcelSubmission(Base):
    """Tracks dynamically generated Excel templates and their dual-layer grading results."""

    __tablename__ = "excel_submissions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    session_id: Mapped[str] = mapped_column(
        String(64), unique=True, index=True, nullable=False
    )
    filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[ExcelSubmissionStatus] = mapped_column(
        SqlEnum(ExcelSubmissionStatus),
        nullable=False,
        default=ExcelSubmissionStatus.GENERATED,
    )
    score: Mapped[float | None] = mapped_column(Float, nullable=True)
    passed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    expected_snapshot: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    feedback_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    graded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class SimulationState(Base):
    """Singleton state tracking the active sector, simulation day (1-5), and final scorecard."""

    __tablename__ = "simulation_state"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    active_sector: Mapped[str] = mapped_column(
        String(50), nullable=False, default="plastic_injection"
    )
    current_day: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    total_days: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    status: Mapped[SimulationStatus] = mapped_column(
        SqlEnum(SimulationStatus), nullable=False, default=SimulationStatus.RUNNING
    )
    extra_costs: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    downtime_hours: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    scorecard_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)


class CrisisEvent(Base):
    """Dynamic mid-week factory disruption triggered during day progression."""

    __tablename__ = "crisis_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    sector: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    trigger_day: Mapped[int] = mapped_column(Integer, nullable=False)
    code: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(String(1000), nullable=False)
    event_type: Mapped[CrisisEventType] = mapped_column(
        SqlEnum(CrisisEventType), nullable=False
    )
    status: Mapped[CrisisEventStatus] = mapped_column(
        SqlEnum(CrisisEventStatus), nullable=False, default=CrisisEventStatus.PENDING
    )
    payload_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    selected_action: Mapped[str | None] = mapped_column(String(255), nullable=True)
