"""Core industrial engineering business logic, validations, purging, MOQ, and MRP operations."""

from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models import (
    BomItem,
    InspectionStatus,
    InspectionType,
    Item,
    ItemType,
    Machine,
    MachineStatus,
    MachineType,
    Mold,
    NonConformanceReport,
    NcrDisposition,
    NcrSeverity,
    NcrStatus,
    PurchaseOrder,
    PurchaseOrderStatus,
    QualityInspection,
    QualityInspectionPlan,
    SalesOrder,
    SalesOrderStatus,
    SimulationState,
    StockMovement,
    Supplier,
    WorkOrder,
    WorkOrderStatus,
    utc_now,
)
from app.schemas import (
    BomComponentRead,
    BomFinishedGoodRead,
    DashboardRead,
    ItemRead,
    MachineRead,
    MoldRead,
    PurchaseOrderCreate,
    PurchaseOrderRead,
    SalesOrderRead,
    StockMovementRead,
    SupplierRead,
    WorkOrderCreate,
    WorkOrderRead,
)
from sectors import DEFAULT_SECTOR, get_sector_definition

COLOR_TR = {
    "BLACK": "Siyah",
    "WHITE": "Beyaz",
    "GRAY": "Gri",
    "NATURAL": "Natürel",
}


def calculate_estimated_hours(
    planned_qty: int, mold: Mold, purging_setup_min: float = 0.0
) -> float:
    """Compute production + base setup + sequence purging hours rounded to 2 decimal places."""
    production_hours = ((planned_qty / mold.cavity_count) * mold.cycle_time_sec) / 3600.0
    setup_hours = (mold.setup_time_min + purging_setup_min) / 60.0
    return round(production_hours + setup_hours, 2)


def calculate_purging_setup(
    prev_resin: str | None,
    prev_color: str | None,
    new_resin: str | None,
    new_color: str | None,
) -> tuple[float, str | None]:
    """
    Compute sequence-dependent purging setup minutes when switching resin or color on a press.

    Rules:
    - First job on machine (no previous resin/color): 0 min
    - Same resin & same color: 0 min
    - Dark (BLACK) -> Light (WHITE): +90 min
    - Different resin family (e.g., PA6 <-> PP): +60 min
    - Other color switch (e.g., WHITE -> BLACK): +20 min
    """
    if not prev_resin and not prev_color:
        return 0.0, None
    if prev_resin == new_resin and prev_color == new_color:
        return 0.0, None

    if prev_color == "BLACK" and new_color == "WHITE":
        return 90.0, "Siyah -> Beyaz geçişi: +90 dk temizlik (purging) süresi eklendi."

    if prev_resin and new_resin and prev_resin != new_resin:
        return (
            60.0,
            f"Hammadde değişimi ({prev_resin} -> {new_resin}): +60 dk temizlik süresi eklendi.",
        )

    if prev_color and new_color and prev_color != new_color:
        p_tr = COLOR_TR.get(prev_color, prev_color)
        n_tr = COLOR_TR.get(new_color, new_color)
        return 20.0, f"Renk değişimi ({p_tr} -> {n_tr}): +20 dk temizlik süresi eklendi."

    return 0.0, None


def _get_overtime_bonus_hours(db: Session) -> float:
    sim = db.scalars(select(SimulationState).limit(1)).first()
    sector_key = sim.active_sector if sim else DEFAULT_SECTOR
    sector_def = get_sector_definition(sector_key)
    return float(sector_def.get("overtime_bonus_hours", 80.0))


def serialize_item(item: Item) -> ItemRead:
    """Convert an Item ORM entity to its API schema with critical stock flag."""
    return ItemRead(
        id=item.id,
        code=item.code,
        name=item.name,
        type=item.type,
        unit=item.unit,
        current_stock=round(item.current_stock, 4),
        pending_qc_stock=round(item.pending_qc_stock, 4),
        quarantine_stock=round(item.quarantine_stock, 4),
        safety_stock=round(item.safety_stock, 4),
        unit_cost=item.unit_cost,
        specs=item.specs,
        is_critical=item.current_stock < item.safety_stock,
    )


def serialize_sales_order(so: SalesOrder) -> SalesOrderRead:
    """Convert a SalesOrder ORM entity to its API schema."""
    return SalesOrderRead(
        id=so.id,
        order_no=so.order_no,
        customer_name=so.customer_name,
        item_id=so.item_id,
        item_code=so.item.code,
        item_name=so.item.name,
        item_unit=so.item.unit,
        available_stock=round(so.item.current_stock, 4),
        quantity=so.quantity,
        due_day=so.due_day,
        fulfilled_day=so.fulfilled_day,
        status=so.status,
    )


