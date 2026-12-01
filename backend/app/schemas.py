"""Pydantic v2 request and response schemas for the Mini-ERP REST API."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.models import (
    CrisisEventStatus,
    CrisisEventType,
    ExcelSubmissionStatus,
    ItemType,
    MachineStatus,
    MachineType,
    PurchaseOrderStatus,
    SalesOrderStatus,
    SimulationStatus,
    SupplierTier,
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
    """Single BOM line item with resolved component details and optional nested sub-BOM."""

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
    sub_components: list[BomComponentRead] = []


class BomFinishedGoodRead(BaseModel):
    """Finished or semi-finished good paired with its mold/fixture and BOM lines."""

    item: ItemRead
    mold: MoldRead | None
    components: list[BomComponentRead]


class MachineOvertimeUpdate(BaseModel):
    """Request payload for toggling machine 3rd shift / overtime capacity."""

    overtime_enabled: bool


class MachineRead(BaseModel):
    """Machine details enriched with capacity, overtime, resin/color sequence, and utilization."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    machine_type: MachineType
    status: MachineStatus
    base_capacity_hours: float
    weekly_capacity_hours: float
    overtime_enabled: bool
    overtime_bonus_hours: float = 80.0
    effective_hourly_cost: float = 0.0
    last_resin: str | None = None
    last_color: str | None = None
    specs: dict[str, Any]
    allocated_hours: float
    available_hours: float
    utilization_pct: float
    active_work_orders_count: int


class SupplierRead(BaseModel):
    """Serialized supplier tier definition."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    tier: SupplierTier
    lead_time_days: int
    price_multiplier: float
    moq_multiplier: float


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
    fulfilled_day: int | None = None
    status: SalesOrderStatus


class PurchaseOrderCreate(BaseModel):
    """Request payload for creating a purchase order with supplier & MOQ validation."""

    item_id: int
    supplier_id: int | None = None
    quantity: float = Field(..., gt=0, description="Quantity to order (must meet supplier MOQ).")
    lead_time_days: int | None = Field(default=None, ge=1, le=30)


class PurchaseOrderRead(BaseModel):
    """Serialized purchase order with item and supplier metadata."""

    id: int
    po_no: str
    item_id: int
    item_code: str
    item_name: str
    item_unit: str
    item_unit_cost: float
    supplier_id: int | None = None
    supplier_code: str | None = None
    supplier_name: str | None = None
    supplier_tier: SupplierTier | None = None
    quantity: float
    lead_time_days: int
    delivery_day: int | None = None
    total_cost: float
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
    """Serialized work order with item, machine, mold, and sequence purging metadata."""

    id: int
    wo_no: str
    item_id: int
    item_code: str
    item_name: str
    item_type: ItemType
    machine_id: int
    machine_code: str
    machine_name: str
    machine_type: MachineType
    mold_id: int
    mold_code: str
    mold_name: str
    mold_required_tonnage: int
    planned_qty: int
    estimated_hours: float
    purging_setup_min: float = 0.0
    purging_note: str | None = None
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


class SandboxResetRequest(BaseModel):
    """Optional request payload to reset the sandbox into a specific sector."""

    sector: str | None = None


class SectorSwitchRequest(BaseModel):
    """Request payload for switching the active factory sector."""

    sector: str


class SectorInfo(BaseModel):
    """Metadata describing an available playable factory sector."""

    key: str
    name: str
    short_label: str
    mission_summary: str


class CrisisOption(BaseModel):
    """Single actionable response option presented to the student for a crisis."""

    key: str
    label: str
    description: str
    cost_impact_tl: float = 0.0
    capacity_note: str = ""


class CrisisEventRead(BaseModel):
    """Serialized crisis event including structured student resolution options."""

    id: int
    sector: str
    trigger_day: int
    code: str
    title: str
    description: str
    event_type: CrisisEventType
    status: CrisisEventStatus
    payload_json: dict[str, Any]
    selected_action: str | None = None
    options: list[CrisisOption] = []


class CrisisResolveRequest(BaseModel):
    """Request payload selecting a student action for an active crisis."""

    action_key: str


class OeeBreakdown(BaseModel):
    """Components of Overall Equipment Effectiveness (OEE)."""

    availability_pct: float
    performance_pct: float
    quality_pct: float
    oee_pct: float
    planned_capacity_hours: float
    downtime_hours: float
    completed_production_hours: float
    required_production_hours: float


class CostBreakdown(BaseModel):
    """Weekly financial cost breakdown in Turkish Lira (TL)."""

    material_consumption_cost: float
    machine_operating_cost: float
    crisis_extra_cost: float
    late_delivery_penalty: float
    total_cost: float


class OrderOtdItem(BaseModel):
    """Per-order delivery audit line for the Factory Scorecard."""

    order_no: str
    customer_name: str
    item_code: str
    quantity: int
    due_day: int
    fulfilled_day: int | None = None
    status: str
    on_time: bool


class FactoryScorecard(BaseModel):
    """Comprehensive end-of-week Industrial Engineering Factory Scorecard."""

    sector_key: str
    sector_name: str
    otd_pct: float
    on_time_orders: int
    total_orders: int
    oee: OeeBreakdown
    costs: CostBreakdown
    erp_score: float
    excel_score: float | None = None
    final_score: float
    grade: str
    passed: bool
    excel_note: str | None = None
    critical_raw_materials_remaining: int
    orders_audit: list[OrderOtdItem]
    crises_handled: int
    total_crises: int


class SimulationStateRead(BaseModel):
    """Full live simulation state returned to the ERP shell and Scorecard view."""

    active_sector: str
    sector_name: str
    sector_short_label: str
    mission_summary: str
    available_sectors: list[SectorInfo]
    current_day: int
    max_days: int = 5
    status: SimulationStatus
    extra_costs: float
    downtime_hours: float
    active_crises: list[CrisisEventRead]
    all_crises: list[CrisisEventRead]
    scorecard: FactoryScorecard | None = None
    live_preview: FactoryScorecard | None = None
