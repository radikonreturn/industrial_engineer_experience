"""Idempotent multi-sector seed module backed by the sector registry."""

from __future__ import annotations

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, engine, ensure_schema_migrations
from app.models import (
    BomItem,
    CrisisEvent,
    CrisisEventStatus,
    ExcelSubmission,
    Item,
    Machine,
    MaintenanceSchedule,
    MaintenanceWorkOrder,
    Mold,
    NonConformanceReport,
    PurchaseOrder,
    QualityInspection,
    QualityInspectionPlan,
    SalesOrder,
    SimulationState,
    SimulationStatus,
    StockMovement,
    Supplier,
    WorkOrder,
    utc_now,
)
from sectors import DEFAULT_SECTOR, get_sector_definition
from sectors.qm_pm_defaults import QM_PM_BLUEPRINTS

SCENARIO_LABEL = get_sector_definition(DEFAULT_SECTOR)["short_label"]


def get_active_sector_key(db: Session) -> str:
    """Return currently active sector key from simulation_state, defaulting to plastic_injection."""
    sim = db.scalars(select(SimulationState).limit(1)).first()
    return sim.active_sector if sim else DEFAULT_SECTOR


def ensure_simulation_state(db: Session) -> SimulationState:
    """Guarantee a singleton SimulationState and sector CrisisEvents exist."""
    sim = db.scalars(select(SimulationState).limit(1)).first()
    if sim is None:
        sector_def = get_sector_definition(DEFAULT_SECTOR)
        sim = SimulationState(
            active_sector=DEFAULT_SECTOR,
            current_day=1,
            total_days=int(sector_def.get("total_days", 10)),
            status=SimulationStatus.RUNNING,
            extra_costs=0.0,
            downtime_hours=0.0,
            scorecard_json=None,
        )
        db.add(sim)
        db.flush()

    supplier_count = db.scalar(select(func.count(Supplier.id))) or 0
    if supplier_count == 0:
        sector_def = get_sector_definition(sim.active_sector)
        for sup_cfg in sector_def.get("suppliers", []):
            db.add(Supplier(**sup_cfg))

    crisis_count = db.scalar(select(func.count(CrisisEvent.id))) or 0
    if crisis_count == 0:
        sector_def = get_sector_definition(sim.active_sector)
        for crisis_cfg in sector_def.get("crises", []):
            db.add(
                CrisisEvent(
                    sector=sector_def["key"],
                    trigger_day=crisis_cfg["trigger_day"],
                    code=crisis_cfg["code"],
                    title=crisis_cfg["title"],
                    description=crisis_cfg["description"],
                    event_type=crisis_cfg["event_type"],
                    status=CrisisEventStatus.PENDING,
                    payload_json=crisis_cfg["payload_json"],
                    selected_action=None,
                )
            )
    db.commit()
    db.refresh(sim)
    return sim


def seed_if_empty(db: Session) -> bool:
    """Populate the default pilot dataset only when the database has no items yet."""
    item_count = db.scalar(select(func.count(Item.id))) or 0
    if item_count > 0:
        ensure_simulation_state(db)
        return False
    reset_and_seed_db(db, sector=DEFAULT_SECTOR)
    return True