def serialize_purchase_order(po: PurchaseOrder) -> PurchaseOrderRead:
    """Convert a PurchaseOrder ORM entity to its API schema."""
    computed_total = (
        po.total_cost
        if po.total_cost is not None
        else round(po.quantity * po.item.unit_cost, 2)
    )
    return PurchaseOrderRead(
        id=po.id,
        po_no=po.po_no,
        item_id=po.item_id,
        item_code=po.item.code,
        item_name=po.item.name,
        item_unit=po.item.unit,
        item_unit_cost=po.item.unit_cost,
        supplier_id=po.supplier_id,
        supplier_code=po.supplier.code if po.supplier else None,
        supplier_name=po.supplier.name if po.supplier else None,
        supplier_tier=po.supplier.tier if po.supplier else None,
        quantity=round(po.quantity, 4),
        lead_time_days=po.lead_time_days,
        delivery_day=po.delivery_day,
        total_cost=round(computed_total, 2),
        status=po.status,
        created_at=po.created_at,
    )


def serialize_work_order(wo: WorkOrder) -> WorkOrderRead:
    """Convert a WorkOrder ORM entity to its API schema."""
    return WorkOrderRead(
        id=wo.id,
        wo_no=wo.wo_no,
        item_id=wo.item_id,
        item_code=wo.item.code,
        item_name=wo.item.name,
        item_type=wo.item.type,
        machine_id=wo.machine_id,
        machine_code=wo.machine.code,
        machine_name=wo.machine.name,
        machine_type=wo.machine.machine_type,
        mold_id=wo.mold_id,
        mold_code=wo.mold.code,
        mold_name=wo.mold.name,
        mold_required_tonnage=wo.mold.required_tonnage,
        planned_qty=wo.planned_qty,
        good_qty=wo.good_qty,
        scrap_qty=wo.scrap_qty,
        rework_qty=wo.rework_qty,
        is_rework=wo.is_rework,
        qc_status=wo.qc_status,
        estimated_hours=wo.estimated_hours,
        purging_setup_min=round(wo.purging_setup_min, 1),
        purging_note=wo.purging_note,
        status=wo.status,
        created_at=wo.created_at,
    )


def serialize_stock_movement(sm: StockMovement) -> StockMovementRead:
    """Convert a StockMovement ORM entity to its API schema."""
    return StockMovementRead(
        id=sm.id,
        item_id=sm.item_id,
        item_code=sm.item.code,
        item_name=sm.item.name,
        item_unit=sm.item.unit,
        change_qty=round(sm.change_qty, 4),
        reason=sm.reason,
        reference_no=sm.reference_no,
        created_at=sm.created_at,
    )


def get_machine_allocated_hours(db: Session, machine_id: int) -> tuple[float, int]:
    """Return total allocated hours and count of active (non-completed) work orders."""
    stmt = select(
        func.coalesce(func.sum(WorkOrder.estimated_hours), 0.0),
        func.count(WorkOrder.id),
    ).where(
        WorkOrder.machine_id == machine_id,
        WorkOrder.status.in_([WorkOrderStatus.PLANNED, WorkOrderStatus.IN_PROGRESS]),
    )
    allocated_hours, active_count = db.execute(stmt).one()
    return round(float(allocated_hours), 2), int(active_count)


def _serialize_machine(db: Session, machine: Machine, overtime_bonus: float) -> MachineRead:
    allocated, active_count = get_machine_allocated_hours(db, machine.id)
    available = round(max(machine.weekly_capacity_hours - allocated, 0.0), 2)
    utilization = (
        round((allocated / machine.weekly_capacity_hours) * 100.0, 1)
        if machine.weekly_capacity_hours > 0
        else 0.0
    )
    base_hourly = float(machine.specs.get("hourly_cost", 400))
    effective_hourly = round(base_hourly * (1.5 if machine.overtime_enabled else 1.0), 2)
    return MachineRead(
        id=machine.id,
        code=machine.code,
        name=machine.name,
        machine_type=machine.machine_type,
        status=machine.status,
        base_capacity_hours=machine.base_capacity_hours,
        weekly_capacity_hours=machine.weekly_capacity_hours,
        overtime_enabled=machine.overtime_enabled,
        overtime_bonus_hours=overtime_bonus,
        effective_hourly_cost=effective_hourly,
        last_resin=machine.last_resin,
        last_color=machine.last_color,
        manufacturer=machine.manufacturer,
        model_no=machine.model_no,
        installation_date=machine.installation_date,
        criticality=machine.criticality,
        operating_hours_total=machine.operating_hours_total,
        specs=machine.specs,
        allocated_hours=allocated,
        available_hours=available,
        utilization_pct=utilization,
        active_work_orders_count=active_count,
    )


def list_machines_with_utilization(db: Session) -> list[MachineRead]:
    """Fetch all machines with horizon capacity utilization and overtime details."""
    machines = db.scalars(select(Machine).order_by(Machine.code)).all()
    overtime_bonus = _get_overtime_bonus_hours(db)
    return [_serialize_machine(db, m, overtime_bonus) for m in machines]


