"""Simulation day progression, mid-week crisis engine, and Factory Scorecard (OEE/OTD/Cost)."""

from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models import (
    BomItem,
    CrisisEvent,
    CrisisEventStatus,
    CrisisEventType,
    ExcelSubmission,
    ExcelSubmissionStatus,
    InspectionStatus,
    Item,
    ItemType,
    Machine,
    MachineStatus,
    MaintenanceStatus,
    MaintenanceWorkOrder,
    Mold,
    PurchaseOrder,
    PurchaseOrderStatus,
    QualityInspection,
    SalesOrder,
    SalesOrderStatus,
    SimulationState,
    SimulationStatus,
    StockMovement,
    WorkOrder,
    WorkOrderStatus,
)
from app.schemas import (
    CostBreakdown,
    CrisisEventRead,
    CrisisOption,
    FactoryScorecard,
    OeeBreakdown,
    OrderOtdItem,
    SectorInfo,
    SimulationStateRead,
)
from app.seed import ensure_simulation_state, reset_and_seed_db
from app.services import calculate_estimated_hours
from sectors import get_sector_definition, list_sectors

LATE_ORDER_PENALTY_TL = 15000.0
BASELINE_MACHINE_WEEKLY_HOURS = 120.0


def _serialize_crisis(crisis: CrisisEvent) -> CrisisEventRead:
    raw_options = crisis.payload_json.get("options", [])
    options = [CrisisOption(**opt) for opt in raw_options]
    return CrisisEventRead(
        id=crisis.id,
        sector=crisis.sector,
        trigger_day=crisis.trigger_day,
        code=crisis.code,
        title=crisis.title,
        description=crisis.description,
        event_type=crisis.event_type,
        status=crisis.status,
        payload_json=crisis.payload_json,
        selected_action=crisis.selected_action,
        options=options,
    )


def _letter_grade(final_score: float) -> str:
    if final_score >= 90.0:
        return "A+ (Mükemmel)"
    if final_score >= 80.0:
        return "A (Çok İyi)"
    if final_score >= 70.0:
        return "B (İyi)"
    if final_score >= 60.0:
        return "C (Geliştirilmeli)"
    return "F (Başarısız)"


