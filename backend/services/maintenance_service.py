"""Plant Maintenance (PM) business logic: Equipment, Schedules, MWOs, Spare Parts, and MTBF/MTTR."""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models import (
    Item,
    Machine,
    MachineStatus,
    MachineType,
    MaintenancePriority,
    MaintenanceSchedule,
    MaintenanceStatus,
    MaintenanceType,
    MaintenanceWorkOrder,
    SimulationState,
    StockMovement,
    WorkOrder,
    WorkOrderStatus,
    utc_now,
)
from app.schemas import (
    MaintenanceScheduleCreate,
    MaintenanceScheduleRead,
    MaintenanceWorkOrderComplete,
    MaintenanceWorkOrderCreate,
    MaintenanceWorkOrderRead,
    WorkOrderRead,
)
from app.services import (
    calculate_estimated_hours,
    calculate_purging_setup,
    get_machine_allocated_hours,
    serialize_work_order,
)


def _next_code(db: Session, model_cls, column, prefix: str, start: int = 101) -> str:
    count = db.scalar(select(func.count(model_cls.id))) or 0
    num = start + int(count)
    while True:
        candidate = f"{prefix}-{num}"
        if db.scalar(select(model_cls.id).where(column == candidate)) is None:
            return candidate
        num += 1


def _current_day(db: Session) -> int:
    sim = db.scalars(select(SimulationState).limit(1)).first()
    return sim.current_day if sim else 1


def serialize_schedule(sch: MaintenanceSchedule) -> MaintenanceScheduleRead:
    return MaintenanceScheduleRead(
        id=sch.id,
        code=sch.code,
        machine_id=sch.machine_id,
        machine_code=sch.machine.code,
        machine_name=sch.machine.name,
        task_name=sch.task_name,
        interval_days=sch.interval_days,
        next_due_day=sch.next_due_day,
        estimated_duration_hours=sch.estimated_duration_hours,
        estimated_cost=sch.estimated_cost,
        spare_part_item_id=sch.spare_part_item_id,
        spare_part_code=sch.spare_part.code if sch.spare_part else None,
        spare_part_name=sch.spare_part.name if sch.spare_part else None,
        spare_part_qty=sch.spare_part_qty,
        is_active=sch.is_active,
    )


def serialize_mwo(mwo: MaintenanceWorkOrder) -> MaintenanceWorkOrderRead:
    return MaintenanceWorkOrderRead(
        id=mwo.id,
        mwo_no=mwo.mwo_no,
        machine_id=mwo.machine_id,
        machine_code=mwo.machine.code,
        machine_name=mwo.machine.name,
        schedule_id=mwo.schedule_id,
        maintenance_type=mwo.maintenance_type,
        priority=mwo.priority,
        status=mwo.status,
        description=mwo.description,
        planned_start_day=mwo.planned_start_day,
        planned_end_day=mwo.planned_end_day,
        actual_start_at=mwo.actual_start_at,
        actual_end_at=mwo.actual_end_at,
        downtime_hours=round(mwo.downtime_hours, 2),
        capacity_deducted_hours=round(mwo.capacity_deducted_hours, 2),
        labor_hours=round(mwo.labor_hours, 2),
        labor_rate=round(mwo.labor_rate, 2),
        spare_parts_json=mwo.spare_parts_json or [],
        maintenance_cost=round(mwo.maintenance_cost, 2),
        assigned_technician=mwo.assigned_technician,
        created_day=mwo.created_day,
        created_at=mwo.created_at,
        completed_at=mwo.completed_at,
    )


def list_schedules(db: Session) -> list[MaintenanceScheduleRead]:
    rows = db.scalars(
        select(MaintenanceSchedule)
        .options(
            joinedload(MaintenanceSchedule.machine),
            joinedload(MaintenanceSchedule.spare_part),
        )
        .order_by(MaintenanceSchedule.next_due_day, MaintenanceSchedule.code)
    ).all()
    return [serialize_schedule(r) for r in rows]


