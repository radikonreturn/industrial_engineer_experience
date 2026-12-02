"""Quality Management (QM) business logic: Inspections, Quarantine, NCR/CAPA, SPC, and Pareto."""

from __future__ import annotations

import math
from typing import Any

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
    InspectionPlanCreate,
    InspectionPlanRead,
    NcrAnalysisUpdate,
    NcrDispositionRequest,
    NcrRead,
    PurchaseOrderCreate,
    QualityInspectionCreate,
    QualityInspectionRead,
    QualityInspectionRecord,
)
from app.services import (
    calculate_estimated_hours,
    create_purchase_order,
    get_machine_allocated_hours,
)

# Standard ASTM / Montgomery SPC constants by subgroup size n
SPC_CONSTANTS: dict[int, tuple[float, float, float]] = {
    2: (1.880, 0.0, 3.267),
    3: (1.023, 0.0, 2.574),
    4: (0.729, 0.0, 2.282),
    5: (0.577, 0.0, 2.114),
    6: (0.483, 0.0, 2.004),
    7: (0.419, 0.076, 1.924),
    8: (0.373, 0.136, 1.864),
    9: (0.337, 0.184, 1.816),
    10: (0.308, 0.223, 1.777),
}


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


def serialize_plan(plan: QualityInspectionPlan) -> InspectionPlanRead:
    return InspectionPlanRead(
        id=plan.id,
        code=plan.code,
        item_id=plan.item_id,
        item_code=plan.item.code,
        item_name=plan.item.name,
        inspection_type=plan.inspection_type,
        operation_name=plan.operation_name,
        sample_size=plan.sample_size,
        frequency_note=plan.frequency_note,
        parameters_json=plan.parameters_json or [],
    )


def serialize_inspection(ins: QualityInspection) -> QualityInspectionRead:
    return QualityInspectionRead(
        id=ins.id,
        inspection_no=ins.inspection_no,
        inspection_type=ins.inspection_type,
        status=ins.status,
        item_id=ins.item_id,
        item_code=ins.item.code,
        item_name=ins.item.name,
        item_unit=ins.item.unit,
        plan_id=ins.plan_id,
        plan_code=ins.plan.code if ins.plan else None,
        work_order_id=ins.work_order_id,
        work_order_no=ins.work_order.wo_no if ins.work_order else None,
        purchase_order_id=ins.purchase_order_id,
        purchase_order_no=ins.purchase_order.po_no if ins.purchase_order else None,
        machine_id=ins.machine_id,
        machine_code=ins.machine.code if ins.machine else None,
        supplier_id=ins.supplier_id,
        supplier_name=ins.supplier.name if ins.supplier else None,
        lot_qty=round(ins.lot_qty, 4),
        sample_size=ins.sample_size,
        inspected_qty=round(ins.inspected_qty, 4),
        approved_qty=round(ins.approved_qty, 4),
        rejected_qty=round(ins.rejected_qty, 4),
        defect_type=ins.defect_type,
        measurements_json=ins.measurements_json or [],
        inspector_name=ins.inspector_name,
        notes=ins.notes,
        inspection_day=ins.inspection_day,
        created_at=ins.created_at,
        completed_at=ins.completed_at,
    )


def serialize_ncr(ncr: NonConformanceReport) -> NcrRead:
    return NcrRead(
        id=ncr.id,
        ncr_no=ncr.ncr_no,
        inspection_id=ncr.inspection_id,
        item_id=ncr.item_id,
        item_code=ncr.item.code,
        item_name=ncr.item.name,
        item_unit=ncr.item.unit,
        work_order_id=ncr.work_order_id,
        rework_work_order_id=ncr.rework_work_order_id,
        machine_id=ncr.machine_id,
        machine_code=ncr.machine.code if ncr.machine else None,
        supplier_id=ncr.supplier_id,
        supplier_name=ncr.supplier.name if ncr.supplier else None,
        defect_category=ncr.defect_category,
        severity=ncr.severity,
        qty_affected=round(ncr.qty_affected, 4),
        disposition=ncr.disposition,
        status=ncr.status,
        description=ncr.description,
        five_why_json=ncr.five_why_json or [],
        capa_action=ncr.capa_action,
        capa_owner=ncr.capa_owner,
        capa_status=ncr.capa_status,
        created_day=ncr.created_day,
        created_at=ncr.created_at,
        closed_at=ncr.closed_at,
    )


def list_inspection_plans(db: Session) -> list[InspectionPlanRead]:
    plans = db.scalars(
        select(QualityInspectionPlan)
        .options(joinedload(QualityInspectionPlan.item))
        .order_by(QualityInspectionPlan.code)
    ).all()
    return [serialize_plan(p) for p in plans]


def create_inspection_plan(
    db: Session, payload: InspectionPlanCreate
) -> InspectionPlanRead:
    item = db.get(Item, payload.item_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Muayene planı için seçilen ürün bulunamadı.",
        )

    code = _next_code(db, QualityInspectionPlan, QualityInspectionPlan.code, "KP", start=101)
    plan = QualityInspectionPlan(
        code=code,
        item_id=item.id,
        inspection_type=payload.inspection_type,
        operation_name=payload.operation_name,
        sample_size=payload.sample_size,
        frequency_note=payload.frequency_note,
        parameters_json=payload.parameters_json,
    )
    db.add(plan)
    db.commit()

    loaded = db.scalars(
        select(QualityInspectionPlan)
        .options(joinedload(QualityInspectionPlan.item))
        .where(QualityInspectionPlan.id == plan.id)
    ).one()
    return serialize_plan(loaded)


