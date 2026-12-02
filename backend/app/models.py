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
    SPARE_PART = "SPARE_PART"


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
    BREAKDOWN = "BREAKDOWN"


class MachineCriticality(str, enum.Enum):
    """Equipment criticality ranking for maintenance prioritization."""

    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class InspectionType(str, enum.Enum):
    """Quality inspection stage."""

    INCOMING = "INCOMING"
    IN_PROCESS = "IN_PROCESS"
    FINAL = "FINAL"


class InspectionStatus(str, enum.Enum):
    """Inspection decision outcome."""

    PENDING = "PENDING"
    PASSED = "PASSED"
    FAILED = "FAILED"
    PARTIAL = "PARTIAL"


class NcrSeverity(str, enum.Enum):
    """Non-conformance report severity level."""

    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class NcrDisposition(str, enum.Enum):
    """Disposition decision for non-conforming stock."""

    QUARANTINE = "QUARANTINE"
    REWORK = "REWORK"
    SCRAP = "SCRAP"
    RETURN_TO_SUPPLIER = "RETURN_TO_SUPPLIER"
    USE_AS_IS = "USE_AS_IS"


class NcrStatus(str, enum.Enum):
    """Lifecycle status of an NCR."""

    OPEN = "OPEN"
    IN_REVIEW = "IN_REVIEW"
    CLOSED = "CLOSED"


class MaintenanceType(str, enum.Enum):
    """Plant maintenance order classification."""

    PREVENTIVE = "PREVENTIVE"
    CORRECTIVE = "CORRECTIVE"
    BREAKDOWN = "BREAKDOWN"


class MaintenancePriority(str, enum.Enum):
    """Maintenance urgency tier."""

    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class MaintenanceStatus(str, enum.Enum):
    """Lifecycle status of a maintenance work order."""

    REQUESTED = "REQUESTED"
    PLANNED = "PLANNED"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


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
    QUALITY_EVENT = "QUALITY_EVENT"
    MAINTENANCE_EVENT = "MAINTENANCE_EVENT"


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
    pending_qc_stock: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    quarantine_stock: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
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
    manufacturer: Mapped[str | None] = mapped_column(String(120), nullable=True)
    model_no: Mapped[str | None] = mapped_column(String(100), nullable=True)
    installation_date: Mapped[str | None] = mapped_column(String(30), nullable=True)
    criticality: Mapped[MachineCriticality] = mapped_column(
        SqlEnum(MachineCriticality), nullable=False, default=MachineCriticality.MEDIUM
    )
    operating_hours_total: Mapped[float] = mapped_column(Float, nullable=False, default=4000.0)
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
    good_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    scrap_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rework_qty: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_rework: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    qc_status: Mapped[str] = mapped_column(String(30), nullable=False, default="NONE")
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


# ==============================================================================
# QUALITY MANAGEMENT (QM) MODELS
# ==============================================================================


class QualityInspectionPlan(Base):
    """Product- and stage-specific inspection plan with measurable tolerances."""

    __tablename__ = "quality_inspection_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    inspection_type: Mapped[InspectionType] = mapped_column(
        SqlEnum(InspectionType), nullable=False, index=True
    )
    operation_name: Mapped[str] = mapped_column(String(150), nullable=False)
    sample_size: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    frequency_note: Mapped[str] = mapped_column(String(150), nullable=False, default="Her parti")
    parameters_json: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, nullable=False, default=list
    )

    item: Mapped[Item] = relationship("Item")


class QualityInspection(Base):
    """Incoming, in-process, or final quality inspection record with measurements."""

    __tablename__ = "quality_inspections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    inspection_no: Mapped[str] = mapped_column(
        String(50), unique=True, nullable=False, index=True
    )
    inspection_type: Mapped[InspectionType] = mapped_column(
        SqlEnum(InspectionType), nullable=False, index=True
    )
    status: Mapped[InspectionStatus] = mapped_column(
        SqlEnum(InspectionStatus), nullable=False, default=InspectionStatus.PENDING, index=True
    )
    item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("items.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    plan_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("quality_inspection_plans.id", ondelete="SET NULL"), nullable=True
    )
    work_order_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("work_orders.id", ondelete="SET NULL"), nullable=True, index=True
    )
    purchase_order_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("purchase_orders.id", ondelete="SET NULL"), nullable=True, index=True
    )
    machine_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("machines.id", ondelete="SET NULL"), nullable=True, index=True
    )
    supplier_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("suppliers.id", ondelete="SET NULL"), nullable=True, index=True
    )
    lot_qty: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    sample_size: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    inspected_qty: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    approved_qty: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    rejected_qty: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    defect_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    measurements_json: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, nullable=False, default=list
    )
    inspector_name: Mapped[str] = mapped_column(String(100), nullable=False, default="Kalite Mühendisi")
    notes: Mapped[str | None] = mapped_column(String(500), nullable=True)
    inspection_day: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    item: Mapped[Item] = relationship("Item")
    plan: Mapped[QualityInspectionPlan | None] = relationship("QualityInspectionPlan")
    work_order: Mapped[WorkOrder | None] = relationship("WorkOrder")
    purchase_order: Mapped[PurchaseOrder | None] = relationship("PurchaseOrder")
    machine: Mapped[Machine | None] = relationship("Machine")
    supplier: Mapped[Supplier | None] = relationship("Supplier")