def create_schedule(
    db: Session, payload: MaintenanceScheduleCreate
) -> MaintenanceScheduleRead:
    machine = db.get(Machine, payload.machine_id)
    if machine is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bakım planı için seçilen makine bulunamadı.",
        )

    code = _next_code(db, MaintenanceSchedule, MaintenanceSchedule.code, "PB", start=101)
    sch = MaintenanceSchedule(
        code=code,
        machine_id=machine.id,
        task_name=payload.task_name,
        interval_days=payload.interval_days,
        next_due_day=payload.next_due_day,
        estimated_duration_hours=payload.estimated_duration_hours,
        estimated_cost=payload.estimated_cost,
        spare_part_item_id=payload.spare_part_item_id,
        spare_part_qty=payload.spare_part_qty,
        is_active=True,
    )
    db.add(sch)
    db.commit()

    loaded = db.scalars(
        select(MaintenanceSchedule)
        .options(
            joinedload(MaintenanceSchedule.machine),
            joinedload(MaintenanceSchedule.spare_part),
        )
        .where(MaintenanceSchedule.id == sch.id)
    ).one()
    return serialize_schedule(loaded)


def list_maintenance_orders(
    db: Session,
    status_filter: MaintenanceStatus | None = None,
    machine_id: int | None = None,
) -> list[MaintenanceWorkOrderRead]:
    stmt = (
        select(MaintenanceWorkOrder)
        .options(joinedload(MaintenanceWorkOrder.machine))
        .order_by(MaintenanceWorkOrder.created_at.desc(), MaintenanceWorkOrder.id.desc())
    )
    if status_filter is not None:
        stmt = stmt.where(MaintenanceWorkOrder.status == status_filter)
    if machine_id is not None:
        stmt = stmt.where(MaintenanceWorkOrder.machine_id == machine_id)
    rows = db.scalars(stmt).all()
    return [serialize_mwo(r) for r in rows]


def _resolve_spare_parts(db: Session, spare_items) -> tuple[list[dict[str, Any]], float]:
    resolved: list[dict[str, Any]] = []
    parts_cost = 0.0
    for sp in spare_items:
        item = db.get(Item, sp.item_id)
        if item is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Yedek parça bulunamadı (ID: {sp.item_id}).",
            )
        line_cost = round(sp.qty * item.unit_cost, 2)
        parts_cost += line_cost
        resolved.append(
            {
                "item_id": item.id,
                "item_code": item.code,
                "item_name": item.name,
                "unit": item.unit,
                "qty": round(sp.qty, 4),
                "unit_cost": item.unit_cost,
                "line_cost": line_cost,
            }
        )
    return resolved, round(parts_cost, 2)


