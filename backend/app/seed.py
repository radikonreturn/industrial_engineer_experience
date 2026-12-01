"""Idempotent seed module for the Plastic Injection Molding 1-week pilot scenario."""

from __future__ import annotations

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, engine
from app.models import (
    BomItem,
    ExcelSubmission,
    Item,
    ItemType,
    Machine,
    MachineStatus,
    Mold,
    PurchaseOrder,
    SalesOrder,
    SalesOrderStatus,
    StockMovement,
    WorkOrder,
)

SCENARIO_LABEL = "Pilot Sektör: Plastik Enjeksiyon – Hafta 1"


def seed_if_empty(db: Session) -> bool:
    """Populate the pilot dataset only when the database has no items yet."""
    item_count = db.scalar(select(func.count(Item.id))) or 0
    if item_count > 0:
        return False
    reset_and_seed_db(db)
    return True


def reset_and_seed_db(db: Session) -> None:
    """Wipe all transactional & master records and re-seed the pilot scenario."""
    try:
        # Delete in dependency-safe order to respect SQLite foreign key constraints
        db.execute(delete(ExcelSubmission))
        db.execute(delete(StockMovement))
        db.execute(delete(WorkOrder))
        db.execute(delete(PurchaseOrder))
        db.execute(delete(SalesOrder))
        db.execute(delete(Mold))
        db.execute(delete(BomItem))
        db.execute(delete(Machine))
        db.execute(delete(Item))
        db.flush()

        # 1. Machines
        machines = [
            Machine(
                code="ENJ-01",
                name="80 Ton Enjeksiyon Presi",
                status=MachineStatus.IDLE,
                weekly_capacity_hours=120.0,
                specs={"tonnage": 80, "hourly_cost": 320, "sector": "plastic_injection"},
            ),
            Machine(
                code="ENJ-02",
                name="160 Ton Enjeksiyon Presi",
                status=MachineStatus.IDLE,
                weekly_capacity_hours=120.0,
                specs={"tonnage": 160, "hourly_cost": 450, "sector": "plastic_injection"},
            ),
            Machine(
                code="ENJ-03",
                name="250 Ton Enjeksiyon Presi",
                status=MachineStatus.IDLE,
                weekly_capacity_hours=120.0,
                specs={"tonnage": 250, "hourly_cost": 620, "sector": "plastic_injection"},
            ),
        ]
        db.add_all(machines)

        # 2. Raw Materials & Packaging
        hm_pp = Item(
            code="HM-PP",
            name="PP Granül",
            type=ItemType.RAW_MATERIAL,
            unit="kg",
            current_stock=450.0,
            safety_stock=200.0,
            unit_cost=42.0,
            specs={"polymer": "Polypropylene", "melt_flow_index": 12},
        )
        hm_abs = Item(
            code="HM-ABS",
            name="ABS Granül",
            type=ItemType.RAW_MATERIAL,
            unit="kg",
            current_stock=180.0,
            safety_stock=250.0,
            unit_cost=68.0,
            specs={"polymer": "ABS", "melt_flow_index": 18},
        )
        hm_mb = Item(
            code="HM-MB",
            name="Siyah Masterbatch Boya",
            type=ItemType.RAW_MATERIAL,
            unit="kg",
            current_stock=40.0,
            safety_stock=15.0,
            unit_cost=150.0,
            specs={"color": "RAL 9005 Siyah", "carrier": "Universal"},
        )
        amb_kl = Item(
            code="AMB-KL",
            name="Sevkiyat Kolisi",
            type=ItemType.PACKAGING,
            unit="adet",
            current_stock=120.0,
            safety_stock=50.0,
            unit_cost=25.0,
            specs={"dimensions_cm": "60x40x40", "ply": "Dopel"},
        )

        # 3. Finished Goods
        mm_klp = Item(
            code="MM-KLP",
            name="Otomotiv Kablo Klipsi",
            type=ItemType.FINISHED_GOOD,
            unit="adet",
            current_stock=0.0,
            safety_stock=2000.0,
            unit_cost=1.25,
            specs={"sector": "Otomotiv", "part_weight_g": 15},
        )
        mm_buat = Item(
            code="MM-BUAT",
            name="Elektrik Buat Kutusu",
            type=ItemType.FINISHED_GOOD,
            unit="adet",
            current_stock=0.0,
            safety_stock=500.0,
            unit_cost=8.50,
            specs={"sector": "Elektrik", "part_weight_g": 85},
        )
        mm_flt = Item(
            code="MM-FLT",
            name="Hava Filtresi Kapağı",
            type=ItemType.FINISHED_GOOD,
            unit="adet",
            current_stock=0.0,
            safety_stock=300.0,
            unit_cost=16.50,
            specs={"sector": "Otomotiv Yan Sanayi", "part_weight_g": 220},
        )

        db.add_all([hm_pp, hm_abs, hm_mb, amb_kl, mm_klp, mm_buat, mm_flt])
        db.flush()

        # 4. Molds
        molds = [
            Mold(
                code="KLP-M01",
                name="Kablo Klipsi 8 Gözlü Kalıp",
                finished_good_id=mm_klp.id,
                cavity_count=8,
                cycle_time_sec=20.0,
                setup_time_min=45.0,
                required_tonnage=80,
            ),
            Mold(
                code="BUAT-M02",
                name="Buat Kutusu 4 Gözlü Kalıp",
                finished_good_id=mm_buat.id,
                cavity_count=4,
                cycle_time_sec=35.0,
                setup_time_min=60.0,
                required_tonnage=160,
            ),
            Mold(
                code="FLT-M03",
                name="Hava Filtresi 2 Gözlü Kalıp",
                finished_good_id=mm_flt.id,
                cavity_count=2,
                cycle_time_sec=50.0,
                setup_time_min=90.0,
                required_tonnage=250,
            ),
        ]
        db.add_all(molds)

        # 5. Bill of Materials (BOM)
        bom_items = [
            # MM-KLP
            BomItem(
                parent_item_id=mm_klp.id,
                component_item_id=hm_pp.id,
                quantity_per_unit=0.015,
                scrap_rate=0.05,
            ),
            BomItem(
                parent_item_id=mm_klp.id,
                component_item_id=hm_mb.id,
                quantity_per_unit=0.001,
                scrap_rate=0.05,
            ),
            # MM-BUAT
            BomItem(
                parent_item_id=mm_buat.id,
                component_item_id=hm_abs.id,
                quantity_per_unit=0.085,
                scrap_rate=0.04,
            ),
            BomItem(
                parent_item_id=mm_buat.id,
                component_item_id=hm_mb.id,
                quantity_per_unit=0.003,
                scrap_rate=0.04,
            ),
            BomItem(
                parent_item_id=mm_buat.id,
                component_item_id=amb_kl.id,
                quantity_per_unit=0.02,
                scrap_rate=0.00,
            ),
            # MM-FLT
            BomItem(
                parent_item_id=mm_flt.id,
                component_item_id=hm_pp.id,
                quantity_per_unit=0.220,
                scrap_rate=0.03,
            ),
            BomItem(
                parent_item_id=mm_flt.id,
                component_item_id=hm_mb.id,
                quantity_per_unit=0.005,
                scrap_rate=0.03,
            ),
            BomItem(
                parent_item_id=mm_flt.id,
                component_item_id=amb_kl.id,
                quantity_per_unit=0.05,
                scrap_rate=0.00,
            ),
        ]
        db.add_all(bom_items)

        # 6. Open Sales Orders (1-Week Demand)
        sales_orders = [
            SalesOrder(
                order_no="SIP-101",
                customer_name="Otomotiv A.Ş.",
                item_id=mm_klp.id,
                quantity=25000,
                due_day=3,
                status=SalesOrderStatus.OPEN,
            ),
            SalesOrder(
                order_no="SIP-102",
                customer_name="Enerji Sistemleri Ltd.",
                item_id=mm_buat.id,
                quantity=8000,
                due_day=4,
                status=SalesOrderStatus.OPEN,
            ),
            SalesOrder(
                order_no="SIP-103",
                customer_name="Filtre Sanayi A.Ş.",
                item_id=mm_flt.id,
                quantity=4000,
                due_day=5,
                status=SalesOrderStatus.OPEN,
            ),
        ]
        db.add_all(sales_orders)

        db.commit()
    except Exception:
        db.rollback()
        raise


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        reset_and_seed_db(session)
    print("Database reset and seeded with Plastic Injection pilot data.")