class NonConformanceReport(Base):
    """NCR with disposition, 5 Why root cause analysis, and CAPA tracking."""

    __tablename__ = "non_conformance_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    ncr_no: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    inspection_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("quality_inspections.id", ondelete="SET NULL"), nullable=True, index=True
    )
    item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("items.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    work_order_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("work_orders.id", ondelete="SET NULL"), nullable=True
    )
    machine_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("machines.id", ondelete="SET NULL"), nullable=True, index=True
    )
    supplier_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("suppliers.id", ondelete="SET NULL"), nullable=True, index=True
    )
    rework_work_order_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("work_orders.id", ondelete="SET NULL"), nullable=True
    )
    defect_category: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    severity: Mapped[NcrSeverity] = mapped_column(
        SqlEnum(NcrSeverity), nullable=False, default=NcrSeverity.MEDIUM
    )
    qty_affected: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    disposition: Mapped[NcrDisposition] = mapped_column(
        SqlEnum(NcrDisposition), nullable=False, default=NcrDisposition.QUARANTINE
    )
    status: Mapped[NcrStatus] = mapped_column(
        SqlEnum(NcrStatus), nullable=False, default=NcrStatus.OPEN, index=True
    )
    description: Mapped[str] = mapped_column(String(600), nullable=False, default="")
    five_why_json: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    capa_action: Mapped[str | None] = mapped_column(String(600), nullable=True)
    capa_owner: Mapped[str | None] = mapped_column(String(100), nullable=True)
    capa_status: Mapped[str] = mapped_column(String(30), nullable=False, default="OPEN")
    created_day: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    item: Mapped[Item] = relationship("Item")
    machine: Mapped[Machine | None] = relationship("Machine")
    supplier: Mapped[Supplier | None] = relationship("Supplier")


# ==============================================================================
# PLANT MAINTENANCE (PM) MODELS
# ==============================================================================


class MaintenanceSchedule(Base):
    """Preventive maintenance schedule tied to an existing machine."""

    __tablename__ = "maintenance_schedules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    machine_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("machines.id", ondelete="CASCADE"), nullable=False, index=True
    )
    task_name: Mapped[str] = mapped_column(String(200), nullable=False)
    interval_days: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    next_due_day: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    estimated_duration_hours: Mapped[float] = mapped_column(Float, nullable=False, default=6.0)
    estimated_cost: Mapped[float] = mapped_column(Float, nullable=False, default=2500.0)
    spare_part_item_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("items.id", ondelete="SET NULL"), nullable=True
    )
    spare_part_qty: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    machine: Mapped[Machine] = relationship("Machine")
    spare_part: Mapped[Item | None] = relationship("Item")


class MaintenanceWorkOrder(Base):
    """Preventive, corrective, or breakdown maintenance work order."""

    __tablename__ = "maintenance_work_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    mwo_no: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    machine_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("machines.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    schedule_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("maintenance_schedules.id", ondelete="SET NULL"), nullable=True
    )
    maintenance_type: Mapped[MaintenanceType] = mapped_column(
        SqlEnum(MaintenanceType), nullable=False, index=True
    )
    priority: Mapped[MaintenancePriority] = mapped_column(
        SqlEnum(MaintenancePriority), nullable=False, default=MaintenancePriority.MEDIUM
    )
    status: Mapped[MaintenanceStatus] = mapped_column(
        SqlEnum(MaintenanceStatus), nullable=False, default=MaintenanceStatus.PLANNED, index=True
    )
    description: Mapped[str] = mapped_column(String(600), nullable=False)
    planned_start_day: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    planned_end_day: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    actual_start_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    actual_end_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    downtime_hours: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    capacity_deducted_hours: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    labor_hours: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    labor_rate: Mapped[float] = mapped_column(Float, nullable=False, default=350.0)
    spare_parts_json: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, nullable=False, default=list
    )
    maintenance_cost: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    assigned_technician: Mapped[str] = mapped_column(
        String(100), nullable=False, default="Bakım Ekibi #1"
    )
    created_day: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    machine: Mapped[Machine] = relationship("Machine")
    schedule: Mapped[MaintenanceSchedule | None] = relationship("MaintenanceSchedule")