def list_inspections(
    db: Session,
    inspection_type: InspectionType | None = None,
    status_filter: InspectionStatus | None = None,
) -> list[QualityInspectionRead]:
    stmt = (
        select(QualityInspection)
        .options(
            joinedload(QualityInspection.item),
            joinedload(QualityInspection.plan),
            joinedload(QualityInspection.work_order),
            joinedload(QualityInspection.purchase_order),
            joinedload(QualityInspection.machine),
            joinedload(QualityInspection.supplier),
        )
        .order_by(QualityInspection.created_at.desc(), QualityInspection.id.desc())
    )
    if inspection_type is not None:
        stmt = stmt.where(QualityInspection.inspection_type == inspection_type)
    if status_filter is not None:
        stmt = stmt.where(QualityInspection.status == status_filter)
    records = db.scalars(stmt).all()
    return [serialize_inspection(r) for r in records]


def create_inspection(
    db: Session, payload: QualityInspectionCreate
) -> QualityInspectionRead:
    item = db.get(Item, payload.item_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kalite muayenesi için seçilen malzeme bulunamadı.",
        )

    # Prevent duplicate pending inspection for the same PO or WO
    if payload.purchase_order_id is not None:
        dup_po = db.scalars(
            select(QualityInspection).where(
                QualityInspection.purchase_order_id == payload.purchase_order_id,
                QualityInspection.status == InspectionStatus.PENDING,
            )
        ).first()
        if dup_po is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Bu satın alma siparişi için zaten bekleyen bir giriş muayenesi ({dup_po.inspection_no}) mevcut.",
            )

    if payload.work_order_id is not None and payload.inspection_type == InspectionType.FINAL:
        dup_wo = db.scalars(
            select(QualityInspection).where(
                QualityInspection.work_order_id == payload.work_order_id,
                QualityInspection.inspection_type == InspectionType.FINAL,
                QualityInspection.status == InspectionStatus.PENDING,
            )
        ).first()
        if dup_wo is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Bu iş emri için zaten bekleyen bir final muayenesi ({dup_wo.inspection_no}) mevcut.",
            )

    plan_id = payload.plan_id
    if plan_id is None:
        matched_plan = db.scalars(
            select(QualityInspectionPlan).where(
                QualityInspectionPlan.item_id == item.id,
                QualityInspectionPlan.inspection_type == payload.inspection_type,
            )
        ).first()
        if matched_plan is not None:
            plan_id = matched_plan.id

    ins_no = _next_code(db, QualityInspection, QualityInspection.inspection_no, "KLT", start=101)
    ins = QualityInspection(
        inspection_no=ins_no,
        inspection_type=payload.inspection_type,
        status=InspectionStatus.PENDING,
        item_id=item.id,
        plan_id=plan_id,
        work_order_id=payload.work_order_id,
        purchase_order_id=payload.purchase_order_id,
        machine_id=payload.machine_id,
        supplier_id=payload.supplier_id,
        lot_qty=round(payload.lot_qty, 4),
        sample_size=payload.sample_size,
        inspected_qty=0.0,
        approved_qty=0.0,
        rejected_qty=0.0,
        inspector_name=payload.inspector_name,
        notes=payload.notes,
        inspection_day=_current_day(db),
    )
    db.add(ins)
    db.commit()

    loaded = db.scalars(
        select(QualityInspection)
        .options(
            joinedload(QualityInspection.item),
            joinedload(QualityInspection.plan),
            joinedload(QualityInspection.work_order),
            joinedload(QualityInspection.purchase_order),
            joinedload(QualityInspection.machine),
            joinedload(QualityInspection.supplier),
        )
        .where(QualityInspection.id == ins.id)
    ).one()
    return serialize_inspection(loaded)


def _create_ncr_for_rejection(
    db: Session,
    ins: QualityInspection,
    qty_rejected: float,
    defect_category: str,
    description: str,
) -> NonConformanceReport:
    ncr_no = _next_code(db, NonConformanceReport, NonConformanceReport.ncr_no, "NCR", start=101)
    ratio = qty_rejected / ins.lot_qty if ins.lot_qty > 0 else 0.0
    if ratio >= 0.15:
        sev = NcrSeverity.CRITICAL
    elif ratio >= 0.08:
        sev = NcrSeverity.HIGH
    elif ratio >= 0.03:
        sev = NcrSeverity.MEDIUM
    else:
        sev = NcrSeverity.LOW

    ncr = NonConformanceReport(
        ncr_no=ncr_no,
        inspection_id=ins.id,
        item_id=ins.item_id,
        work_order_id=ins.work_order_id,
        machine_id=ins.machine_id,
        supplier_id=ins.supplier_id,
        defect_category=defect_category,
        severity=sev,
        qty_affected=round(qty_rejected, 4),
        disposition=NcrDisposition.QUARANTINE,
        status=NcrStatus.OPEN,
        description=description,
        five_why_json=[],
        capa_status="OPEN",
        created_day=_current_day(db),
    )
    db.add(ncr)
    return ncr