def reset_and_seed_db(db: Session, sector: str | None = None) -> dict:
    """Wipe all transactional & master records and seed the requested sector."""
    target_sector = sector or get_active_sector_key(db)
    sector_def = get_sector_definition(target_sector)

    try:
        # Delete in dependency-safe order to respect SQLite foreign key constraints
        db.execute(delete(NonConformanceReport))
        db.execute(delete(QualityInspection))
        db.execute(delete(QualityInspectionPlan))
        db.execute(delete(MaintenanceWorkOrder))
        db.execute(delete(MaintenanceSchedule))
        db.execute(delete(CrisisEvent))
        db.execute(delete(SimulationState))
        db.execute(delete(ExcelSubmission))
        db.execute(delete(StockMovement))
        db.execute(delete(WorkOrder))
        db.execute(delete(PurchaseOrder))
        db.execute(delete(Supplier))
        db.execute(delete(SalesOrder))
        db.execute(delete(Mold))
        db.execute(delete(BomItem))
        db.execute(delete(Machine))
        db.execute(delete(Item))
        db.flush()

        qm_pm = QM_PM_BLUEPRINTS.get(sector_def["key"], {})
        equip_meta = qm_pm.get("equipment_meta", {})

        # 1. Suppliers & Machines (enriched with PM equipment metadata)
        suppliers = [Supplier(**s) for s in sector_def.get("suppliers", [])]
        db.add_all(suppliers)
        supplier_by_code = {s.code: s for s in suppliers}

        machines: list[Machine] = []
        for m_cfg in sector_def["machines"]:
            merged = dict(m_cfg)
            merged.update(equip_meta.get(m_cfg["code"], {}))
            machines.append(Machine(**merged))
        db.add_all(machines)
        db.flush()
        machine_by_code = {m.code: m for m in machines}

        # 2. Items (Raw Materials, Packaging, Semi-Finished, Finished Goods, Spare Parts)
        item_by_code: dict[str, Item] = {}
        for item_cfg in [*sector_def["items"], *qm_pm.get("spare_parts", [])]:
            item_obj = Item(**item_cfg)
            db.add(item_obj)
            item_by_code[item_obj.code] = item_obj
        db.flush()

        # 3. Molds / Line Setups
        for mold_cfg in sector_def["molds"]:
            fg = item_by_code[mold_cfg["finished_good_code"]]
            db.add(
                Mold(
                    code=mold_cfg["code"],
                    name=mold_cfg["name"],
                    finished_good_id=fg.id,
                    cavity_count=mold_cfg["cavity_count"],
                    cycle_time_sec=mold_cfg["cycle_time_sec"],
                    setup_time_min=mold_cfg["setup_time_min"],
                    required_tonnage=mold_cfg["required_tonnage"],
                )
            )

        # 4. Bill of Materials (BOM)
        for bom_cfg in sector_def["boms"]:
            db.add(
                BomItem(
                    parent_item_id=item_by_code[bom_cfg["parent_code"]].id,
                    component_item_id=item_by_code[bom_cfg["component_code"]].id,
                    quantity_per_unit=bom_cfg["quantity_per_unit"],
                    scrap_rate=bom_cfg["scrap_rate"],
                )
            )

        # 5. Open Sales Orders
        for so_cfg in sector_def["sales_orders"]:
            db.add(
                SalesOrder(
                    order_no=so_cfg["order_no"],
                    customer_name=so_cfg["customer_name"],
                    item_id=item_by_code[so_cfg["item_code"]].id,
                    quantity=so_cfg["quantity"],
                    due_day=so_cfg["due_day"],
                    fulfilled_day=None,
                    status=so_cfg["status"],
                )
            )

        # 6. Singleton SimulationState
        db.add(
            SimulationState(
                active_sector=sector_def["key"],
                current_day=1,
                total_days=int(sector_def.get("total_days", 10)),
                status=SimulationStatus.RUNNING,
                extra_costs=0.0,
                downtime_hours=0.0,
                scorecard_json=None,
            )
        )

        # 7. Sector Crisis Events
        for crisis_cfg in sector_def.get("crises", []):
            db.add(
                CrisisEvent(
                    sector=sector_def["key"],
                    trigger_day=crisis_cfg["trigger_day"],
                    code=crisis_cfg["code"],
                    title=crisis_cfg["title"],
                    description=crisis_cfg["description"],
                    event_type=crisis_cfg["event_type"],
                    status=CrisisEventStatus.PENDING,
                    payload_json=crisis_cfg["payload_json"],
                    selected_action=None,
                )
            )

        # 8. Quality Inspection Plans & Baseline Historical QM Records
        plan_by_code: dict[str, QualityInspectionPlan] = {}
        for p_cfg in qm_pm.get("inspection_plans", []):
            item_ref = item_by_code.get(p_cfg["item_code"])
            if item_ref is None:
                continue
            plan_obj = QualityInspectionPlan(
                code=p_cfg["code"],
                item_id=item_ref.id,
                inspection_type=p_cfg["inspection_type"],
                operation_name=p_cfg["operation_name"],
                sample_size=p_cfg["sample_size"],
                frequency_note=p_cfg["frequency_note"],
                parameters_json=p_cfg["parameters_json"],
            )
            db.add(plan_obj)
            plan_by_code[plan_obj.code] = plan_obj
        db.flush()

        now = utc_now()
        for ins_cfg in qm_pm.get("baseline_inspections", []):
            item_ref = item_by_code.get(ins_cfg["item_code"])
            if item_ref is None:
                continue
            plan_ref = plan_by_code.get(ins_cfg.get("plan_code"))
            mach_ref = machine_by_code.get(ins_cfg.get("machine_code"))
            sup_ref = supplier_by_code.get(ins_cfg.get("supplier_code"))
            db.add(
                QualityInspection(
                    inspection_no=ins_cfg["inspection_no"],
                    inspection_type=ins_cfg["inspection_type"],
                    status=ins_cfg["status"],
                    item_id=item_ref.id,
                    plan_id=plan_ref.id if plan_ref else None,
                    machine_id=mach_ref.id if mach_ref else None,
                    supplier_id=sup_ref.id if sup_ref else None,
                    lot_qty=ins_cfg["lot_qty"],
                    sample_size=ins_cfg["sample_size"],
                    inspected_qty=ins_cfg["inspected_qty"],
                    approved_qty=ins_cfg["approved_qty"],
                    rejected_qty=ins_cfg["rejected_qty"],
                    defect_type=ins_cfg.get("defect_type"),
                    measurements_json=ins_cfg.get("measurements_json", []),
                    inspector_name=ins_cfg["inspector_name"],
                    notes=ins_cfg.get("notes"),
                    inspection_day=ins_cfg.get("inspection_day", 1),
                    completed_at=now,
                )
            )

        for ncr_cfg in qm_pm.get("baseline_ncrs", []):
            item_ref = item_by_code.get(ncr_cfg["item_code"])
            if item_ref is None:
                continue
            mach_ref = machine_by_code.get(ncr_cfg.get("machine_code"))
            sup_ref = supplier_by_code.get(ncr_cfg.get("supplier_code"))
            db.add(
                NonConformanceReport(
                    ncr_no=ncr_cfg["ncr_no"],
                    item_id=item_ref.id,
                    machine_id=mach_ref.id if mach_ref else None,
                    supplier_id=sup_ref.id if sup_ref else None,
                    defect_category=ncr_cfg["defect_category"],
                    severity=ncr_cfg["severity"],
                    qty_affected=ncr_cfg["qty_affected"],
                    disposition=ncr_cfg["disposition"],
                    status=ncr_cfg["status"],
                    description=ncr_cfg["description"],
                    five_why_json=ncr_cfg.get("five_why_json", []),
                    capa_action=ncr_cfg.get("capa_action"),
                    capa_owner=ncr_cfg.get("capa_owner"),
                    capa_status=ncr_cfg.get("capa_status", "VERIFIED"),
                    created_day=ncr_cfg.get("created_day", 1),
                    closed_at=now,
                )
            )

        # 9. Preventive Maintenance Schedules & Baseline PM History
        for sch_cfg in qm_pm.get("maintenance_schedules", []):
            mach_ref = machine_by_code.get(sch_cfg["machine_code"])
            if mach_ref is None:
                continue
            sp_ref = item_by_code.get(sch_cfg.get("spare_part_code"))
            db.add(
                MaintenanceSchedule(
                    code=sch_cfg["code"],
                    machine_id=mach_ref.id,
                    task_name=sch_cfg["task_name"],
                    interval_days=sch_cfg["interval_days"],
                    next_due_day=sch_cfg["next_due_day"],
                    estimated_duration_hours=sch_cfg["estimated_duration_hours"],
                    estimated_cost=sch_cfg["estimated_cost"],
                    spare_part_item_id=sp_ref.id if sp_ref else None,
                    spare_part_qty=sch_cfg.get("spare_part_qty", 0.0),
                    is_active=True,
                )
            )

        for mwo_cfg in qm_pm.get("baseline_maintenance_history", []):
            mach_ref = machine_by_code.get(mwo_cfg["machine_code"])
            if mach_ref is None:
                continue
            db.add(
                MaintenanceWorkOrder(
                    mwo_no=mwo_cfg["mwo_no"],
                    machine_id=mach_ref.id,
                    maintenance_type=mwo_cfg["maintenance_type"],
                    priority=mwo_cfg["priority"],
                    status=mwo_cfg["status"],
                    description=mwo_cfg["description"],
                    planned_start_day=mwo_cfg["planned_start_day"],
                    planned_end_day=mwo_cfg["planned_end_day"],
                    actual_start_at=now,
                    actual_end_at=now,
                    downtime_hours=mwo_cfg["downtime_hours"],
                    capacity_deducted_hours=mwo_cfg.get("capacity_deducted_hours", 0.0),
                    labor_hours=mwo_cfg["labor_hours"],
                    labor_rate=mwo_cfg.get("labor_rate", 350.0),
                    spare_parts_json=[],
                    maintenance_cost=mwo_cfg["maintenance_cost"],
                    assigned_technician=mwo_cfg["assigned_technician"],
                    created_day=mwo_cfg.get("created_day", 1),
                    completed_at=now,
                )
            )

        db.commit()
    except Exception:
        db.rollback()
        raise

    return sector_def


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    ensure_schema_migrations()
    with SessionLocal() as session:
        reset_and_seed_db(session, sector=DEFAULT_SECTOR)
    print("Database reset and seeded with active sector data.")