def toggle_machine_overtime(
    db: Session, machine_id: int, overtime_enabled: bool
) -> MachineRead:
    """Enable or disable 3rd shift / overtime on a machine (+80h over 2 weeks at 1.5x cost)."""
    machine = db.get(Machine, machine_id)
    if machine is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Makine bulunamadı.",
        )

    overtime_bonus = _get_overtime_bonus_hours(db)

    if machine.overtime_enabled == overtime_enabled:
        return _serialize_machine(db, machine, overtime_bonus)

    if overtime_enabled:
        machine.overtime_enabled = True
        machine.weekly_capacity_hours = round(
            machine.weekly_capacity_hours + overtime_bonus, 2
        )
    else:
        allocated, _ = get_machine_allocated_hours(db, machine.id)
        new_cap = max(0.0, round(machine.weekly_capacity_hours - overtime_bonus, 2))
        if allocated > new_cap:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"{machine.code} üzerinde {allocated:.2f} saat aktif iş emri bulunduğu için "
                    f"fazla mesai kapatılamaz (Normal kapasite: {new_cap:.2f} saat)."
                ),
            )
        machine.overtime_enabled = False
        machine.weekly_capacity_hours = new_cap

    db.commit()
    db.refresh(machine)
    return _serialize_machine(db, machine, overtime_bonus)


def list_suppliers(db: Session) -> list[SupplierRead]:
    """Return all registered suppliers ordered by tier."""
    suppliers = db.scalars(select(Supplier).order_by(Supplier.id)).all()
    return [SupplierRead.model_validate(s) for s in suppliers]


def list_boms_with_molds(db: Session) -> list[BomFinishedGoodRead]:
    """Return all finished and semi-finished goods with nested multi-level BOMs and molds."""
    stmt = (
        select(Item)
        .where(Item.type.in_([ItemType.FINISHED_GOOD, ItemType.SEMI_FINISHED]))
        .options(
            joinedload(Item.molds),
            joinedload(Item.bom_components).joinedload(BomItem.component_item),
        )
        .order_by(Item.code)
    )
    producible_items = db.scalars(stmt).unique().all()

    # Pre-index BOM lines by parent_item_id for 2-level nested BOM rendering
    bom_map: dict[int, list[BomItem]] = {
        item.id: sorted(item.bom_components, key=lambda b: b.component_item.code)
        for item in producible_items
    }

    def _serialize_bom_line(bom: BomItem, depth: int = 0) -> BomComponentRead:
        sub_lines: list[BomComponentRead] = []
        if depth < 2 and bom.component_item.type == ItemType.SEMI_FINISHED:
            sub_lines = [
                _serialize_bom_line(child, depth + 1)
                for child in bom_map.get(bom.component_item_id, [])
            ]
        return BomComponentRead(
            id=bom.id,
            component_item_id=bom.component_item_id,
            component_code=bom.component_item.code,
            component_name=bom.component_item.name,
            component_type=bom.component_item.type,
            component_unit=bom.component_item.unit,
            component_current_stock=round(bom.component_item.current_stock, 4),
            component_safety_stock=round(bom.component_item.safety_stock, 4),
            quantity_per_unit=bom.quantity_per_unit,
            scrap_rate=bom.scrap_rate,
            gross_quantity_per_unit=round(
                bom.quantity_per_unit * (1.0 + bom.scrap_rate), 6
            ),
            sub_components=sub_lines,
        )

    # Order Finished Goods first (assembled first, then direct), then Semi-Finished Goods
    ordered_items = sorted(
        producible_items,
        key=lambda i: (
            0 if i.type == ItemType.FINISHED_GOOD else 1,
            0 if (i.specs or {}).get("assembly_required") else 1,
            i.code,
        ),
    )

    response: list[BomFinishedGoodRead] = []
    for prod in ordered_items:
        mold_read = MoldRead.model_validate(prod.molds[0]) if prod.molds else None
        components = [_serialize_bom_line(b) for b in bom_map.get(prod.id, [])]
        response.append(
            BomFinishedGoodRead(
                item=serialize_item(prod),
                mold=mold_read,
                components=components,
            )
        )
    return response


def get_dashboard_summary(db: Session) -> DashboardRead:
    """Compute top-level dashboard KPIs, sales orders, and recent stock audit trail."""
    sales_orders = db.scalars(
        select(SalesOrder)
        .options(joinedload(SalesOrder.item))
        .order_by(SalesOrder.due_day, SalesOrder.order_no)
    ).all()

    open_orders_count = sum(1 for so in sales_orders if so.status != SalesOrderStatus.FULFILLED)
    fulfilled_orders_count = sum(1 for so in sales_orders if so.status == SalesOrderStatus.FULFILLED)

    items = db.scalars(select(Item)).all()
    critical_stock_count = sum(1 for item in items if item.current_stock < item.safety_stock)

    machines = list_machines_with_utilization(db)
    avg_utilization = (
        round(sum(m.utilization_pct for m in machines) / len(machines), 1)
        if machines
        else 0.0
    )

    completed_wo_count = (
        db.scalar(
            select(func.count(WorkOrder.id)).where(WorkOrder.status == WorkOrderStatus.COMPLETED)
        )
        or 0
    )
    active_wo_count = (
        db.scalar(
            select(func.count(WorkOrder.id)).where(
                WorkOrder.status.in_([WorkOrderStatus.PLANNED, WorkOrderStatus.IN_PROGRESS])
            )
        )
        or 0
    )

    recent_movements = db.scalars(
        select(StockMovement)
        .options(joinedload(StockMovement.item))
        .order_by(StockMovement.created_at.desc(), StockMovement.id.desc())
        .limit(15)
    ).all()

    return DashboardRead(
        open_orders_count=open_orders_count,
        fulfilled_orders_count=fulfilled_orders_count,
        critical_stock_count=critical_stock_count,
        avg_machine_utilization_pct=avg_utilization,
        completed_work_orders_count=int(completed_wo_count),
        active_work_orders_count=int(active_wo_count),
        sales_orders=[serialize_sales_order(so) for so in sales_orders],
        recent_stock_movements=[serialize_stock_movement(sm) for sm in recent_movements],
    )