def compute_factory_scorecard(db: Session, sim: SimulationState) -> FactoryScorecard:
    """Calculate OTD, OEE, Total Cost breakdown, ERP score, and Combined Final Score."""
    sector_def = get_sector_definition(sim.active_sector)

    sales_orders = db.scalars(
        select(SalesOrder)
        .options(joinedload(SalesOrder.item))
        .order_by(SalesOrder.due_day, SalesOrder.order_no)
    ).all()
    machines = db.scalars(select(Machine).order_by(Machine.code)).all()
    molds = db.scalars(select(Mold)).all()
    mold_by_fg = {m.finished_good_id: m for m in molds}

    completed_wos = db.scalars(
        select(WorkOrder)
        .options(joinedload(WorkOrder.machine), joinedload(WorkOrder.item))
        .where(WorkOrder.status == WorkOrderStatus.COMPLETED)
    ).all()

    # 1. OTD (On-Time Delivery %)
    orders_audit: list[OrderOtdItem] = []
    on_time_orders = 0
    late_or_unfulfilled_count = 0

    for so in sales_orders:
        is_on_time = (
            so.status == SalesOrderStatus.FULFILLED
            and so.fulfilled_day is not None
            and so.fulfilled_day <= so.due_day
        )
        if is_on_time:
            on_time_orders += 1
        else:
            late_or_unfulfilled_count += 1

        orders_audit.append(
            OrderOtdItem(
                order_no=so.order_no,
                customer_name=so.customer_name,
                item_code=so.item.code,
                quantity=so.quantity,
                due_day=so.due_day,
                fulfilled_day=so.fulfilled_day,
                status=so.status.value,
                on_time=is_on_time,
            )
        )

    total_orders = len(sales_orders)
    otd_pct = round((on_time_orders / total_orders) * 100.0, 1) if total_orders else 100.0

    # 2. OEE = Availability x Performance x Quality
    planned_capacity_hours = round(sum(m.base_capacity_hours for m in machines), 2)
    availability_ratio = (
        max(0.0, min(1.0, (planned_capacity_hours - sim.downtime_hours) / planned_capacity_hours))
        if planned_capacity_hours > 0
        else 1.0
    )

    bom_items = db.scalars(
        select(BomItem).options(joinedload(BomItem.component_item))
    ).all()
    bom_by_parent: dict[int, list[BomItem]] = {}
    scrap_by_parent: dict[int, list[float]] = {}
    for b in bom_items:
        bom_by_parent.setdefault(b.parent_item_id, []).append(b)
        scrap_by_parent.setdefault(b.parent_item_id, []).append(b.scrap_rate)

    def _accumulate_required_hours(item_id: int, qty: float) -> float:
        hours = 0.0
        mold = mold_by_fg.get(item_id)
        if mold and qty > 0:
            hours += calculate_estimated_hours(int(round(qty)), mold)
        for b in bom_by_parent.get(item_id, []):
            if b.component_item.type == ItemType.SEMI_FINISHED:
                child_qty = b.quantity_per_unit * (1.0 + b.scrap_rate) * qty
                hours += _accumulate_required_hours(b.component_item_id, child_qty)
        return hours

    required_production_hours = round(
        sum(_accumulate_required_hours(so.item_id, so.quantity) for so in sales_orders), 2
    )

    completed_production_hours = round(
        sum(wo.estimated_hours for wo in completed_wos), 2
    )
    performance_ratio = (
        min(1.0, completed_production_hours / required_production_hours)
        if required_production_hours > 0
        else 0.0
    )

    # Quality yield from completed WOs scrap + real completed QualityInspection FPY
    completed_inspections = db.scalars(
        select(QualityInspection).where(
            QualityInspection.status != InspectionStatus.PENDING,
            QualityInspection.inspected_qty > 0,
        )
    ).all()
    if completed_wos:
        weighted_yield_sum = 0.0
        total_qty_completed = 0
        for wo in completed_wos:
            rates = scrap_by_parent.get(wo.item_id, [0.03])
            avg_scrap = sum(rates) / len(rates) if rates else 0.03
            actual_wo_scrap = (
                wo.scrap_qty / wo.planned_qty if wo.planned_qty > 0 and wo.scrap_qty > 0 else avg_scrap
            )
            weighted_yield_sum += max(0.0, 1.0 - actual_wo_scrap) * wo.planned_qty
            total_qty_completed += wo.planned_qty
        quality_ratio = (
            weighted_yield_sum / total_qty_completed if total_qty_completed > 0 else 0.96
        )
    elif completed_inspections:
        tot_ins = sum(i.inspected_qty for i in completed_inspections)
        tot_app = sum(i.approved_qty for i in completed_inspections)
        quality_ratio = (tot_app / tot_ins) if tot_ins > 0 else 0.96
    else:
        quality_ratio = 0.96

    oee_pct = round(availability_ratio * performance_ratio * quality_ratio * 100.0, 1)

    oee_breakdown = OeeBreakdown(
        availability_pct=round(availability_ratio * 100.0, 1),
        performance_pct=round(performance_ratio * 100.0, 1),
        quality_pct=round(quality_ratio * 100.0, 1),
        oee_pct=oee_pct,
        planned_capacity_hours=planned_capacity_hours,
        downtime_hours=round(sim.downtime_hours, 2),
        completed_production_hours=completed_production_hours,
        required_production_hours=required_production_hours,
    )

    # 3. Cost Breakdown (TL) — integrates real PM Maintenance Work Order costs
    consumption_movements = db.scalars(
        select(StockMovement)
        .options(joinedload(StockMovement.item))
        .where(StockMovement.reason == "WO_CONSUMPTION")
    ).all()
    material_cost = round(
        sum(
            abs(mv.change_qty) * mv.item.unit_cost
            for mv in consumption_movements
            if mv.item.type in (ItemType.RAW_MATERIAL, ItemType.PACKAGING)
        ),
        2,
    )
    machine_operating_cost = round(
        sum(
            wo.estimated_hours
            * float(wo.machine.specs.get("hourly_cost", 400))
            * (1.5 if wo.machine.overtime_enabled else 1.0)
            for wo in completed_wos
        ),
        2,
    )
    completed_mwos = db.scalars(
        select(MaintenanceWorkOrder).where(
            MaintenanceWorkOrder.status == MaintenanceStatus.COMPLETED
        )
    ).all()
    maintenance_cost = round(sum(m.maintenance_cost for m in completed_mwos), 2)
    crisis_extra_cost = round(sim.extra_costs, 2)
    late_delivery_penalty = round(late_or_unfulfilled_count * LATE_ORDER_PENALTY_TL, 2)
    total_cost = round(
        material_cost
        + machine_operating_cost
        + maintenance_cost
        + crisis_extra_cost
        + late_delivery_penalty,
        2,
    )

    costs = CostBreakdown(
        material_consumption_cost=material_cost,
        machine_operating_cost=machine_operating_cost,
        maintenance_cost=maintenance_cost,
        crisis_extra_cost=crisis_extra_cost,
        late_delivery_penalty=late_delivery_penalty,
        total_cost=total_cost,
    )

    # 4. ERP Execution Score (0-100)
    raw_items = db.scalars(
        select(Item).where(Item.type.in_([ItemType.RAW_MATERIAL, ItemType.PACKAGING]))
    ).all()
    critical_raw_remaining = sum(1 for i in raw_items if i.current_stock < i.safety_stock)

    discipline_score = max(
        0.0,
        100.0 - (critical_raw_remaining * 5.0) - (late_or_unfulfilled_count * 10.0),
    )
    erp_score = round(
        min(100.0, (0.50 * otd_pct) + (0.30 * oee_pct) + (0.20 * discipline_score)),
        1,
    )

    # 5. Integrate Phase 2 Excel Planning Score (best graded submission in sandbox)
    best_excel_score = db.scalar(
        select(func.max(ExcelSubmission.score)).where(
            ExcelSubmission.status == ExcelSubmissionStatus.GRADED
        )
    )
    excel_score = round(float(best_excel_score), 1) if best_excel_score is not None else None

    if excel_score is not None:
        final_score = round((0.40 * excel_score) + (0.60 * erp_score), 1)
        excel_note = None
    else:
        final_score = round(0.60 * erp_score, 1)
        excel_note = (
            "Excel Planlama modülünden henüz puanlanmış bir gönderim yapılmadığı için "
            "(%40 ağırlık) final puana yalnızca ERP uygulama performansı (%60) yansıtıldı."
        )

    crises = db.scalars(select(CrisisEvent).order_by(CrisisEvent.trigger_day)).all()
    crises_handled = sum(1 for c in crises if c.status == CrisisEventStatus.RESOLVED)

    return FactoryScorecard(
        sector_key=sector_def["key"],
        sector_name=sector_def["name"],
        otd_pct=otd_pct,
        on_time_orders=on_time_orders,
        total_orders=total_orders,
        oee=oee_breakdown,
        costs=costs,
        erp_score=erp_score,
        excel_score=excel_score,
        final_score=final_score,
        grade=_letter_grade(final_score),
        passed=final_score >= 70.0,
        excel_note=excel_note,
        critical_raw_materials_remaining=critical_raw_remaining,
        orders_audit=orders_audit,
        crises_handled=crises_handled,
        total_crises=len(crises),
    )


