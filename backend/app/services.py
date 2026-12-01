"""Core industrial engineering business logic, validations, and MRP operations."""

from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models import (
    BomItem,
    Item,
    ItemType,
    Machine,
    MachineStatus,
    Mold,
    PurchaseOrder,
    PurchaseOrderStatus,
    SalesOrder,
    SalesOrderStatus,
    SimulationState,
    StockMovement,
    WorkOrder,
    WorkOrderStatus,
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
    WorkOrderCreate,
    WorkOrderRead,
)


def calculate_estimated_hours(planned_qty: int, mold: Mold) -> float:
    """Compute production + setup hours rounded to 2 decimal places."""
    production_hours = ((planned_qty / mold.cavity_count) * mold.cycle_time_sec) / 3600.0
    setup_hours = mold.setup_time_min / 60.0
    return round(production_hours + setup_hours, 2)


def serialize_item(item: Item) -> ItemRead:
    """Convert an Item ORM entity to its API schema with critical stock flag."""
    return ItemRead(
        id=item.id,
        code=item.code,
        name=item.name,
        type=item.type,
        unit=item.unit,
        current_stock=round(item.current_stock, 4),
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
    return PurchaseOrderRead(
        id=po.id,
        po_no=po.po_no,
        item_id=po.item_id,
        item_code=po.item.code,
        item_name=po.item.name,
        item_unit=po.item.unit,
        item_unit_cost=po.item.unit_cost,
        quantity=round(po.quantity, 4),
        lead_time_days=po.lead_time_days,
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
        machine_id=wo.machine_id,
        machine_code=wo.machine.code,
        machine_name=wo.machine.name,
        mold_id=wo.mold_id,
        mold_code=wo.mold.code,
        mold_name=wo.mold.name,
        mold_required_tonnage=wo.mold.required_tonnage,
        planned_qty=wo.planned_qty,
        estimated_hours=wo.estimated_hours,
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


def list_machines_with_utilization(db: Session) -> list[MachineRead]:
    """Fetch all machines with weekly capacity utilization metrics."""
    machines = db.scalars(select(Machine).order_by(Machine.code)).all()
    results: list[MachineRead] = []
    for machine in machines:
        allocated, active_count = get_machine_allocated_hours(db, machine.id)
        available = round(max(machine.weekly_capacity_hours - allocated, 0.0), 2)
        utilization = (
            round((allocated / machine.weekly_capacity_hours) * 100.0, 1)
            if machine.weekly_capacity_hours > 0
            else 0.0
        )
        results.append(
            MachineRead(
                id=machine.id,
                code=machine.code,
                name=machine.name,
                status=machine.status,
                weekly_capacity_hours=machine.weekly_capacity_hours,
                specs=machine.specs,
                allocated_hours=allocated,
                available_hours=available,
                utilization_pct=utilization,
                active_work_orders_count=active_count,
            )
        )
    return results


def list_boms_with_molds(db: Session) -> list[BomFinishedGoodRead]:
    """Return all finished goods along with their primary mold and BOM lines."""
    stmt = (
        select(Item)
        .where(Item.type == ItemType.FINISHED_GOOD)
        .options(
            joinedload(Item.molds),
            joinedload(Item.bom_components).joinedload(BomItem.component_item),
        )
        .order_by(Item.code)
    )
    finished_goods = db.scalars(stmt).unique().all()

    response: list[BomFinishedGoodRead] = []
    for fg in finished_goods:
        mold_read = MoldRead.model_validate(fg.molds[0]) if fg.molds else None
        components = [
            BomComponentRead(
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
                gross_quantity_per_unit=round(bom.quantity_per_unit * (1.0 + bom.scrap_rate), 6),
            )
            for bom in sorted(fg.bom_components, key=lambda b: b.component_item.code)
        ]
        response.append(
            BomFinishedGoodRead(
                item=serialize_item(fg),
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
    """Create a new purchase order for raw materials or packaging items."""
    item = db.get(Item, payload.item_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Seçilen malzeme sistemde bulunamadı.",
        )

    if item.type == ItemType.FINISHED_GOOD:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Satın alma yalnızca hammadde veya ambalaj için açılabilir. {item.code} bir mamuldür.",
        )

    po_no = _generate_next_code(db, PurchaseOrder, PurchaseOrder.po_no, "SAT", start=101)
    po = PurchaseOrder(
        po_no=po_no,
        item_id=item.id,
        quantity=round(payload.quantity, 4),
        lead_time_days=payload.lead_time_days,
        status=PurchaseOrderStatus.ORDERED,
    )
    db.add(po)
    db.commit()

    po_loaded = db.scalars(
        select(PurchaseOrder)
        .options(joinedload(PurchaseOrder.item))
        .where(PurchaseOrder.id == po.id)
    ).one()
    return serialize_purchase_order(po_loaded)


def receive_purchase_order(db: Session, po_id: int) -> PurchaseOrderRead:
    """Transition an ORDERED purchase order to RECEIVED and increment item stock."""
    po = db.scalars(
        select(PurchaseOrder)
        .options(joinedload(PurchaseOrder.item))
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
    """Ship finished goods for an open sales order if sufficient stock exists."""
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
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Yetersiz mamul stoğu: {so.order_no} siparişi için {so.quantity:,} {so.item.unit} "
                f"{so.item.code} gerekiyor, mevcut stok {so.item.current_stock:,.0f} {so.item.unit} "
                f"(Eksik: {deficit:,.0f} {so.item.unit})."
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
    """Validate tonnage & weekly capacity constraints, compute hours, and create a WO."""
    item = db.get(Item, payload.item_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Seçilen ürün bulunamadı.",
        )
    if item.type != ItemType.FINISHED_GOOD:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"İş emri yalnızca mamul (FINISHED_GOOD) ürünler için açılabilir. {item.code} uygun değil.",
        )

    machine = db.get(Machine, payload.machine_id)
    if machine is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Seçilen makine bulunamadı.",
        )
    if machine.status == MachineStatus.MAINTENANCE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{machine.code} makinesi şu anda bakımda olduğu için iş emri atanamaz.",
        )

    if payload.mold_id is not None:
        mold = db.get(Mold, payload.mold_id)
        if mold is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Seçilen kalıp bulunamadı.",
            )
        if mold.finished_good_id != item.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Kalıp uyumsuzluğu: {mold.code} kalıbı {item.code} mamulüne ait değil.",
            )
    else:
        mold = db.scalars(select(Mold).where(Mold.finished_good_id == item.id)).first()
        if mold is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{item.code} mamulü için tanımlı bir enjeksiyon kalıbı bulunamadı.",
            )

    # Validation 1: Tonnage Constraint
    machine_tonnage = int(machine.specs.get("tonnage", 0))
    if machine_tonnage < mold.required_tonnage:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Tonaj uyumsuzluğu: Seçilen kalıp en az {mold.required_tonnage}T pres gerektiriyor, "
                f"{machine.code} ({machine_tonnage}T) uygun değil."
            ),
        )

    # Validation 2: Automatic Production Time Calculation
    estimated_hours = calculate_estimated_hours(payload.planned_qty, mold)

    # Validation 3: Weekly Machine Capacity Check
    allocated_hours, _ = get_machine_allocated_hours(db, machine.id)
    available_hours = round(machine.weekly_capacity_hours - allocated_hours, 2)
    if round(allocated_hours + estimated_hours, 2) > machine.weekly_capacity_hours:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Kapasite aşımı: {machine.code} makinesinde kalan haftalık kapasite {available_hours:.2f} saat, "
                f"ancak bu iş emri için {estimated_hours:.2f} saat gerekiyor "
                f"(Haftalık kapasite: {machine.weekly_capacity_hours:.2f} saat)."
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
        status=WorkOrderStatus.PLANNED,
    )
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
    db: Session, wo_id: int, target_status: WorkOrderStatus
) -> WorkOrderRead:
    """Handle Work Order lifecycle transitions with atomic MRP consumption on completion."""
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
        wo.status = WorkOrderStatus.IN_PROGRESS
        wo.machine.status = MachineStatus.RUNNING
        db.commit()
        db.refresh(wo)
        return serialize_work_order(wo)

    # Transition: PLANNED or IN_PROGRESS -> COMPLETED (Atomic MRP consumption)
    if target_status == WorkOrderStatus.COMPLETED:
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

        # Phase 1: Verify stock sufficiency for ALL BOM components before mutating anything
        consumption_plan: list[tuple[Item, float]] = []
        shortages: list[str] = []

        for bom in bom_lines:
            component = bom.component_item
            required_qty = round(
                bom.quantity_per_unit * (1.0 + bom.scrap_rate) * wo.planned_qty, 4
            )
            if component.current_stock + 1e-9 < required_qty:
                deficit = round(required_qty - component.current_stock, 2)
                shortages.append(
                    f"{component.code} ({component.name}): "
                    f"Gerekli {required_qty:.2f} {component.unit}, "
                    f"Mevcut {component.current_stock:.2f} {component.unit}, "
                    f"Eksik {deficit:.2f} {component.unit}"
                )
            consumption_plan.append((component, required_qty))

        if shortages:
            missing_summary = " | ".join(shortages)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Yetersiz hammadde/ambalaj stoğu nedeniyle {wo.wo_no} tamamlanamadı: "
                    f"{missing_summary}"
                ),
            )

        # Phase 2: Execute all deductions, finished good receipt, and audit logs atomically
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

            wo.item.current_stock = round(wo.item.current_stock + wo.planned_qty, 4)
            db.add(
                StockMovement(
                    item_id=wo.item_id,
                    change_qty=float(wo.planned_qty),
                    reason="WO_PRODUCTION",
                    reference_no=wo.wo_no,
                )
            )
            wo.status = WorkOrderStatus.COMPLETED

            # Reset machine status to IDLE if no other IN_PROGRESS work orders remain on it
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