def _generate_next_code(db: Session, model_cls, column, prefix: str, start: int = 101) -> str:
    """Generate sequential human-readable document numbers (e.g., IE-101, SAT-101)."""
    count = db.scalar(select(func.count(model_cls.id))) or 0
    candidate_num = start + int(count)
    while True:
        candidate = f"{prefix}-{candidate_num}"
        exists = db.scalar(select(model_cls.id).where(column == candidate))
        if exists is None:
            return candidate
        candidate_num += 1


def create_purchase_order(db: Session, payload: PurchaseOrderCreate) -> PurchaseOrderRead:
    """Create a purchase order with supplier tier, MOQ validation, delivery day, and pricing."""
    item = db.get(Item, payload.item_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Seçilen malzeme sistemde bulunamadı.",
        )

    if item.type not in (ItemType.RAW_MATERIAL, ItemType.PACKAGING, ItemType.SPARE_PART):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Satın alma yalnızca hammadde, ambalaj veya yedek parça için açılabilir. "
                f"{item.code} satın alma kalemi değildir."
            ),
        )

    # Resolve supplier (require supplier_id when suppliers exist in DB)
    supplier: Supplier | None = None
    if payload.supplier_id is not None:
        supplier = db.get(Supplier, payload.supplier_id)
        if supplier is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Seçilen tedarikçi sistemde bulunamadı.",
            )
    else:
        default_supplier = db.scalars(select(Supplier).order_by(Supplier.id)).first()
        if default_supplier is not None:
            supplier = default_supplier

    # MOQ validation
    base_moq = float((item.specs or {}).get("moq", 0.0))
    moq_multiplier = supplier.moq_multiplier if supplier else 1.0
    effective_moq = round(base_moq * moq_multiplier, 2)
    if effective_moq > 0 and payload.quantity + 1e-9 < effective_moq:
        sup_label = supplier.name if supplier else "Standart Tedarikçi"
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Minimum Sipariş Miktarı (MOQ) hatası: {item.code} ({item.name}) için "
                f"{sup_label} ile en az {effective_moq:g} {item.unit} sipariş verilmelidir "
                f"(Girilen: {payload.quantity:g} {item.unit})."
            ),
        )

    sim = db.scalars(select(SimulationState).limit(1)).first()
    current_day = sim.current_day if sim else 1

    lead_time = (
        supplier.lead_time_days
        if supplier is not None
        else (payload.lead_time_days or 2)
    )
    price_mult = supplier.price_multiplier if supplier is not None else 1.0
    delivery_day = current_day + lead_time
    total_cost = round(payload.quantity * item.unit_cost * price_mult, 2)

    po_no = _generate_next_code(db, PurchaseOrder, PurchaseOrder.po_no, "SAT", start=101)
    po = PurchaseOrder(
        po_no=po_no,
        item_id=item.id,
        supplier_id=supplier.id if supplier else None,
        quantity=round(payload.quantity, 4),
        lead_time_days=lead_time,
        delivery_day=delivery_day,
        total_cost=total_cost,
        status=PurchaseOrderStatus.ORDERED,
    )
    db.add(po)
    db.commit()

    po_loaded = db.scalars(
        select(PurchaseOrder)
        .options(joinedload(PurchaseOrder.item), joinedload(PurchaseOrder.supplier))
        .where(PurchaseOrder.id == po.id)
    ).one()
    return serialize_purchase_order(po_loaded)