def create_maintenance_order(
    db: Session, payload: MaintenanceWorkOrderCreate
) -> MaintenanceWorkOrderRead:
    """Create a PM work order, deduct capacity for preventive/breakdown, and update machine status."""
    machine = db.get(Machine, payload.machine_id)
    if machine is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bakım iş emri için seçilen makine bulunamadı.",
        )

    # Prevent duplicate active MWO for the exact same preventive schedule
    if payload.schedule_id is not None:
        dup = db.scalars(
            select(MaintenanceWorkOrder).where(
                MaintenanceWorkOrder.schedule_id == payload.schedule_id,
                MaintenanceWorkOrder.status.in_(
                    [
                        MaintenanceStatus.REQUESTED,
                        MaintenanceStatus.PLANNED,
                        MaintenanceStatus.IN_PROGRESS,
                    ]
                ),
            )
        ).first()
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Bu periyodik bakım planı için zaten açık bir bakım emri ({dup.mwo_no}) mevcut.",
            )

    spare_parts_json, parts_cost = _resolve_spare_parts(db, payload.spare_parts)
    est_cost = round((payload.labor_hours * payload.labor_rate) + parts_cost, 2)

    mwo_no = _next_code(db, MaintenanceWorkOrder, MaintenanceWorkOrder.mwo_no, "BKM", start=101)
    now = utc_now()
    current_day = _current_day(db)

    is_breakdown = payload.maintenance_type == MaintenanceType.BREAKDOWN
    is_preventive = payload.maintenance_type == MaintenanceType.PREVENTIVE

    initial_status = (
        MaintenanceStatus.IN_PROGRESS
        if (is_breakdown or payload.start_immediately)
        else MaintenanceStatus.PLANNED
    )

    try:
        deducted_hours = 0.0
        sim = db.scalars(select(SimulationState).limit(1)).first()

        # Breakdown immediately marks machine BREAKDOWN and deducts available capacity
        if is_breakdown:
            machine.status = MachineStatus.BREAKDOWN
            deducted_hours = round(payload.downtime_hours, 2)
            machine.weekly_capacity_hours = max(
                0.0, round(machine.weekly_capacity_hours - deducted_hours, 2)
            )
            if sim is not None:
                sim.downtime_hours = round(sim.downtime_hours + deducted_hours, 2)

        # Preventive maintenance deducts planned time from planned machine capacity immediately
        elif is_preventive:
            deducted_hours = round(payload.downtime_hours, 2)
            machine.weekly_capacity_hours = max(
                0.0, round(machine.weekly_capacity_hours - deducted_hours, 2)
            )
            if initial_status == MaintenanceStatus.IN_PROGRESS:
                machine.status = MachineStatus.MAINTENANCE

        elif initial_status == MaintenanceStatus.IN_PROGRESS:
            machine.status = MachineStatus.MAINTENANCE
            deducted_hours = round(payload.downtime_hours, 2)
            machine.weekly_capacity_hours = max(
                0.0, round(machine.weekly_capacity_hours - deducted_hours, 2)
            )
            if sim is not None:
                sim.downtime_hours = round(sim.downtime_hours + deducted_hours, 2)

        mwo = MaintenanceWorkOrder(
            mwo_no=mwo_no,
            machine_id=machine.id,
            schedule_id=payload.schedule_id,
            maintenance_type=payload.maintenance_type,
            priority=payload.priority,
            status=initial_status,
            description=payload.description,
            planned_start_day=payload.planned_start_day,
            planned_end_day=max(payload.planned_start_day, payload.planned_end_day),
            actual_start_at=now if initial_status == MaintenanceStatus.IN_PROGRESS else None,
            downtime_hours=round(payload.downtime_hours, 2),
            capacity_deducted_hours=deducted_hours,
            labor_hours=round(payload.labor_hours, 2),
            labor_rate=round(payload.labor_rate, 2),
            spare_parts_json=spare_parts_json,
            maintenance_cost=est_cost,
            assigned_technician=payload.assigned_technician,
            created_day=current_day,
        )
        db.add(mwo)
        db.commit()
    except Exception:
        db.rollback()
        raise

    loaded = db.scalars(
        select(MaintenanceWorkOrder)
        .options(joinedload(MaintenanceWorkOrder.machine))
        .where(MaintenanceWorkOrder.id == mwo.id)
    ).one()
    return serialize_mwo(loaded)


def trigger_preventive_schedule(
    db: Session, schedule_id: int
) -> MaintenanceWorkOrderRead:
    """Instantiate a preventive MaintenanceWorkOrder from a scheduled PM plan."""
    sch = db.scalars(
        select(MaintenanceSchedule)
        .options(
            joinedload(MaintenanceSchedule.machine),
            joinedload(MaintenanceSchedule.spare_part),
        )
        .where(MaintenanceSchedule.id == schedule_id)
    ).first()
    if sch is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Periyodik bakım planı bulunamadı.",
        )

    from app.schemas import SparePartUsageItem

    sp_list = (
        [SparePartUsageItem(item_id=sch.spare_part_item_id, qty=sch.spare_part_qty)]
        if sch.spare_part_item_id and sch.spare_part_qty > 0
        else []
    )
    current_day = _current_day(db)
    return create_maintenance_order(
        db,
        MaintenanceWorkOrderCreate(
            machine_id=sch.machine_id,
            schedule_id=sch.id,
            maintenance_type=MaintenanceType.PREVENTIVE,
            priority=MaintenancePriority.MEDIUM,
            description=f"{sch.code} – {sch.task_name}",
            planned_start_day=current_day,
            planned_end_day=current_day,
            downtime_hours=sch.estimated_duration_hours,
            labor_hours=sch.estimated_duration_hours,
            labor_rate=350.0,
            spare_parts=sp_list,
            assigned_technician="Planlı Bakım Ekibi",
            start_immediately=True,
        ),
    )