def get_simulation_state(db: Session) -> SimulationStateRead:
    """Return full simulation state, active crises, and live/final scorecard."""
    sim = ensure_simulation_state(db)
    sector_def = get_sector_definition(sim.active_sector)
    crises = db.scalars(
        select(CrisisEvent)
        .where(CrisisEvent.sector == sim.active_sector)
        .order_by(CrisisEvent.trigger_day, CrisisEvent.id)
    ).all()

    serialized_crises = [_serialize_crisis(c) for c in crises]
    active_crises = [c for c in serialized_crises if c.status == CrisisEventStatus.ACTIVE]

    final_scorecard = (
        FactoryScorecard(**sim.scorecard_json)
        if sim.status == SimulationStatus.COMPLETED and sim.scorecard_json
        else None
    )
    live_preview = (
        compute_factory_scorecard(db, sim)
        if sim.status == SimulationStatus.RUNNING
        else final_scorecard
    )

    return SimulationStateRead(
        active_sector=sector_def["key"],
        sector_name=sector_def["name"],
        sector_short_label=sector_def["short_label"],
        mission_summary=sector_def["mission_summary"],
        available_sectors=[SectorInfo(**s) for s in list_sectors()],
        current_day=sim.current_day,
        max_days=sim.total_days,
        status=sim.status,
        extra_costs=round(sim.extra_costs, 2),
        downtime_hours=round(sim.downtime_hours, 2),
        active_crises=active_crises,
        all_crises=serialized_crises,
        scorecard=final_scorecard,
        live_preview=live_preview,
    )