def receive_purchase_order(
    db: Session, po_id: int, require_qc: bool = False
) -> PurchaseOrderRead:
    """Transition an ORDERED PO to RECEIVED; route to pending QC hold when require_qc=True."""
    po = db.scalars(
        select(PurchaseOrder)
        .options(joinedload(PurchaseOrder.item), joinedload(PurchaseOrder.supplier))
        .where(PurchaseOrder.id == po_id)
    ).first()
    if po is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Satın alma siparişi bulunamadı.",
        )

    if po.status != PurchaseOrderStatus.ORDERED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{po.po_no} numaralı satın alma siparişi zaten teslim alınmış.",
        )

    try:
        po.status = PurchaseOrderStatus.RECEIVED
        if require_qc:
            # Hold material out of usable inventory until Incoming Quality Inspection approves it
            po.item.pending_qc_stock = round(po.item.pending_qc_stock + po.quantity, 4)
            sim = db.scalars(select(SimulationState).limit(1)).first()
            cur_day = sim.current_day if sim else 1
            plan = db.scalars(
                select(QualityInspectionPlan).where(
                    QualityInspectionPlan.item_id == po.item_id,
                    QualityInspectionPlan.inspection_type == InspectionType.INCOMING,
                )
            ).first()
            ins_no = _generate_next_code(
                db, QualityInspection, QualityInspection.inspection_no, "KLT", start=101
            )
            db.add(
                QualityInspection(
                    inspection_no=ins_no,
                    inspection_type=InspectionType.INCOMING,
                    status=InspectionStatus.PENDING,
                    item_id=po.item_id,
                    plan_id=plan.id if plan else None,
                    purchase_order_id=po.id,
                    supplier_id=po.supplier_id,
                    lot_qty=round(po.quantity, 4),
                    sample_size=plan.sample_size if plan else 5,
                    inspected_qty=0.0,
                    approved_qty=0.0,
                    rejected_qty=0.0,
                    inspector_name="Giriş Kalite Kontrol",
                    notes=f"{po.po_no} satın alma teslimatı giriş kalite onayında bekliyor.",
                    inspection_day=cur_day,
                )
            )
            db.add(
                StockMovement(
                    item_id=po.item_id,
                    change_qty=0.0,
                    reason="PO_QC_HOLD",
                    reference_no=po.po_no,
                )
            )
        else:
            po.item.current_stock = round(po.item.current_stock + po.quantity, 4)
            db.add(
                StockMovement(
                    item_id=po.item_id,
                    change_qty=round(po.quantity, 4),
                    reason="PO_RECEIPT",
                    reference_no=po.po_no,
                )
            )
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(po)
    return serialize_purchase_order(po)