def start_maintenance_order(db: Session, mwo_id: int) -> MaintenanceWorkOrderRead:
    """Start a planned/requested maintenance work order and mark the machine unavailable."""
    mwo = db.scalars(
        select(MaintenanceWorkOrder)
        .options(joinedload(MaintenanceWorkOrder.machine))
        .where(MaintenanceWorkOrder.id == mwo_id)
    ).first()
    if mwo is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bakım iş emri bulunamadı.",
        )
    if mwo.status not in (MaintenanceStatus.REQUESTED, MaintenanceStatus.PLANNED):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{mwo.mwo_no} yalnızca talep/planlandı durumundayken başlatılabilir.",
        )

    mwo.status = MaintenanceStatus.IN_PROGRESS
    mwo.actual_start_at = utc_now()
    mwo.machine.status = (
        MachineStatus.BREAKDOWN
        if mwo.maintenance_type == MaintenanceType.BREAKDOWN
        else MachineStatus.MAINTENANCE
    )
    if mwo.capacity_deducted_hours == 0 and mwo.downtime_hours > 0:
        mwo.capacity_deducted_hours = mwo.downtime_hours
        mwo.machine.weekly_capacity_hours = max(
            0.0, round(mwo.machine.weekly_capacity_hours - mwo.downtime_hours, 2)
        )
        if mwo.maintenance_type != MaintenanceType.PREVENTIVE:
            sim = db.scalars(select(SimulationState).limit(1)).first()
            if sim is not None:
                sim.downtime_hours = round(sim.downtime_hours + mwo.downtime_hours, 2)

    db.commit()
    db.refresh(mwo)
    return serialize_mwo(mwo)