def record_inspection_result(
    db: Session, inspection_id: int, payload: QualityInspectionRecord
) -> QualityInspectionRead:
    """Evaluate a PENDING inspection, release approved stock, quarantine rejects, and log NCR."""
    ins = db.scalars(
        select(QualityInspection)
        .options(
            joinedload(QualityInspection.item),
            joinedload(QualityInspection.plan),
            joinedload(QualityInspection.work_order),
            joinedload(QualityInspection.purchase_order),
            joinedload(QualityInspection.machine),
            joinedload(QualityInspection.supplier),
        )
        .where(QualityInspection.id == inspection_id)
    ).first()
    if ins is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kalite muayene kaydı bulunamadı.",
        )

    if ins.status != InspectionStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{ins.inspection_no} numaralı muayene zaten sonuçlandırılmış.",
        )

    if round(payload.approved_qty + payload.rejected_qty, 4) > round(ins.lot_qty + 1e-6, 4):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Onaylanan ({payload.approved_qty}) + Reddedilen ({payload.rejected_qty}) miktar, "
                f"parti miktarını ({ins.lot_qty}) aşamaz."
            ),
        )

    # Validate measurements against LSL/USL if present
    processed_measurements: list[dict[str, Any]] = []
    for m in payload.measurements_json:
        entry = dict(m)
        samples = entry.get("samples")
        lsl = entry.get("lsl")
        usl = entry.get("usl")
        if isinstance(samples, list) and samples:
            mean_val = sum(float(x) for x in samples) / len(samples)
            entry["measured_value"] = round(mean_val, 4)
            if lsl is not None and usl is not None:
                entry["in_spec"] = all(float(lsl) <= float(x) <= float(usl) for x in samples)
        elif entry.get("measured_value") is not None and lsl is not None and usl is not None:
            mv = float(entry["measured_value"])
            entry["in_spec"] = float(lsl) <= mv <= float(usl)
        processed_measurements.append(entry)

    try:
        item = ins.item
        approved = round(payload.approved_qty, 4)
        rejected = round(payload.rejected_qty, 4)

        if rejected == 0 and approved > 0:
            ins.status = InspectionStatus.PASSED
        elif approved == 0 and rejected > 0:
            ins.status = InspectionStatus.FAILED
        elif approved > 0 and rejected > 0:
            ins.status = InspectionStatus.PARTIAL
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Onaylanan veya reddedilen miktar sıfırdan büyük olmalıdır.",
            )

        ins.inspected_qty = round(payload.inspected_qty, 4)
        ins.approved_qty = approved
        ins.rejected_qty = rejected
        ins.defect_type = payload.defect_type
        ins.measurements_json = processed_measurements
        ins.inspector_name = payload.inspector_name
        ins.notes = payload.notes
        ins.completed_at = utc_now()

        # ERP Inventory Flow for INCOMING and FINAL inspections
        if ins.inspection_type in (InspectionType.INCOMING, InspectionType.FINAL):
            # 1. Release approved quantity from pending_qc_stock -> current_stock
            if approved > 0:
                if item.pending_qc_stock >= approved - 1e-6:
                    item.pending_qc_stock = max(0.0, round(item.pending_qc_stock - approved, 4))
                    item.current_stock = round(item.current_stock + approved, 4)
                    db.add(
                        StockMovement(
                            item_id=item.id,
                            change_qty=approved,
                            reason="QC_RELEASE",
                            reference_no=ins.inspection_no,
                        )
                    )

            # 2. Move rejected quantity into quarantine_stock (excluded from usable current_stock)
            if rejected > 0:
                if item.pending_qc_stock >= rejected - 1e-6:
                    item.pending_qc_stock = max(0.0, round(item.pending_qc_stock - rejected, 4))
                elif item.current_stock >= rejected - 1e-6:
                    item.current_stock = max(0.0, round(item.current_stock - rejected, 4))
                    db.add(
                        StockMovement(
                            item_id=item.id,
                            change_qty=-rejected,
                            reason="QC_QUARANTINE",
                            reference_no=ins.inspection_no,
                        )
                    )
                item.quarantine_stock = round(item.quarantine_stock + rejected, 4)
                if item.pending_qc_stock >= 0:
                    db.add(
                        StockMovement(
                            item_id=item.id,
                            change_qty=0.0,
                            reason="QC_QUARANTINE",
                            reference_no=ins.inspection_no,
                        )
                    )

            # Update linked Work Order QC status for FINAL inspections
            if ins.inspection_type == InspectionType.FINAL and ins.work_order is not None:
                ins.work_order.qc_status = (
                    "PASSED" if ins.status == InspectionStatus.PASSED else "FAILED"
                )
                ins.work_order.good_qty = int(round(approved))
                ins.work_order.scrap_qty = int(round(rejected))

        elif ins.inspection_type == InspectionType.IN_PROCESS:
            if rejected > 0 and ins.work_order is not None:
                ins.work_order.scrap_qty += int(round(rejected))
                item.quarantine_stock = round(item.quarantine_stock + rejected, 4)

        # Auto-open NCR whenever rejected_qty > 0
        if rejected > 0:
            defect_cat = payload.defect_type or (
                "Hammadde Nem / Kirlilik"
                if ins.inspection_type == InspectionType.INCOMING
                else "Boyutsal Sapma"
            )
            _create_ncr_for_rejection(
                db=db,
                ins=ins,
                qty_rejected=rejected,
                defect_category=defect_cat,
                description=(
                    f"{ins.inspection_no} ({ins.inspection_type.value}) muayenesinde "
                    f"{rejected:g} {item.unit} {item.code} reddedilerek karantinaya alındı."
                ),
            )

        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise

    db.refresh(ins)
    return serialize_inspection(ins)