def fulfill_sales_order(db: Session, so_id: int) -> SalesOrderRead:
    """Ship finished goods for an open/late sales order if sufficient stock exists."""
    so = db.scalars(
        select(SalesOrder)
        .options(joinedload(SalesOrder.item))
        .where(SalesOrder.id == so_id)
    ).first()
    if so is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Müşteri siparişi bulunamadı.",
        )

    if so.status == SalesOrderStatus.FULFILLED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{so.order_no} numaralı sipariş zaten sevk edilmiş.",
        )

    if so.item.current_stock < so.quantity:
        deficit = round(so.quantity - so.item.current_stock, 2)
        qc_note = ""
        if so.item.pending_qc_stock > 0 or so.item.quarantine_stock > 0:
            qc_note = (
                f" [Final kalite onayında bekleyen: {so.item.pending_qc_stock:,.0f}, "
                f"Karantina/Red: {so.item.quarantine_stock:,.0f} — onaylanmayan ürünler sevk edilemez]"
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Yetersiz mamul stoğu: {so.order_no} siparişi için {so.quantity:,} {so.item.unit} "
                f"{so.item.code} gerekiyor, mevcut onaylı stok {so.item.current_stock:,.0f} {so.item.unit} "
                f"(Eksik: {deficit:,.0f} {so.item.unit}).{qc_note}"
            ),
        )

    try:
        sim = db.scalars(select(SimulationState).limit(1)).first()
        current_day = sim.current_day if sim else 1
        so.item.current_stock = round(so.item.current_stock - so.quantity, 4)
        so.status = SalesOrderStatus.FULFILLED
        so.fulfilled_day = current_day
        db.add(
            StockMovement(
                item_id=so.item_id,
                change_qty=-float(so.quantity),
                reason="SO_SHIPMENT",
                reference_no=so.order_no,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(so)
    return serialize_sales_order(so)


def create_work_order(db: Session, payload: WorkOrderCreate) -> WorkOrderRead:
    """Validate machine type, tonnage, sequence purging, & horizon capacity, then create a WO."""
    item = db.get(Item, payload.item_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Seçilen ürün bulunamadı.",
        )
    if item.type not in (ItemType.FINISHED_GOOD, ItemType.SEMI_FINISHED):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "İş emri yalnızca mamul veya yarı mamul ürünler için açılabilir. "
                f"{item.code} uygun değil."
            ),
        )

    machine = db.get(Machine, payload.machine_id)
    if machine is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Seçilen makine bulunamadı.",
        )
    if machine.status in (MachineStatus.MAINTENANCE, MachineStatus.BREAKDOWN):
        state_tr = "arızalı" if machine.status == MachineStatus.BREAKDOWN else "bakımda"
        min_t = int(machine.specs.get("tonnage", 0))
        alts = db.scalars(
            select(Machine).where(
                Machine.id != machine.id,
                Machine.machine_type == machine.machine_type,
                Machine.status.notin_([MachineStatus.BREAKDOWN, MachineStatus.MAINTENANCE]),
            )
        ).all()
        compatible_codes = [
            m.code
            for m in alts
            if machine.machine_type == MachineType.ASSEMBLY_LINE
            or int(m.specs.get("tonnage", 0)) >= min_t
        ]
        alt_hint = (
            f" Önerilen alternatif makineler: {', '.join(compatible_codes[:3])}."
            if compatible_codes
            else ""
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{machine.code} makinesi şu anda {state_tr} olduğu için iş emri atanamaz.{alt_hint}",
        )

    if payload.mold_id is not None:
        mold = db.get(Mold, payload.mold_id)
        if mold is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Seçilen kalıp/fikstür bulunamadı.",
            )
        if mold.finished_good_id != item.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Kalıp uyumsuzluğu: {mold.code} kalıbı {item.code} ürününe ait değil.",
            )
    else:
        mold = db.scalars(select(Mold).where(Mold.finished_good_id == item.id)).first()
        if mold is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{item.code} ürünü için tanımlı bir kalıp/fikstür bulunamadı.",
            )

    is_assembly_item = bool((item.specs or {}).get("assembly_required", False))

    # Validation 1: Machine type & Tonnage constraint
    if is_assembly_item:
        if machine.machine_type != MachineType.ASSEMBLY_LINE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Hat uyumsuzluğu: {item.code} ({item.name}) bir montaj ürünüdür; "
                    f"yalnızca Montaj Hattına (MNT-01) atanabilir, {machine.code} uygun değil."
                ),
            )
    else:
        if machine.machine_type == MachineType.ASSEMBLY_LINE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Hat uyumsuzluğu: {item.code} enjeksiyon presi gerektirir; "
                    f"montaj hattına ({machine.code}) atanamaz."
                ),
            )
        machine_tonnage = int(machine.specs.get("tonnage", 0))
        if machine_tonnage < mold.required_tonnage:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Tonaj uyumsuzluğu: Seçilen kalıp en az {mold.required_tonnage}T pres gerektiriyor, "
                    f"{machine.code} ({machine_tonnage}T) uygun değil."
                ),
            )

    # Validation 2: Sequence-Dependent Setup (Purging) on Injection Presses
    purging_min = 0.0
    purging_note: str | None = None
    new_resin = (item.specs or {}).get("resin_type")
    new_color = (item.specs or {}).get("color")

    if machine.machine_type == MachineType.INJECTION_PRESS:
        last_wo = db.scalars(
            select(WorkOrder)
            .options(joinedload(WorkOrder.item))
            .where(WorkOrder.machine_id == machine.id)
            .order_by(WorkOrder.id.desc())
            .limit(1)
        ).first()
        prev_resin = (
            (last_wo.item.specs or {}).get("resin_type")
            if last_wo is not None
            else machine.last_resin
        )
        prev_color = (
            (last_wo.item.specs or {}).get("color")
            if last_wo is not None
            else machine.last_color
        )
        purging_min, purging_note = calculate_purging_setup(
            prev_resin, prev_color, new_resin, new_color
        )

    # Validation 3: Automatic Production + Setup + Purging Time Calculation
    estimated_hours = calculate_estimated_hours(payload.planned_qty, mold, purging_min)

    # Validation 4: Horizon Machine Capacity Check
    allocated_hours, _ = get_machine_allocated_hours(db, machine.id)
    available_hours = round(machine.weekly_capacity_hours - allocated_hours, 2)
    if round(allocated_hours + estimated_hours, 2) > machine.weekly_capacity_hours:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Kapasite aşımı: {machine.code} makinesinde kalan kapasite {available_hours:.2f} saat, "
                f"ancak bu iş emri için {estimated_hours:.2f} saat gerekiyor "
                f"(Toplam kapasite: {machine.weekly_capacity_hours:.2f} saat). "
                "Gerekirse fazla mesai (3. vardiya) açabilir veya başka bir prese atayabilirsiniz."
            ),
        )

    wo_no = _generate_next_code(db, WorkOrder, WorkOrder.wo_no, "IE", start=101)
    wo = WorkOrder(
        wo_no=wo_no,
        item_id=item.id,
        machine_id=machine.id,
        mold_id=mold.id,
        planned_qty=payload.planned_qty,
        estimated_hours=estimated_hours,
        purging_setup_min=purging_min,
        purging_note=purging_note,
        status=WorkOrderStatus.PLANNED,
    )
    if machine.machine_type == MachineType.INJECTION_PRESS:
        if new_resin:
            machine.last_resin = new_resin
        if new_color:
            machine.last_color = new_color

    db.add(wo)
    db.commit()

    wo_loaded = db.scalars(
        select(WorkOrder)
        .options(
            joinedload(WorkOrder.item),
            joinedload(WorkOrder.machine),
            joinedload(WorkOrder.mold),
        )
        .where(WorkOrder.id == wo.id)
    ).one()
    return serialize_work_order(wo_loaded)


