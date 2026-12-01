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
    Mold,
    PurchaseOrder,
    SalesOrder,
    SimulationState,
    SimulationStatus,
    StockMovement,
    Supplier,
    WorkOrder,
)
from sectors import DEFAULT_SECTOR, get_sector_definition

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

        # 1. Suppliers & Machines
        suppliers = [Supplier(**s) for s in sector_def.get("suppliers", [])]
        db.add_all(suppliers)

        machines = [Machine(**m) for m in sector_def["machines"]]
        db.add_all(machines)

        # 2. Items (Raw Materials, Packaging, Finished Goods)
        item_by_code: dict[str, Item] = {}
        for item_cfg in sector_def["items"]:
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