def advance_simulation_day(db: Session) -> SimulationStateRead:
    """Advance simulation by one day (1->5), mark overdue orders LATE, and trigger crises."""
    sim = ensure_simulation_state(db)

    if sim.status == SimulationStatus.COMPLETED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Simülasyon tamamlandı. Yeni bir hafta başlatmak için Sandbox'ı sıfırlayın.",
        )

    unresolved_active = db.scalars(
        select(CrisisEvent).where(
            CrisisEvent.sector == sim.active_sector,
            CrisisEvent.status == CrisisEventStatus.ACTIVE,
        )
    ).all()
    if unresolved_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Aktif kriz çözülmeden bir sonraki güne geçilemez. "
                f"Önce {unresolved_active[0].code} krizine müdahale edin."
            ),
        )

    if sim.current_day >= sim.total_days:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Planlama döneminin son günündesiniz (Gün {sim.total_days}). "
                "Sonuçları görmek için 'Dönemi Bitir' butonunu kullanın."
            ),
        )

    try:
        sim.current_day += 1

        # Mark overdue OPEN orders as LATE
        overdue_orders = db.scalars(
            select(SalesOrder).where(
                SalesOrder.status == SalesOrderStatus.OPEN,
                SalesOrder.due_day < sim.current_day,
            )
        ).all()
        for so in overdue_orders:
            so.status = SalesOrderStatus.LATE

        # Trigger pending crises scheduled for this day
        due_crises = db.scalars(
            select(CrisisEvent).where(
                CrisisEvent.sector == sim.active_sector,
                CrisisEvent.status == CrisisEventStatus.PENDING,
                CrisisEvent.trigger_day == sim.current_day,
            )
        ).all()

        for crisis in due_crises:
            crisis.status = CrisisEventStatus.ACTIVE
            if crisis.event_type == CrisisEventType.MACHINE_BREAKDOWN:
                machine_code = crisis.payload_json.get("machine_code")
                loss_hours = float(crisis.payload_json.get("capacity_loss_hours", 0.0))
                machine = db.scalars(
                    select(Machine).where(Machine.code == machine_code)
                ).first()
                if machine is not None:
                    machine.weekly_capacity_hours = max(
                        0.0, round(machine.weekly_capacity_hours - loss_hours, 2)
                    )
                    machine.status = MachineStatus.MAINTENANCE
                sim.downtime_hours = round(sim.downtime_hours + loss_hours, 2)

        db.commit()
    except Exception:
        db.rollback()
        raise

    return get_simulation_state(db)