def list_ncrs(db: Session) -> list[NcrRead]:
    ncrs = db.scalars(
        select(NonConformanceReport)
        .options(
            joinedload(NonConformanceReport.item),
            joinedload(NonConformanceReport.machine),
            joinedload(NonConformanceReport.supplier),
        )
        .order_by(NonConformanceReport.created_at.desc(), NonConformanceReport.id.desc())
    ).all()
    return [serialize_ncr(n) for n in ncrs]


def update_ncr_analysis(
    db: Session, ncr_id: int, payload: NcrAnalysisUpdate
) -> NcrRead:
    ncr = db.scalars(
        select(NonConformanceReport)
        .options(
            joinedload(NonConformanceReport.item),
            joinedload(NonConformanceReport.machine),
            joinedload(NonConformanceReport.supplier),
        )
        .where(NonConformanceReport.id == ncr_id)
    ).first()
    if ncr is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Uygunsuzluk raporu (NCR) bulunamadı.",
        )

    if payload.five_why_json:
        ncr.five_why_json = [w.strip() for w in payload.five_why_json if w.strip()][:5]
    if payload.capa_action is not None:
        ncr.capa_action = payload.capa_action
    if payload.capa_owner is not None:
        ncr.capa_owner = payload.capa_owner
    if payload.capa_status is not None:
        ncr.capa_status = payload.capa_status
    if ncr.status == NcrStatus.OPEN:
        ncr.status = NcrStatus.IN_REVIEW

    db.commit()
    db.refresh(ncr)
    return serialize_ncr(ncr)


