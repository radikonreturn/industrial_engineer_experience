"""Pydantic v2 request and response schemas for the Mini-ERP REST API."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.models import (
    ExcelSubmissionStatus,
    ItemType,
    MachineStatus,
    PurchaseOrderStatus,
    SalesOrderStatus,
    WorkOrderStatus,
)


class ItemRead(BaseModel):
    """Serialized representation of an inventory item."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    type: ItemType
    unit: str
    current_stock: float
    safety_stock: float
    unit_cost: float
    specs: dict[str, Any] | None = None
    is_critical: bool = False


class MoldRead(BaseModel):
    """Serialized representation of a mold."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    finished_good_id: int
    cavity_count: int
    cycle_time_sec: float
    setup_time_min: float
    required_tonnage: int


class BomComponentRead(BaseModel):
    """Single BOM line item with resolved component details."""

    id: int
    component_item_id: int
    component_code: str
    component_name: str
    component_type: ItemType
    component_unit: str
    component_current_stock: float
    component_safety_stock: float
    quantity_per_unit: float
    scrap_rate: float
    gross_quantity_per_unit: float


class BomFinishedGoodRead(BaseModel):
    """Finished good paired with its mold(s) and BOM lines."""

    item: ItemRead
    mold: MoldRead | None
    components: list[BomComponentRead]


class MachineRead(BaseModel):
    """Machine details enriched with weekly allocated hours and utilization percentage."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    status: MachineStatus
    weekly_capacity_hours: float
    specs: dict[str, Any]
    allocated_hours: float
    available_hours: float
    utilization_pct: float
    active_work_orders_count: int


class SalesOrderRead(BaseModel):
    """Serialized customer sales order with finished good stock snapshot."""

    id: int
    order_no: str
    customer_name: str
    item_id: int
    item_code: str
    item_name: str
    item_unit: str
    available_stock: float
    quantity: int
    due_day: int
    status: SalesOrderStatus


class PurchaseOrderCreate(BaseModel):
    """Request payload for creating a purchase order."""

    item_id: int
    quantity: float = Field(..., gt=0, description="Quantity to order (must be positive).")
    lead_time_days: int = Field(default=2, ge=1, le=30, description="Supplier lead time in days.")


class PurchaseOrderRead(BaseModel):
    """Serialized purchase order with item metadata."""

    id: int
    po_no: str
    item_id: int
    item_code: str
    item_name: str
    item_unit: str
    item_unit_cost: float
    quantity: float
    lead_time_days: int
    status: PurchaseOrderStatus
    created_at: datetime


class WorkOrderCreate(BaseModel):
    """Request payload for creating a production work order."""

    item_id: int
    machine_id: int
    mold_id: int | None = None
    planned_qty: int = Field(..., gt=0, description="Planned production quantity in units.")


class WorkOrderStatusUpdate(BaseModel):
    """Request payload for transitioning work order status."""

    status: WorkOrderStatus


class WorkOrderRead(BaseModel):
    """Serialized work order with item, machine, and mold metadata."""

    id: int
    wo_no: str
    item_id: int
    item_code: str
    item_name: str
    machine_id: int
    machine_code: str
    machine_name: str
    mold_id: int
    mold_code: str
    mold_name: str
    mold_required_tonnage: int
    planned_qty: int
    estimated_hours: float
    status: WorkOrderStatus
    created_at: datetime


class StockMovementRead(BaseModel):
    """Serialized audit trail record for stock changes."""

    id: int
    item_id: int
    item_code: str
    item_name: str
    item_unit: str
    change_qty: float
    reason: str
    reference_no: str
    created_at: datetime


class DashboardRead(BaseModel):
    """Aggregated KPIs and operational overview for the main dashboard."""

    open_orders_count: int
    fulfilled_orders_count: int
    critical_stock_count: int
    avg_machine_utilization_pct: float
    completed_work_orders_count: int
    active_work_orders_count: int
    sales_orders: list[SalesOrderRead]
    recent_stock_movements: list[StockMovementRead]


class SandboxResetResponse(BaseModel):
    """Response payload for sandbox reset endpoint."""

    message: str
    scenario: str


class ExcelCellGrade(BaseModel):
    """Cell-by-cell diagnostic entry returned by the dual-layer grader."""

    sheet: str
    cell: str
    field: str
    entity_code: str
    formula: str | None = None
    student_value: Any = None
    expected_value: Any = None
    value_type: str = "number"
    status: str  # PASS, HARDCODED, WRONG_VALUE, FAIL, MISSING, UNCACHED
    points_earned: float
    points_possible: float
    feedback: str


class ExcelGradeSummary(BaseModel):
    """Aggregated counts across all evaluated cells."""

    total_cells: int
    pass_count: int
    hardcoded_count: int
    wrong_value_count: int
    fail_count: int
    missing_count: int
    uncached_count: int


class ExcelGradeResponse(BaseModel):
    """Detailed grading result returned after uploading a student workbook."""

    id: int
    session_id: str
    filename: str
    score: float
    passed: bool
    passing_threshold: float = 80.0
    global_warning: str | None = None
    summary: ExcelGradeSummary
    cells: list[ExcelCellGrade]
    graded_at: datetime


class ExcelSubmissionListItem(BaseModel):
    """Compact record for past graded Excel submissions history."""

    id: int
    session_id: str
    filename: str | None = None
    status: ExcelSubmissionStatus
    score: float | None = None
    passed: bool
    created_at: datetime
    graded_at: datetime | None = None
    summary: ExcelGradeSummary | None = None
    global_warning: str | None = None
    cells: list[ExcelCellGrade] | None = None