def complete_maintenance_order(
    db: Session, mwo_id: int, payload: MaintenanceWorkOrderComplete | None = None
) -> MaintenanceWorkOrderRead:
    """Complete a PM work order, atomically deduct spare parts, compute cost, and restore machine."""
    mwo = db.scalars(
        select(MaintenanceWorkOrder)
        .options(
            joinedload(MaintenanceWorkOrder.machine),
            joinedload(MaintenanceWorkOrder.schedule),
        )
        .where(MaintenanceWorkOrder.id == mwo_id)
    ).first()
    if mwo is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bakım iş emri bulunamadı.",
        )
    if mwo.status == MaintenanceStatus.COMPLETED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{mwo.mwo_no} zaten tamamlanmış.",
        )

    labor_hours = (
        payload.labor_hours
        if (payload and payload.labor_hours is not None)
        else mwo.labor_hours
    )
    actual_downtime = (
        payload.downtime_hours
        if (payload and payload.downtime_hours is not None)
        else mwo.downtime_hours
    )

    if payload and payload.spare_parts is not None:
        spare_parts_json, parts_cost = _resolve_spare_parts(db, payload.spare_parts)
    else:
        spare_parts_json = mwo.spare_parts_json or []
        parts_cost = round(sum(float(sp.get("line_cost", 0.0)) for sp in spare_parts_json), 2)

    # Atomic stock check for all spare parts before mutating anything
    parts_to_deduct: list[tuple[Item, float]] = []
    shortages: list[str] = []
    for sp in spare_parts_json:
        item = db.get(Item, sp["item_id"])
        qty = float(sp["qty"])
        if item is None:
            shortages.append(f"Yedek parça bulunamadı (ID: {sp['item_id']})")
            continue
        if item.current_stock + 1e-9 < qty:
            shortages.append(
                f"{item.code} ({item.name}): Gerekli {qty:g} {item.unit}, "
                f"Mevcut {item.current_stock:g} {item.unit}"
            )
        parts_to_deduct.append((item, qty))

    if shortages:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Yetersiz yedek parça stoğu nedeniyle {mwo.mwo_no} tamamlanamadı: "
                + " | ".join(shortages)
            ),
        )

    try:
        for item, qty in parts_to_deduct:
            item.current_stock = round(item.current_stock - qty, 4)
            db.add(
                StockMovement(
                    item_id=item.id,
                    change_qty=-qty,
                    reason="PM_SPARE_CONSUMPTION",
                    reference_no=mwo.mwo_no,
                )
            )

        now = utc_now()
        mwo.labor_hours = round(labor_hours, 2)
        mwo.downtime_hours = round(actual_downtime, 2)
        mwo.spare_parts_json = spare_parts_json
        mwo.maintenance_cost = round((labor_hours * mwo.labor_rate) + parts_cost, 2)
        mwo.status = MaintenanceStatus.COMPLETED
        if mwo.actual_start_at is None:
            mwo.actual_start_at = now
        mwo.actual_end_at = now
        mwo.completed_at = now

        # Advance recurring preventive schedule if linked
        if mwo.schedule is not None:
            mwo.schedule.next_due_day = _current_day(db) + mwo.schedule.interval_days

        # Restore machine availability if no other open BREAKDOWN / IN_PROGRESS MWO remains
        other_active_pm = (
            db.scalar(
                select(func.count(MaintenanceWorkOrder.id)).where(
                    MaintenanceWorkOrder.machine_id == mwo.machine_id,
                    MaintenanceWorkOrder.id != mwo.id,
                    MaintenanceWorkOrder.status == MaintenanceStatus.IN_PROGRESS,
                )
            )
            or 0
        )
        if other_active_pm == 0:
            active_prod = (
                db.scalar(
                    select(func.count(WorkOrder.id)).where(
                        WorkOrder.machine_id == mwo.machine_id,
                        WorkOrder.status == WorkOrderStatus.IN_PROGRESS,
                    )
                )
                or 0
            )
            mwo.machine.status = (
                MachineStatus.RUNNING if active_prod > 0 else MachineStatus.IDLE
            )

        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(mwo)
    return serialize_mwo(mwo)


def get_alternative_machines(
    db: Session, machine_id: int, required_tonnage: int | None = None
) -> list[dict[str, Any]]:
    """Suggest compatible available alternative machines for rescheduling production."""
    source = db.get(Machine, machine_id)
    if source is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kaynak makine bulunamadı.",
        )

    min_tonnage = (
        required_tonnage
        if required_tonnage is not None
        else int(source.specs.get("tonnage", 0))
    )
    candidates = db.scalars(
        select(Machine).where(
            Machine.id != source.id,
            Machine.machine_type == source.machine_type,
            Machine.status.notin_([MachineStatus.BREAKDOWN, MachineStatus.MAINTENANCE]),
        )
    ).all()

    suggestions = []
    for m in candidates:
        tonnage = int(m.specs.get("tonnage", 0))
        if source.machine_type == MachineType.INJECTION_PRESS and tonnage < min_tonnage:
            continue
        allocated, active_wos = get_machine_allocated_hours(db, m.id)
        available = round(max(0.0, m.weekly_capacity_hours - allocated), 2)
        util = (
            round((allocated / m.weekly_capacity_hours) * 100.0, 1)
            if m.weekly_capacity_hours > 0
            else 0.0
        )
        suggestions.append(
            {
                "machine_id": m.id,
                "machine_code": m.code,
                "machine_name": m.name,
                "tonnage": tonnage,
                "available_hours": available,
                "utilization_pct": util,
                "active_work_orders": active_wos,
                "hourly_cost": float(m.specs.get("hourly_cost", 400))
                * (1.5 if m.overtime_enabled else 1.0),
            }
        )

    suggestions.sort(key=lambda s: (-s["available_hours"], s["tonnage"]))
    return suggestions