def apply_ncr_disposition(
    db: Session, ncr_id: int, payload: NcrDispositionRequest
) -> NcrRead:
    """Execute SCRAP, REWORK, RETURN_TO_SUPPLIER, or USE_AS_IS on a quarantined NCR."""
    ncr = db.scalars(
        select(NonConformanceReport)
        .options(
            joinedload(NonConformanceReport.item),
            joinedload(NonConformanceReport.machine),
            joinedload(NonConformanceReport.supplier),
        )
        .where(NonConformanceReport.id == ncr_id)
    ).first()
    if ncr is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Uygunsuzluk raporu (NCR) bulunamadı.",
        )

    if ncr.status == NcrStatus.CLOSED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{ncr.ncr_no} zaten kapatılmış.",
        )

    item = ncr.item
    qty = round(ncr.qty_affected, 4)

    try:
        if payload.disposition == NcrDisposition.SCRAP:
            deduct = min(item.quarantine_stock, qty)
            item.quarantine_stock = max(0.0, round(item.quarantine_stock - deduct, 4))
            db.add(
                StockMovement(
                    item_id=item.id,
                    change_qty=-qty,
                    reason="QC_SCRAP",
                    reference_no=ncr.ncr_no,
                )
            )
            ncr.disposition = NcrDisposition.SCRAP
            ncr.status = NcrStatus.CLOSED
            ncr.closed_at = utc_now()

        elif payload.disposition == NcrDisposition.USE_AS_IS:
            release = min(item.quarantine_stock, qty)
            item.quarantine_stock = max(0.0, round(item.quarantine_stock - release, 4))
            item.current_stock = round(item.current_stock + release, 4)
            db.add(
                StockMovement(
                    item_id=item.id,
                    change_qty=release,
                    reason="QC_RELEASE",
                    reference_no=ncr.ncr_no,
                )
            )
            ncr.disposition = NcrDisposition.USE_AS_IS
            ncr.status = NcrStatus.CLOSED
            ncr.closed_at = utc_now()

        elif payload.disposition == NcrDisposition.RETURN_TO_SUPPLIER:
            deduct = min(item.quarantine_stock, qty)
            item.quarantine_stock = max(0.0, round(item.quarantine_stock - deduct, 4))
            db.add(
                StockMovement(
                    item_id=item.id,
                    change_qty=-deduct,
                    reason="SUPPLIER_RETURN",
                    reference_no=ncr.ncr_no,
                )
            )
            ncr.disposition = NcrDisposition.RETURN_TO_SUPPLIER
            ncr.status = NcrStatus.CLOSED
            ncr.closed_at = utc_now()
            db.commit()

            if payload.create_replacement_po and item.type in (
                ItemType.RAW_MATERIAL,
                ItemType.PACKAGING,
                ItemType.SPARE_PART,
            ):
                sup = (
                    db.get(Supplier, payload.supplier_id)
                    if payload.supplier_id
                    else db.scalars(
                        select(Supplier).order_by(Supplier.lead_time_days)
                    ).first()
                )
                base_moq = float((item.specs or {}).get("moq", 0.0))
                eff_moq = round(base_moq * (sup.moq_multiplier if sup else 1.0), 2)
                order_qty = max(qty, eff_moq)
                create_purchase_order(
                    db,
                    PurchaseOrderCreate(
                        item_id=item.id,
                        supplier_id=sup.id if sup else None,
                        quantity=order_qty,
                    ),
                )
            db.refresh(ncr)
            return serialize_ncr(ncr)

        elif payload.disposition == NcrDisposition.REWORK:
            if item.type not in (ItemType.FINISHED_GOOD, ItemType.SEMI_FINISHED):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Yeniden işleme (Rework) yalnızca mamul veya yarı mamuller için açılabilir.",
                )
            mold = db.scalars(select(Mold).where(Mold.finished_good_id == item.id)).first()
            if mold is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"{item.code} için kalıp/fikstür bulunamadığından rework iş emri açılamadı.",
                )

            is_assembly = bool((item.specs or {}).get("assembly_required", False))
            target_machine: Machine | None = None
            if payload.target_machine_id:
                target_machine = db.get(Machine, payload.target_machine_id)
            else:
                candidates = db.scalars(
                    select(Machine).where(
                        Machine.status.notin_([MachineStatus.BREAKDOWN, MachineStatus.MAINTENANCE])
                    )
                ).all()
                for m in candidates:
                    if is_assembly and m.machine_type == MachineType.ASSEMBLY_LINE:
                        target_machine = m
                        break
                    if (
                        not is_assembly
                        and m.machine_type == MachineType.INJECTION_PRESS
                        and int(m.specs.get("tonnage", 0)) >= mold.required_tonnage
                    ):
                        target_machine = m
                        break

            if target_machine is None or target_machine.status in (
                MachineStatus.BREAKDOWN,
                MachineStatus.MAINTENANCE,
            ):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Rework iş emri için uygun ve çalışır durumda makine bulunamadı.",
                )

            # Rework takes 40% of normal cycle time + 30 min setup, consuming real machine capacity
            rework_qty = max(1, int(round(qty)))
            rework_hours = round(
                max(0.5, calculate_estimated_hours(rework_qty, mold) * 0.45), 2
            )
            allocated, _ = get_machine_allocated_hours(db, target_machine.id)
            if round(allocated + rework_hours, 2) > target_machine.weekly_capacity_hours:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Rework kapasite aşımı: {target_machine.code} makinesinde yeterli "
                        f"kapasite yok ({rework_hours:.2f} saat gerekiyor)."
                    ),
                )

            wo_no = _next_code(db, WorkOrder, WorkOrder.wo_no, "RW", start=101)
            rework_wo = WorkOrder(
                wo_no=wo_no,
                item_id=item.id,
                machine_id=target_machine.id,
                mold_id=mold.id,
                planned_qty=rework_qty,
                rework_qty=rework_qty,
                is_rework=True,
                qc_status="PENDING",
                estimated_hours=rework_hours,
                purging_setup_min=0.0,
                purging_note=f"Rework ({ncr.ncr_no})",
                status=WorkOrderStatus.PLANNED,
            )
            db.add(rework_wo)
            db.flush()

            ncr.rework_work_order_id = rework_wo.id
            ncr.disposition = NcrDisposition.REWORK
            ncr.status = NcrStatus.IN_REVIEW

        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise

    db.refresh(ncr)
    return serialize_ncr(ncr)