def resolve_crisis_event(
    db: Session, crisis_id: int, action_key: str
) -> SimulationStateRead:
    """Apply the student's chosen mitigation option for an ACTIVE crisis event."""
    sim = ensure_simulation_state(db)
    crisis = db.get(CrisisEvent, crisis_id)
    if crisis is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kriz kaydı bulunamadı.",
        )

    if crisis.status != CrisisEventStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{crisis.code} krizi şu anda aktif değil.",
        )

    options = {opt["key"]: opt for opt in crisis.payload_json.get("options", [])}
    if action_key not in options:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Geçersiz kriz müdahale seçeneği.",
        )

    chosen = options[action_key]

    try:
        if crisis.event_type == CrisisEventType.MACHINE_BREAKDOWN:
            machine_code = crisis.payload_json["machine_code"]
            loss_hours = float(crisis.payload_json.get("capacity_loss_hours", 24.0))
            repair_cost = float(crisis.payload_json.get("repair_cost", 0.0))
            reduced_downtime = float(
                crisis.payload_json.get("reduced_downtime_hours", 6.0)
            )
            machine = db.scalars(
                select(Machine).where(Machine.code == machine_code)
            ).first()

            if action_key == "option_a":
                # Express repair: pay repair_cost, restore weekly capacity, reduce downtime
                sim.extra_costs = round(sim.extra_costs + repair_cost, 2)
                sim.downtime_hours = max(
                    0.0, round(sim.downtime_hours - (loss_hours - reduced_downtime), 2)
                )
                if machine is not None:
                    machine.weekly_capacity_hours = round(
                        machine.weekly_capacity_hours + loss_hours, 2
                    )

            # Restore machine operational status from MAINTENANCE -> IDLE/RUNNING
            if machine is not None:
                running_wos = (
                    db.scalar(
                        select(func.count(WorkOrder.id)).where(
                            WorkOrder.machine_id == machine.id,
                            WorkOrder.status == WorkOrderStatus.IN_PROGRESS,
                        )
                    )
                    or 0
                )
                machine.status = (
                    MachineStatus.RUNNING if running_wos > 0 else MachineStatus.IDLE
                )

        elif crisis.event_type == CrisisEventType.URGENT_ORDER:
            if action_key == "option_a":
                item_code = crisis.payload_json["item_code"]
                item = db.scalars(select(Item).where(Item.code == item_code)).first()
                if item is None:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Acil sipariş mamulü ({item_code}) bulunamadı.",
                    )
                order_no = crisis.payload_json["order_no"]
                existing = db.scalars(
                    select(SalesOrder).where(SalesOrder.order_no == order_no)
                ).first()
                if existing is None:
                    db.add(
                        SalesOrder(
                            order_no=order_no,
                            customer_name=crisis.payload_json["customer_name"],
                            item_id=item.id,
                            quantity=int(crisis.payload_json["quantity"]),
                            due_day=int(crisis.payload_json["due_day"]),
                            fulfilled_day=None,
                            status=SalesOrderStatus.OPEN,
                        )
                    )
            else:
                penalty = float(crisis.payload_json.get("decline_penalty", 8000.0))
                sim.extra_costs = round(sim.extra_costs + penalty, 2)

        elif crisis.event_type == CrisisEventType.SUPPLIER_DELAY:
            item_code = crisis.payload_json["item_code"]
            item = db.scalars(select(Item).where(Item.code == item_code)).first()
            if action_key == "option_a" and item is not None:
                expedite_qty = float(crisis.payload_json.get("expedite_qty", 400.0))
                expedite_cost = float(crisis.payload_json.get("expedite_cost", 11000.0))
                item.current_stock = round(item.current_stock + expedite_qty, 4)
                sim.extra_costs = round(sim.extra_costs + expedite_cost, 2)
                db.add(
                    StockMovement(
                        item_id=item.id,
                        change_qty=expedite_qty,
                        reason="PO_RECEIPT",
                        reference_no=crisis.code,
                    )
                )
            elif action_key == "option_b" and item is not None:
                delay_days = int(crisis.payload_json.get("delay_days", 2))
                open_pos = db.scalars(
                    select(PurchaseOrder).where(
                        PurchaseOrder.item_id == item.id,
                        PurchaseOrder.status == PurchaseOrderStatus.ORDERED,
                    )
                ).all()
                for po in open_pos:
                    po.lead_time_days += delay_days

        elif crisis.event_type in (
            CrisisEventType.QUALITY_EVENT,
            CrisisEventType.MAINTENANCE_EVENT,
        ):
            from services.qm_pm_events import resolve_qm_pm_crisis

            resolve_qm_pm_crisis(db, sim, crisis, action_key)

        crisis.status = CrisisEventStatus.RESOLVED
        crisis.selected_action = chosen["label"]
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise

    return get_simulation_state(db)


def finish_simulation_week(db: Session) -> SimulationStateRead:
    """Finalize the 5-day week, mark remaining open orders LATE, and persist the Scorecard."""
    sim = ensure_simulation_state(db)

    unresolved_active = db.scalars(
        select(CrisisEvent).where(
            CrisisEvent.sector == sim.active_sector,
            CrisisEvent.status == CrisisEventStatus.ACTIVE,
        )
    ).all()
    if unresolved_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Haftayı bitirmeden önce aktif krizi çözmeniz gerekiyor: "
                f"{unresolved_active[0].code}"
            ),
        )

    try:
        remaining_open = db.scalars(
            select(SalesOrder).where(SalesOrder.status == SalesOrderStatus.OPEN)
        ).all()
        for so in remaining_open:
            so.status = SalesOrderStatus.LATE

        sim.current_day = sim.total_days
        sim.status = SimulationStatus.COMPLETED
        db.flush()

        scorecard = compute_factory_scorecard(db, sim)
        sim.scorecard_json = scorecard.model_dump()
        db.commit()
    except Exception:
        db.rollback()
        raise

    return get_simulation_state(db)


def switch_active_sector(db: Session, sector_key: str) -> SimulationStateRead:
    """Switch sandbox to another registered sector and re-seed fresh data."""
    try:
        get_sector_definition(sector_key)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Geçersiz sektör seçimi: {sector_key}",
        ) from exc

    reset_and_seed_db(db, sector=sector_key)
    return get_simulation_state(db)