def reassign_work_order_machine(
    db: Session, wo_id: int, target_machine_id: int
) -> WorkOrderRead:
    """Transfer a PLANNED or IN_PROGRESS production WO to an available alternative machine."""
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
            detail="Tamamlanmış iş emri başka bir makineye aktarılamaz.",
        )

    target = db.get(Machine, target_machine_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hedef makine bulunamadı.",
        )
    if target.status in (MachineStatus.BREAKDOWN, MachineStatus.MAINTENANCE):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{target.code} şu anda arızalı/bakımda olduğu için aktarım yapılamaz.",
        )
    if target.machine_type != wo.machine.machine_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Makine türü uyumsuz: {target.code} uygun hat değil.",
        )
    if target.machine_type == MachineType.INJECTION_PRESS:
        if int(target.specs.get("tonnage", 0)) < wo.mold.required_tonnage:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Tonaj uyumsuzluğu: {wo.mold.code} en az {wo.mold.required_tonnage}T "
                    f"gerektiriyor, {target.code} uygun değil."
                ),
            )

    new_resin = (wo.item.specs or {}).get("resin_type")
    new_color = (wo.item.specs or {}).get("color")
    purging_min, purging_note = (
        calculate_purging_setup(target.last_resin, target.last_color, new_resin, new_color)
        if target.machine_type == MachineType.INJECTION_PRESS
        else (0.0, None)
    )
    new_hours = calculate_estimated_hours(wo.planned_qty, wo.mold, purging_min)
    allocated, _ = get_machine_allocated_hours(db, target.id)
    if round(allocated + new_hours, 2) > target.weekly_capacity_hours:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Kapasite aşımı: {target.code} üzerinde {new_hours:.2f} saat boş kapasite yok.",
        )

    wo.machine_id = target.id
    wo.estimated_hours = new_hours
    wo.purging_setup_min = purging_min
    wo.purging_note = purging_note or f"{wo.machine.code} üzerinden aktarıldı"
    if target.machine_type == MachineType.INJECTION_PRESS:
        if new_resin:
            target.last_resin = new_resin
        if new_color:
            target.last_color = new_color

    db.commit()
    reloaded = db.scalars(
        select(WorkOrder)
        .options(
            joinedload(WorkOrder.item),
            joinedload(WorkOrder.machine),
            joinedload(WorkOrder.mold),
        )
        .where(WorkOrder.id == wo.id)
    ).one()
    return serialize_work_order(reloaded)