def calculate_spc_charts(db: Session, item_id: int | None = None) -> dict[str, Any]:
    """Calculate real X-bar / R Control Chart and P Control Chart from QualityInspection records."""
    stmt = (
        select(QualityInspection)
        .options(joinedload(QualityInspection.item))
        .where(QualityInspection.status != InspectionStatus.PENDING)
        .order_by(QualityInspection.id.asc())
    )
    if item_id is not None:
        stmt = stmt.where(QualityInspection.item_id == item_id)
    inspections = db.scalars(stmt).all()

    # 1. X-bar / R Control Chart (using subgroups with numeric 'samples' arrays)
    # Group by (item_code, parameter) and pick the parameter with most subgroups
    series_map: dict[tuple[str, str, str], list[dict[str, Any]]] = {}
    for ins in inspections:
        for m in ins.measurements_json or []:
            samples = m.get("samples")
            if isinstance(samples, list) and len(samples) >= 2:
                vals = [float(v) for v in samples]
                xbar = sum(vals) / len(vals)
                rng = max(vals) - min(vals)
                key = (ins.item.code, str(m.get("parameter", "Ölçüm")), str(m.get("unit", "")))
                series_map.setdefault(key, []).append(
                    {
                        "inspection_no": ins.inspection_no,
                        "day": ins.inspection_day,
                        "n": len(vals),
                        "xbar": round(xbar, 4),
                        "range": round(rng, 4),
                        "lsl": m.get("lsl"),
                        "usl": m.get("usl"),
                        "target": m.get("target"),
                    }
                )

    xbar_r_chart: dict[str, Any] = {
        "parameter": None,
        "item_code": None,
        "unit": "",
        "x_double_bar": 0.0,
        "ucl_x": 0.0,
        "lcl_x": 0.0,
        "r_bar": 0.0,
        "ucl_r": 0.0,
        "lcl_r": 0.0,
        "out_of_control_count": 0,
        "points": [],
    }

    if series_map:
        best_key = max(series_map.keys(), key=lambda k: len(series_map[k]))
        pts = series_map[best_key]
        x_double_bar = sum(p["xbar"] for p in pts) / len(pts)
        r_bar = sum(p["range"] for p in pts) / len(pts)
        n_avg = min(10, max(2, round(sum(p["n"] for p in pts) / len(pts))))
        a2, d3, d4 = SPC_CONSTANTS.get(n_avg, (0.577, 0.0, 2.114))
        ucl_x = x_double_bar + a2 * r_bar
        lcl_x = x_double_bar - a2 * r_bar
        ucl_r = d4 * r_bar
        lcl_r = d3 * r_bar

        ooc_count = 0
        enriched_pts = []
        for p in pts:
            is_ooc = (
                p["xbar"] > ucl_x
                or p["xbar"] < lcl_x
                or p["range"] > ucl_r
            )
            if is_ooc:
                ooc_count += 1
            enriched_pts.append({**p, "out_of_control": is_ooc})

        xbar_r_chart = {
            "item_code": best_key[0],
            "parameter": best_key[1],
            "unit": best_key[2],
            "subgroup_size": n_avg,
            "x_double_bar": round(x_double_bar, 4),
            "ucl_x": round(ucl_x, 4),
            "lcl_x": round(lcl_x, 4),
            "r_bar": round(r_bar, 4),
            "ucl_r": round(ucl_r, 4),
            "lcl_r": round(lcl_r, 4),
            "out_of_control_count": ooc_count,
            "points": enriched_pts,
        }

    # 2. P-Chart (Proportion Defective across completed inspections)
    p_inspections = [i for i in inspections if i.inspected_qty > 0]
    total_inspected = sum(i.inspected_qty for i in p_inspections)
    total_rejected = sum(i.rejected_qty for i in p_inspections)
    p_bar = (total_rejected / total_inspected) if total_inspected > 0 else 0.0

    p_points = []
    p_ooc = 0
    for ins in p_inspections:
        n_i = ins.inspected_qty
        p_i = ins.rejected_qty / n_i if n_i > 0 else 0.0
        sigma = math.sqrt((p_bar * (1.0 - p_bar)) / n_i) if n_i > 0 and p_bar > 0 else 0.0
        ucl_p = min(1.0, p_bar + 3.0 * sigma)
        lcl_p = max(0.0, p_bar - 3.0 * sigma)
        is_ooc = p_i > ucl_p + 1e-9
        if is_ooc:
            p_ooc += 1
        p_points.append(
            {
                "inspection_no": ins.inspection_no,
                "item_code": ins.item.code,
                "day": ins.inspection_day,
                "inspected_qty": round(n_i, 2),
                "rejected_qty": round(ins.rejected_qty, 2),
                "p_pct": round(p_i * 100.0, 2),
                "ucl_pct": round(ucl_p * 100.0, 2),
                "lcl_pct": round(lcl_p * 100.0, 2),
                "out_of_control": is_ooc,
            }
        )

    return {
        "xbar_r": xbar_r_chart,
        "p_chart": {
            "p_bar_pct": round(p_bar * 100.0, 2),
            "out_of_control_count": p_ooc,
            "points": p_points,
        },
    }


def calculate_quality_mrp_impact(db: Session) -> list[dict[str, Any]]:
    """Recalculate MRP net material requirements excluding quarantined & unapproved stock."""
    open_orders = db.scalars(
        select(SalesOrder)
        .options(joinedload(SalesOrder.item))
        .where(SalesOrder.status != SalesOrderStatus.FULFILLED)
    ).all()
    bom_items = db.scalars(
        select(BomItem).options(joinedload(BomItem.component_item))
    ).all()
    bom_by_parent: dict[int, list[BomItem]] = {}
    for b in bom_items:
        bom_by_parent.setdefault(b.parent_item_id, []).append(b)

    gross_by_mat: dict[int, float] = {}

    def _explode(item_id: int, qty: float, depth: int = 0) -> None:
        if depth > 5 or qty <= 0:
            return
        for b in bom_by_parent.get(item_id, []):
            req = b.quantity_per_unit * (1.0 + b.scrap_rate) * qty
            if b.component_item.type in (ItemType.RAW_MATERIAL, ItemType.PACKAGING):
                gross_by_mat[b.component_item_id] = gross_by_mat.get(b.component_item_id, 0.0) + req
            else:
                # Net semi-finished need considering available approved stock
                avail_semi = max(0.0, b.component_item.current_stock)
                net_semi = max(0.0, req - avail_semi)
                _explode(b.component_item_id, net_semi, depth + 1)

    for so in open_orders:
        net_fg = max(0.0, float(so.quantity) - max(0.0, so.item.current_stock))
        _explode(so.item_id, net_fg)

    materials = db.scalars(
        select(Item)
        .where(Item.type.in_([ItemType.RAW_MATERIAL, ItemType.PACKAGING]))
        .order_by(Item.code)
    ).all()

    impact_rows = []
    for mat in materials:
        gross = round(gross_by_mat.get(mat.id, 0.0), 2)
        net_req = round(max(0.0, gross + mat.safety_stock - mat.current_stock), 2)
        impact_rows.append(
            {
                "item_id": mat.id,
                "item_code": mat.code,
                "item_name": mat.name,
                "unit": mat.unit,
                "usable_stock": round(mat.current_stock, 2),
                "pending_qc_stock": round(mat.pending_qc_stock, 2),
                "quarantine_stock": round(mat.quarantine_stock, 2),
                "gross_requirement": gross,
                "net_shortage": net_req,
            }
        )
    return impact_rows