def update_work_order_status(
    db: Session,
    wo_id: int,
    target_status: WorkOrderStatus,
    scrap_qty: int = 0,
    require_final_qc: bool = False,
) -> WorkOrderRead:
    """Handle Work Order lifecycle transitions with atomic MRP, scrap tracking, rework, and final QC."""
    wo = db.scalars(
        select(WorkOrder)
        .options(
            joinedload(WorkOrder.item),
            joinedload(WorkOrder.machine),
            joinedload(WorkOrder.mold),
        )
        .where(WorkOrder.id == wo_id)
    ).first()
    if wo is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="İş emri bulunamadı.",
        )

    if wo.status == WorkOrderStatus.COMPLETED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{wo.wo_no} numaralı iş emri zaten tamamlanmış; durumu değiştirilemez.",
        )

    if wo.status == target_status:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{wo.wo_no} iş emri zaten seçilen durumda.",
        )

    if target_status == WorkOrderStatus.PLANNED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Üretimdeki bir iş emri tekrar 'Planlandı' durumuna geri alınamaz.",
        )

    # Transition: PLANNED -> IN_PROGRESS
    if target_status == WorkOrderStatus.IN_PROGRESS:
        if wo.machine.status in (MachineStatus.BREAKDOWN, MachineStatus.MAINTENANCE):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{wo.machine.code} makinesi arızalı/bakımda olduğu için üretim başlatılamaz. İşi alternatif bir makineye aktarın.",
            )
        wo.status = WorkOrderStatus.IN_PROGRESS
        wo.machine.status = MachineStatus.RUNNING
        db.commit()
        db.refresh(wo)
        return serialize_work_order(wo)

    # Transition: PLANNED or IN_PROGRESS -> COMPLETED
    if target_status == WorkOrderStatus.COMPLETED:
        if scrap_qty < 0 or scrap_qty > wo.planned_qty:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Fire miktarı ({scrap_qty}) 0 ile planlanan miktar ({wo.planned_qty}) arasında olmalıdır.",
            )
        good_qty = wo.planned_qty - scrap_qty
        sim = db.scalars(select(SimulationState).limit(1)).first()
        cur_day = sim.current_day if sim else 1

        # Rework Work Order completion: consumes quarantine_stock and releases good_qty -> current_stock
        if wo.is_rework:
            try:
                deduct_q = min(wo.item.quarantine_stock, float(wo.planned_qty))
                wo.item.quarantine_stock = max(0.0, round(wo.item.quarantine_stock - deduct_q, 4))
                if good_qty > 0:
                    wo.item.current_stock = round(wo.item.current_stock + good_qty, 4)
                    db.add(
                        StockMovement(
                            item_id=wo.item_id,
                            change_qty=float(good_qty),
                            reason="REWORK_RELEASE",
                            reference_no=wo.wo_no,
                        )
                    )
                if scrap_qty > 0:
                    db.add(
                        StockMovement(
                            item_id=wo.item_id,
                            change_qty=-float(scrap_qty),
                            reason="WO_SCRAP",
                            reference_no=wo.wo_no,
                        )
                    )
                wo.good_qty = good_qty
                wo.scrap_qty = scrap_qty
                wo.qc_status = "PASSED"
                wo.status = WorkOrderStatus.COMPLETED

                linked_ncr = db.scalars(
                    select(NonConformanceReport).where(
                        NonConformanceReport.rework_work_order_id == wo.id
                    )
                ).first()
                if linked_ncr is not None:
                    linked_ncr.status = NcrStatus.CLOSED
                    linked_ncr.closed_at = utc_now()

                other_running = (
                    db.scalar(
                        select(func.count(WorkOrder.id)).where(
                            WorkOrder.machine_id == wo.machine_id,
                            WorkOrder.id != wo.id,
                            WorkOrder.status == WorkOrderStatus.IN_PROGRESS,
                        )
                    )
                    or 0
                )
                if other_running == 0 and wo.machine.status == MachineStatus.RUNNING:
                    wo.machine.status = MachineStatus.IDLE

                db.commit()
            except Exception:
                db.rollback()
                raise
            db.refresh(wo)
            return serialize_work_order(wo)

        bom_lines = db.scalars(
            select(BomItem)
            .options(joinedload(BomItem.component_item))
            .where(BomItem.parent_item_id == wo.item_id)
        ).all()

        if not bom_lines:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{wo.item.code} ürünü için tanımlı ürün ağacı (BOM) bulunamadı.",
            )

        # Phase 1: Verify usable approved stock sufficiency for ALL BOM components
        consumption_plan: list[tuple[Item, float]] = []
        shortages: list[str] = []

        for bom in bom_lines:
            component = bom.component_item
            required_qty = round(
                bom.quantity_per_unit * (1.0 + bom.scrap_rate) * wo.planned_qty, 4
            )
            if component.current_stock + 1e-9 < required_qty:
                deficit = round(required_qty - component.current_stock, 2)
                extra_hints = []
                if component.type == ItemType.SEMI_FINISHED:
                    extra_hints.append("Önce enjeksiyon preslerinde bu yarı mamulü üretmelisiniz")
                if component.pending_qc_stock > 0 or component.quarantine_stock > 0:
                    extra_hints.append(
                        f"Kalite onayında bekleyen: {component.pending_qc_stock:.2f}, "
                        f"Karantina: {component.quarantine_stock:.2f} — onaysız malzeme üretimde kullanılamaz"
                    )
                hint_str = f" [{' | '.join(extra_hints)}]" if extra_hints else ""
                shortages.append(
                    f"{component.code} ({component.name}): "
                    f"Gerekli {required_qty:.2f} {component.unit}, "
                    f"Mevcut Onaylı {component.current_stock:.2f} {component.unit}, "
                    f"Eksik {deficit:.2f} {component.unit}{hint_str}"
                )
            consumption_plan.append((component, required_qty))

        if shortages:
            missing_summary = " | ".join(shortages)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Yetersiz bileşen/yarı mamul stoğu nedeniyle {wo.wo_no} tamamlanamadı: "
                    f"{missing_summary}"
                ),
            )

        # Phase 2: Execute all deductions, good/scrap receipt, optional final QC gate, and audit logs atomically
        try:
            for component, required_qty in consumption_plan:
                component.current_stock = round(component.current_stock - required_qty, 4)
                db.add(
                    StockMovement(
                        item_id=component.id,
                        change_qty=-required_qty,
                        reason="WO_CONSUMPTION",
                        reference_no=wo.wo_no,
                    )
                )

            wo.good_qty = good_qty
            wo.scrap_qty = scrap_qty

            if require_final_qc and good_qty > 0:
                wo.item.pending_qc_stock = round(wo.item.pending_qc_stock + good_qty, 4)
                wo.qc_status = "PENDING"
                plan = db.scalars(
                    select(QualityInspectionPlan).where(
                        QualityInspectionPlan.item_id == wo.item_id,
                        QualityInspectionPlan.inspection_type == InspectionType.FINAL,
                    )
                ).first()
                ins_no = _generate_next_code(
                    db, QualityInspection, QualityInspection.inspection_no, "KLT", start=101
                )
                db.add(
                    QualityInspection(
                        inspection_no=ins_no,
                        inspection_type=InspectionType.FINAL,
                        status=InspectionStatus.PENDING,
                        item_id=wo.item_id,
                        plan_id=plan.id if plan else None,
                        work_order_id=wo.id,
                        machine_id=wo.machine_id,
                        lot_qty=float(good_qty),
                        sample_size=plan.sample_size if plan else 5,
                        inspected_qty=0.0,
                        approved_qty=0.0,
                        rejected_qty=0.0,
                        inspector_name="Final Kalite Kontrol",
                        notes=f"{wo.wo_no} üretimi final kalite onayı için bekliyor.",
                        inspection_day=cur_day,
                    )
                )
                db.add(
                    StockMovement(
                        item_id=wo.item_id,
                        change_qty=0.0,
                        reason="WO_QC_HOLD",
                        reference_no=wo.wo_no,
                    )
                )
            elif good_qty > 0:
                wo.item.current_stock = round(wo.item.current_stock + good_qty, 4)
                wo.qc_status = "PASSED"
                db.add(
                    StockMovement(
                        item_id=wo.item_id,
                        change_qty=float(good_qty),
                        reason="WO_PRODUCTION",
                        reference_no=wo.wo_no,
                    )
                )

            if scrap_qty > 0:
                db.add(
                    StockMovement(
                        item_id=wo.item_id,
                        change_qty=-float(scrap_qty),
                        reason="WO_SCRAP",
                        reference_no=wo.wo_no,
                    )
                )
                ncr_no = _generate_next_code(
                    db, NonConformanceReport, NonConformanceReport.ncr_no, "NCR", start=101
                )
                db.add(
                    NonConformanceReport(
                        ncr_no=ncr_no,
                        item_id=wo.item_id,
                        work_order_id=wo.id,
                        machine_id=wo.machine_id,
                        defect_category="Üretim Firesi",
                        severity=NcrSeverity.MEDIUM,
                        qty_affected=float(scrap_qty),
                        disposition=NcrDisposition.SCRAP,
                        status=NcrStatus.OPEN,
                        description=f"{wo.wo_no} tamamlanırken {scrap_qty} adet üretim firesi kaydedildi.",
                        five_why_json=[],
                        capa_status="OPEN",
                        created_day=cur_day,
                    )
                )

            wo.status = WorkOrderStatus.COMPLETED
            wo.machine.operating_hours_total = round(
                wo.machine.operating_hours_total + wo.estimated_hours, 1
            )

            other_running = (
                db.scalar(
                    select(func.count(WorkOrder.id)).where(
                        WorkOrder.machine_id == wo.machine_id,
                        WorkOrder.id != wo.id,
                        WorkOrder.status == WorkOrderStatus.IN_PROGRESS,
                    )
                )
                or 0
            )
            if other_running == 0 and wo.machine.status == MachineStatus.RUNNING:
                wo.machine.status = MachineStatus.IDLE

            db.commit()
        except Exception:
            db.rollback()
            raise

        db.refresh(wo)
        return serialize_work_order(wo)

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Geçersiz iş emri durum geçişi.",
    )