def get_maintenance_dashboard(db: Session) -> dict[str, Any]:
    """Calculate real PM KPIs: MTBF, MTTR, Availability, Planned Maintenance %, and Costs."""
    machines = db.scalars(select(Machine).order_by(Machine.code)).all()
    mwos = db.scalars(
        select(MaintenanceWorkOrder)
        .options(joinedload(MaintenanceWorkOrder.machine))
        .order_by(MaintenanceWorkOrder.created_at.desc())
    ).all()
    schedules = db.scalars(
        select(MaintenanceSchedule)
        .options(
            joinedload(MaintenanceSchedule.machine),
            joinedload(MaintenanceSchedule.spare_part),
        )
        .where(MaintenanceSchedule.is_active.is_(True))
        .order_by(MaintenanceSchedule.next_due_day)
    ).all()

    current_day = _current_day(db)
    active_breakdowns_count = sum(
        1 for m in machines if m.status == MachineStatus.BREAKDOWN
    )
    pending_mwo_count = sum(
        1
        for w in mwos
        if w.status
        in (MaintenanceStatus.REQUESTED, MaintenanceStatus.PLANNED, MaintenanceStatus.IN_PROGRESS)
    )
    upcoming_preventive = [s for s in schedules if s.next_due_day <= current_day + 2]

    breakdowns = [w for w in mwos if w.maintenance_type == MaintenanceType.BREAKDOWN]
    completed_breakdowns = [
        w for w in breakdowns if w.status == MaintenanceStatus.COMPLETED
    ]
    preventive_mwos = [w for w in mwos if w.maintenance_type == MaintenanceType.PREVENTIVE]

    total_downtime_hours = round(sum(w.downtime_hours for w in mwos), 2)
    breakdown_downtime = round(sum(w.downtime_hours for w in breakdowns), 2)
    total_maintenance_cost = round(
        sum(w.maintenance_cost for w in mwos if w.status == MaintenanceStatus.COMPLETED), 2
    )

    total_operating_hours = sum(m.operating_hours_total for m in machines)
    breakdown_count = len(breakdowns)
    mtbf_hours = (
        round(total_operating_hours / breakdown_count, 1)
        if breakdown_count > 0
        else round(total_operating_hours, 1)
    )
    mttr_hours = (
        round(
            sum(w.downtime_hours for w in completed_breakdowns) / len(completed_breakdowns),
            2,
        )
        if completed_breakdowns
        else (round(breakdown_downtime / breakdown_count, 2) if breakdown_count > 0 else 0.0)
    )

    total_planned_horizon = sum(m.base_capacity_hours for m in machines)
    horizon_downtime = sum(w.capacity_deducted_hours for w in mwos)
    fleet_availability_pct = (
        round(max(0.0, (total_planned_horizon - horizon_downtime) / total_planned_horizon) * 100.0, 1)
        if total_planned_horizon > 0
        else 100.0
    )
    planned_maintenance_pct = (
        round((len(preventive_mwos) / len(mwos)) * 100.0, 1) if mwos else 0.0
    )

    # Per-machine equipment health & maintenance history summary
    equipment_health = []
    for m in machines:
        m_mwos = [w for w in mwos if w.machine_id == m.id]
        m_breakdowns = [w for w in m_mwos if w.maintenance_type == MaintenanceType.BREAKDOWN]
        m_downtime = round(sum(w.downtime_hours for w in m_mwos), 2)
        m_cap_loss = round(sum(w.capacity_deducted_hours for w in m_mwos), 2)
        m_cost = round(
            sum(w.maintenance_cost for w in m_mwos if w.status == MaintenanceStatus.COMPLETED), 2
        )
        avail_pct = (
            round(max(0.0, (m.base_capacity_hours - m_cap_loss) / m.base_capacity_hours) * 100.0, 1)
            if m.base_capacity_hours > 0
            else 100.0
        )
        allocated, active_prod_wos = get_machine_allocated_hours(db, m.id)
        equipment_health.append(
            {
                "machine_id": m.id,
                "code": m.code,
                "name": m.name,
                "machine_type": m.machine_type.value,
                "manufacturer": m.manufacturer,
                "model_no": m.model_no,
                "installation_date": m.installation_date,
                "criticality": m.criticality.value,
                "status": m.status.value,
                "tonnage": int(m.specs.get("tonnage", 0)),
                "base_capacity_hours": m.base_capacity_hours,
                "effective_capacity_hours": m.weekly_capacity_hours,
                "allocated_hours": allocated,
                "active_prod_work_orders": active_prod_wos,
                "operating_hours_total": m.operating_hours_total,
                "breakdown_count": len(m_breakdowns),
                "total_downtime_hours": m_downtime,
                "total_maintenance_cost": m_cost,
                "availability_pct": avail_pct,
            }
        )

    return {
        "kpis": {
            "active_breakdowns_count": active_breakdowns_count,
            "pending_mwo_count": pending_mwo_count,
            "upcoming_preventive_count": len(upcoming_preventive),
            "total_downtime_hours": total_downtime_hours,
            "total_maintenance_cost": total_maintenance_cost,
            "mtbf_hours": mtbf_hours,
            "mttr_hours": mttr_hours,
            "fleet_availability_pct": fleet_availability_pct,
            "planned_maintenance_pct": planned_maintenance_pct,
            "breakdown_frequency": breakdown_count,
        },
        "equipment": equipment_health,
        "upcoming_schedules": [serialize_schedule(s) for s in schedules],
    }