def get_quality_dashboard(db: Session) -> dict[str, Any]:
    """Aggregate all real calculated Quality KPIs, Pareto, Supplier Quality, and SPC data."""
    inspections = db.scalars(
        select(QualityInspection)
        .options(
            joinedload(QualityInspection.item),
            joinedload(QualityInspection.machine),
            joinedload(QualityInspection.supplier),
        )
        .order_by(QualityInspection.id.asc())
    ).all()
    ncrs = db.scalars(
        select(NonConformanceReport)
        .options(
            joinedload(NonConformanceReport.item),
            joinedload(NonConformanceReport.machine),
            joinedload(NonConformanceReport.supplier),
        )
    ).all()
    items = db.scalars(select(Item)).all()
    suppliers = db.scalars(select(Supplier).order_by(Supplier.id)).all()
    work_orders = db.scalars(select(WorkOrder)).all()

    completed = [i for i in inspections if i.status != InspectionStatus.PENDING]
    pending_inspections_count = sum(1 for i in inspections if i.status == InspectionStatus.PENDING)
    open_ncr_count = sum(1 for n in ncrs if n.status != NcrStatus.CLOSED)

    total_inspected = sum(i.inspected_qty for i in completed)
    total_approved = sum(i.approved_qty for i in completed)
    total_rejected = sum(i.rejected_qty for i in completed)

    fpy_pct = round((total_approved / total_inspected) * 100.0, 2) if total_inspected > 0 else 100.0
    defect_rate_pct = (
        round((total_rejected / total_inspected) * 100.0, 2) if total_inspected > 0 else 0.0
    )
    ppm = round((total_rejected / total_inspected) * 1_000_000.0, 0) if total_inspected > 0 else 0.0

    # Scrap & Rework rates from actual NCRs & Work Orders
    wo_scrap_total = sum(wo.scrap_qty for wo in work_orders)
    ncr_scrap_total = sum(
        n.qty_affected for n in ncrs if n.disposition == NcrDisposition.SCRAP
    )
    total_scrap_qty = round(wo_scrap_total + ncr_scrap_total, 2)
    total_rework_qty = round(
        sum(n.qty_affected for n in ncrs if n.disposition == NcrDisposition.REWORK), 2
    )
    total_produced_base = max(
        total_inspected, sum(wo.planned_qty for wo in work_orders if wo.status == WorkOrderStatus.COMPLETED)
    )
    scrap_rate_pct = (
        round((total_scrap_qty / total_produced_base) * 100.0, 2)
        if total_produced_base > 0
        else 0.0
    )
    rework_rate_pct = (
        round((total_rework_qty / total_produced_base) * 100.0, 2)
        if total_produced_base > 0
        else 0.0
    )

    quarantined_items = [
        {
            "item_id": i.id,
            "code": i.code,
            "name": i.name,
            "unit": i.unit,
            "quarantine_stock": round(i.quarantine_stock, 2),
            "pending_qc_stock": round(i.pending_qc_stock, 2),
            "current_stock": round(i.current_stock, 2),
        }
        for i in items
        if i.quarantine_stock > 0 or i.pending_qc_stock > 0
    ]
    quarantined_stock_total = round(sum(i.quarantine_stock for i in items), 2)
    pending_qc_stock_total = round(sum(i.pending_qc_stock for i in items), 2)

    # Daily defect rate trend
    by_day: dict[int, list[float]] = {}
    for ins in completed:
        acc = by_day.setdefault(ins.inspection_day, [0.0, 0.0])
        acc[0] += ins.inspected_qty
        acc[1] += ins.rejected_qty
    daily_defect_rates = [
        {
            "day": d,
            "inspected_qty": round(vals[0], 2),
            "rejected_qty": round(vals[1], 2),
            "defect_rate_pct": round((vals[1] / vals[0]) * 100.0, 2) if vals[0] > 0 else 0.0,
        }
        for d, vals in sorted(by_day.items())
    ]

    # Supplier quality performance
    supplier_quality = []
    for sup in suppliers:
        sup_ins = [i for i in completed if i.supplier_id == sup.id]
        s_insp = sum(i.inspected_qty for i in sup_ins)
        s_rej = sum(i.rejected_qty for i in sup_ins)
        s_app = sum(i.approved_qty for i in sup_ins)
        s_ncr = sum(1 for n in ncrs if n.supplier_id == sup.id)
        acceptance_pct = round((s_app / s_insp) * 100.0, 1) if s_insp > 0 else 100.0
        s_defect_pct = round((s_rej / s_insp) * 100.0, 2) if s_insp > 0 else 0.0
        s_ppm = round((s_rej / s_insp) * 1_000_000.0, 0) if s_insp > 0 else 0.0
        supplier_quality.append(
            {
                "supplier_id": sup.id,
                "supplier_code": sup.code,
                "supplier_name": sup.name,
                "tier": sup.tier.value,
                "lots_inspected": len(sup_ins),
                "inspected_qty": round(s_insp, 2),
                "rejected_qty": round(s_rej, 2),
                "acceptance_pct": acceptance_pct,
                "defect_rate_pct": s_defect_pct,
                "ppm": s_ppm,
                "ncr_count": s_ncr,
            }
        )

    # Pareto defect analysis (from inspections with rejected_qty > 0 and NCRs)
    defect_totals: dict[str, dict[str, float]] = {}
    for ins in completed:
        if ins.rejected_qty > 0:
            cat = ins.defect_type or "Diğer Hatalar"
            rec = defect_totals.setdefault(cat, {"qty": 0.0, "count": 0})
            rec["qty"] += ins.rejected_qty
            rec["count"] += 1
    for ncr in ncrs:
        if ncr.inspection_id is None and ncr.qty_affected > 0:
            cat = ncr.defect_category
            rec = defect_totals.setdefault(cat, {"qty": 0.0, "count": 0})
            rec["qty"] += ncr.qty_affected
            rec["count"] += 1

    sorted_defects = sorted(
        defect_totals.items(), key=lambda kv: kv[1]["qty"], reverse=True
    )
    total_pareto_qty = sum(v["qty"] for _, v in sorted_defects)
    pareto_defects = []
    running_pct = 0.0
    for cat, vals in sorted_defects:
        share = (vals["qty"] / total_pareto_qty) * 100.0 if total_pareto_qty > 0 else 0.0
        running_pct = min(100.0, running_pct + share)
        pareto_defects.append(
            {
                "category": cat,
                "qty": round(vals["qty"], 2),
                "count": int(vals["count"]),
                "share_pct": round(share, 1),
                "cumulative_pct": round(running_pct, 1),
            }
        )

    # Machine-based & Product-based defect breakdowns
    mach_map: dict[str, dict[str, float]] = {}
    prod_map: dict[str, dict[str, Any]] = {}
    for ins in completed:
        if ins.machine:
            m = mach_map.setdefault(
                ins.machine.code, {"inspected": 0.0, "rejected": 0.0, "count": 0}
            )
            m["inspected"] += ins.inspected_qty
            m["rejected"] += ins.rejected_qty
            m["count"] += 1
        p = prod_map.setdefault(
            ins.item.code,
            {"name": ins.item.name, "inspected": 0.0, "rejected": 0.0, "count": 0},
        )
        p["inspected"] += ins.inspected_qty
        p["rejected"] += ins.rejected_qty
        p["count"] += 1

    machine_defects = [
        {
            "machine_code": code,
            "inspected_qty": round(v["inspected"], 2),
            "rejected_qty": round(v["rejected"], 2),
            "defect_rate_pct": round((v["rejected"] / v["inspected"]) * 100.0, 2)
            if v["inspected"] > 0
            else 0.0,
        }
        for code, v in sorted(mach_map.items(), key=lambda kv: kv[1]["rejected"], reverse=True)
    ]
    product_defects = [
        {
            "item_code": code,
            "item_name": v["name"],
            "inspected_qty": round(v["inspected"], 2),
            "rejected_qty": round(v["rejected"], 2),
            "defect_rate_pct": round((v["rejected"] / v["inspected"]) * 100.0, 2)
            if v["inspected"] > 0
            else 0.0,
        }
        for code, v in sorted(prod_map.items(), key=lambda kv: kv[1]["rejected"], reverse=True)
    ]

    return {
        "kpis": {
            "fpy_pct": fpy_pct,
            "defect_rate_pct": defect_rate_pct,
            "scrap_rate_pct": scrap_rate_pct,
            "rework_rate_pct": rework_rate_pct,
            "ppm": ppm,
            "total_scrap_qty": total_scrap_qty,
            "total_rework_qty": total_rework_qty,
            "quarantined_stock_total": quarantined_stock_total,
            "pending_qc_stock_total": pending_qc_stock_total,
            "open_ncr_count": open_ncr_count,
            "pending_inspections_count": pending_inspections_count,
            "total_inspections_count": len(inspections),
        },
        "daily_defect_rates": daily_defect_rates,
        "quarantined_items": quarantined_items,
        "supplier_quality": supplier_quality,
        "pareto_defects": pareto_defects,
        "machine_defects": machine_defects,
        "product_defects": product_defects,
        "spc": calculate_spc_charts(db),
        "mrp_impact": calculate_quality_mrp_impact(db),
    }
