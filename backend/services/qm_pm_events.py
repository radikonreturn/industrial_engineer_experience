"""Quality (5 events) and Plant Maintenance (5 events) simulation event engine."""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    CrisisEvent,
    CrisisEventStatus,
    CrisisEventType,
    InspectionStatus,
    InspectionType,
    Item,
    ItemType,
    Machine,
    MachineStatus,
    MachineType,
    MaintenancePriority,
    MaintenanceSchedule,
    MaintenanceStatus,
    MaintenanceType,
    MaintenanceWorkOrder,
    NonConformanceReport,
    NcrDisposition,
    NcrSeverity,
    NcrStatus,
    QualityInspection,
    QualityInspectionPlan,
    SimulationState,
    StockMovement,
    Supplier,
    SupplierTier,
    WorkOrder,
    WorkOrderStatus,
    utc_now,
)
from app.schemas import (
    MaintenanceWorkOrderCreate,
    NcrDispositionRequest,
    PurchaseOrderCreate,
)
from app.services import create_purchase_order, toggle_machine_overtime
from services.maintenance_service import (
    complete_maintenance_order,
    create_maintenance_order,
    get_alternative_machines,
    reassign_work_order_machine,
    trigger_preventive_schedule,
)
from services.quality_service import apply_ncr_disposition

EVENT_CATALOG: list[dict[str, Any]] = [
    # --- 5 QUALITY EVENTS ---
    {
        "code": "QM-EV01",
        "category": "QUALITY",
        "event_type": CrisisEventType.QUALITY_EVENT,
        "recommended_day": 2,
        "title": "Giriş Kalite Reddi – Tedarikçi Partisinin %8'i Hatalı",
        "description": (
            "Tedarikçiden gelen ana hammadde partisinin %8'i nem/kirlilik limitlerini aştığı için "
            "giriş kalite muayenesinden geçemedi ve karantina stoğuna alındı."
        ),
        "options": [
            {
                "key": "request_replacement",
                "label": "Tedarikçiden İkame Malzeme Talep Et (Ekspres)",
                "description": "Karantinadaki malzeme iade edilir ve Ekspres tedarikçiden ikame sipariş açılır.",
                "cost_impact_tl": 0.0,
                "capacity_note": "Karantina iade + Ekspres ikame PO",
            },
            {
                "key": "increase_inspection",
                "label": "Karantinada Tut ve Muayene Sıklığını Artır",
                "description": "Giriş muayene planı numune boyutu 2 katına çıkarılır, CAPA kaydı açılır.",
                "cost_impact_tl": 1500.0,
                "capacity_note": "Örneklem 2x · Tedarikçi CAPA",
            },
        ],
    },
    {
        "code": "QM-EV02",
        "category": "QUALITY",
        "event_type": CrisisEventType.QUALITY_EVENT,
        "recommended_day": 4,
        "title": "Kalıp Kaynaklı Boyutsal Sapma (SPC Kontrol Dışı)",
        "description": (
            "Enjeksiyon presinde proses içi ölçüm ortalaması üst kontrol limitini (+0.35 mm) aştı. "
            "Uygunsuzluk raporu (NCR) oluşturuldu ve SPC alarmı tetiklendi."
        ),
        "options": [
            {
                "key": "stop_and_maintain",
                "label": "Makineyi Durdur ve Düzeltici Kalıp Bakımı Yap",
                "description": "Düzeltici bakım emri açılır (4 saat kapasite düşümü + bakım maliyeti).",
                "cost_impact_tl": 2800.0,
                "capacity_note": "-4 saat makine kapasitesi · Kalıp ayarı",
            },
            {
                "key": "rework_and_inspect",
                "label": "Hatalı Parçaları Yeniden İşle (Rework) ve Sıkı Kontrol Uygula",
                "description": "Karantinadaki hatalı parti için Rework iş emri açılır ve muayene sıklığı artırılır.",
                "cost_impact_tl": 0.0,
                "capacity_note": "Rework iş emri + 2x numune",
            },
        ],
    },
    {
        "code": "QM-EV03",
        "category": "QUALITY",
        "event_type": CrisisEventType.QUALITY_EVENT,
        "recommended_day": 5,
        "title": "Üretim Partisi Fire Oranı Bekleneni Aştı",
        "description": (
            "Aktif üretim partisinde çapak/yanık kusuru nedeniyle fire oranı beklenen %4 yerine %9'a yükseldi. "
            "Hatalı parçalar karantinaya alındı ve net MRP ihtiyacı etkilendi."
        ),
        "options": [
            {
                "key": "scrap_defects",
                "label": "Hatalı Parçaları Hurdaya Ayır ve MRP'yi Yeniden Hesapla",
                "description": "Hatalı miktar hurda olarak düşülür; eksik mamul için yeniden planlama yapılır.",
                "cost_impact_tl": 0.0,
                "capacity_note": "Hurda düşümü · MRP güncel",
            },
            {
                "key": "rework_defects",
                "label": "Hatalı Partiyi Yeniden İşle (Rework İş Emri)",
                "description": "Hatalı parçalar çapak alma/yeniden işleme emriyle geri kazanılır (makine kapasitesi harcar).",
                "cost_impact_tl": 0.0,
                "capacity_note": "Rework iş emri kapasite kullanır",
            },
        ],
    },
    {
        "code": "QM-EV04",
        "category": "QUALITY",
        "event_type": CrisisEventType.QUALITY_EVENT,
        "recommended_day": 7,
        "title": "Final Muayenede Sevkiyatın %10'u Reddedildi",
        "description": (
            "Sevkiyat öncesi final kalite muayenesinde partinin %10'u sızdırmazlık/görsel testten kaldı. "
            "Reddedilen mamuller karantinaya alınarak sevkiyata kapatıldı."
        ),
        "options": [
            {
                "key": "rework_shipment",
                "label": "Reddedilen %10 Partiyi Yeniden İşle (Rework)",
                "description": "Karantinadaki mamuller için Rework iş emri oluşturulur; tamamlandığında sevkiyata açılır.",
                "cost_impact_tl": 0.0,
                "capacity_note": "Rework kapasite kullanımı",
            },
            {
                "key": "scrap_shipment",
                "label": "Reddedilen Partiyi Hurdaya Ayır",
                "description": "Karantinadaki mamuller hurdaya ayrılır; eksik adet yeni üretimle karşılanmalıdır.",
                "cost_impact_tl": 0.0,
                "capacity_note": "Hurda kaydı + NCR kapanışı",
            },
        ],
    },
    {
        "code": "QM-EV05",
        "category": "QUALITY",
        "event_type": CrisisEventType.QUALITY_EVENT,
        "recommended_day": 8,
        "title": "Tedarikçi Kalite Performansında Bozulma (PPM Artışı)",
        "description": (
            "Standart tedarikçiden (TED-STD) gelen son partilerde hata oranı kritik eşiği aştı. "
            "Tedarikçi kalite puanı düştü ve açık NCR kaydı oluştu."
        ),
        "options": [
            {
                "key": "switch_express_supplier",
                "label": "Ekspres Tedarikçiden İkame Sipariş Aç (TED-EXP)",
                "description": "Karantina partisi TED-STD'ye iade edilir ve TED-EXP üzerinden %20 fiyat farkıyla ikame sipariş açılır.",
                "cost_impact_tl": 0.0,
                "capacity_note": "TED-EXP ikame PO + İade",
            },
            {
                "key": "tighten_incoming_qc",
                "label": "Giriş Muayene Sıklığını %100 Kontrol Seviyesine Çıkar",
                "description": "Tedarikçi için sıkılaştırılmış giriş muayenesi ve CAPA zorunlu kılınır.",
                "cost_impact_tl": 2000.0,
                "capacity_note": "%100 Giriş Muayenesi + CAPA",
            },
        ],
    },
    # --- 5 MAINTENANCE EVENTS ---
    {
        "code": "PM-EV01",
        "category": "MAINTENANCE",
        "event_type": CrisisEventType.MAINTENANCE_EVENT,
        "recommended_day": 3,
        "title": "Kritik Enjeksiyon Presi Arızası",
        "description": (
            "Kritik üretim makinesinde plansız mekanik/hidrolik arıza meydana geldi. "
            "Makine ARIZALI (BREAKDOWN) durumuna geçti ve 16 saat kapasite kaybı oluştu."
        ),
        "options": [
            {
                "key": "stop_and_repair",
                "label": "Makineyi Durdur ve Acil Bakımı Tamamla",
                "description": "Acil bakım ekibi müdahale eder (yedek parça + işçilik maliyeti), makine tekrar çalışır hale gelir.",
                "cost_impact_tl": 6800.0,
                "capacity_note": "Makine tekrar BOŞTA · Gerçek bakım maliyeti",
            },
            {
                "key": "transfer_alternative",
                "label": "Üretimi Alternatif Makineye Aktar",
                "description": "Etkilenen planlı iş emirleri uyumlu alternatif makineye otomatik aktarılır; bakım açık kalır.",
                "cost_impact_tl": 0.0,
                "capacity_note": "İş emirleri alternatif makineye taşınır",
            },
        ],
    },
    {
        "code": "PM-EV02",
        "category": "MAINTENANCE",
        "event_type": CrisisEventType.MAINTENANCE_EVENT,
        "recommended_day": 4,
        "title": "Planlı Periyodik Bakım Zamanı Geldi",
        "description": (
            "Kritik pres için tanımlı periyodik bakım takvimi (PM) vadesi geldi. "
            "Planlı bakım makine kapasitesinden süre düşer ancak ani arıza riskini önler."
        ),
        "options": [
            {
                "key": "execute_pm_now",
                "label": "Planlı Bakımı Şimdi Uygula",
                "description": "Planlı bakım iş emri açılıp tamamlanır; makine kapasitesinden planlı süre düşülür ve bakım maliyeti işlenir.",
                "cost_impact_tl": 2640.0,
                "capacity_note": "Planlı kapasite düşümü · Arıza riski önlenir",
            },
            {
                "key": "postpone_pm",
                "label": "Bakımı Ertele ve Arıza Riskini Kabul Et",
                "description": "Periyodik bakım 2 gün ertelenir; aşınma kaynaklı ek düzeltici risk/maliyet (+4.500 TL) kaydedilir.",
                "cost_impact_tl": 4500.0,
                "capacity_note": "Takvim +2 gün ertelenir",
            },
        ],
    },
    {
        "code": "PM-EV03",
        "category": "MAINTENANCE",
        "event_type": CrisisEventType.MAINTENANCE_EVENT,
        "recommended_day": 5,
        "title": "Gerekli Yedek Parça Stokta Yok",
        "description": (
            "Aktif arıza onarımı için gereken kritik yedek parça (Hidrolik Valf / Sensör) stokta tükendi. "
            "Parça temin edilmeden bakım kapatılamıyor."
        ),
        "options": [
            {
                "key": "express_spare_order",
                "label": "Ekspres Yedek Parça Siparişi Aç ve Hemen Teslim Al",
                "description": "Ekspres tedarikçiden (+%20 fiyat) acil yedek parça temin edilip bakım tamamlanır.",
                "cost_impact_tl": 3500.0,
                "capacity_note": "Yedek parça stoğu yenilenir · Bakım tamamlanır",
            },
            {
                "key": "reschedule_wait_spare",
                "label": "Standart Tedariki Bekle ve Üretimi Yeniden Çizelgele",
                "description": "Standart yedek parça siparişi açılır; makinede ek 8 saat duruş ve kapasite kaybı oluşur.",
                "cost_impact_tl": 0.0,
                "capacity_note": "-8 saat ek duruş · Standart PO",
            },
        ],
    },
    {
        "code": "PM-EV04",
        "category": "MAINTENANCE",
        "event_type": CrisisEventType.MAINTENANCE_EVENT,
        "recommended_day": 6,
        "title": "Bakım Ekibi Yoğunluğu – Teknisyen Gecikmesi",
        "description": (
            "Bakım teknisyenleri başka bir presteki acil arızada görevli olduğundan bekleyen bakım "
            "iş emrinde 8 saatlik gecikme öngörülüyor."
        ),
        "options": [
            {
                "key": "hire_external_tech",
                "label": "Dış Teknik Servis Çağır (Gecikmeyi 2 Saate İndir)",
                "description": "Dış servis ücreti (7.500 TL) ödenerek gecikme 8 saatten 2 saate düşürülür.",
                "cost_impact_tl": 7500.0,
                "capacity_note": "Duruş: 2 saat · Ek servis: ₺7.500",
            },
            {
                "key": "wait_internal_team",
                "label": "İç Bakım Ekibini Bekle ve Üretimi Yeniden Çizelgele",
                "description": "Dış servis ücreti ödenmez; makine kapasitesinden 8 saat duruş düşülür.",
                "cost_impact_tl": 0.0,
                "capacity_note": "-8 saat makine kapasitesi",
            },
        ],
    },
    {
        "code": "PM-EV05",
        "category": "MAINTENANCE",
        "event_type": CrisisEventType.MAINTENANCE_EVENT,
        "recommended_day": 8,
        "title": "Makine Arızası Müşteri Teslimat Riski Oluşturuyor",
        "description": (
            "Yüksek tonajlı kritik preste (ENJ-09 / DLM-03) yaşanan arıza yaklaşan müşteri siparişlerinin "
            "zamanında teslimat (OTD) hedefini riske soktu."
        ),
        "options": [
            {
                "key": "repair_and_overtime",
                "label": "Acil Onarım Yap ve 3. Vardiya (Fazla Mesai) Aç",
                "description": "Arıza giderilir ve kapasite açığını kapatmak için ilgili makinede fazla mesai (+%50 saatlik maliyet) aktive edilir.",
                "cost_impact_tl": 5500.0,
                "capacity_note": "Onarım + Fazla Mesai aktif",
            },
            {
                "key": "reschedule_accept_delay",
                "label": "Fazla Mesai Açmadan Üretimi Yeniden Çizelgele",
                "description": "Ek fazla mesai/acil servis maliyeti ödenmez ancak 16 saat kapasite kaybı ve teslimat riski kabul edilir.",
                "cost_impact_tl": 0.0,
                "capacity_note": "-16 saat kapasite · OTD riski",
            },
        ],
    },
]

EVENT_BY_CODE = {ev["code"]: ev for ev in EVENT_CATALOG}


def list_qm_pm_event_catalog() -> list[dict[str, Any]]:
    """Return metadata for all 5 Quality and 5 Maintenance simulation events."""
    return [
        {
            "code": ev["code"],
            "category": ev["category"],
            "recommended_day": ev["recommended_day"],
            "title": ev["title"],
            "description": ev["description"],
            "options": ev["options"],
        }
        for ev in EVENT_CATALOG
    ]


def _next_code(db: Session, model_cls, column, prefix: str, start: int = 201) -> str:
    count = db.scalar(select(func.count(model_cls.id))) or 0
    num = start + int(count)
    while True:
        candidate = f"{prefix}-{num}"
        if db.scalar(select(model_cls.id).where(column == candidate)) is None:
            return candidate
        num += 1


def trigger_qm_pm_event(db: Session, event_code: str) -> CrisisEvent:
    """Instantiate a QM or PM event, apply its immediate physical factory effect, and return ACTIVE CrisisEvent."""
    if event_code not in EVENT_BY_CODE:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Bilinmeyen kalite/bakım olayı: {event_code}",
        )

    sim = db.scalars(select(SimulationState).limit(1)).first()
    sector = sim.active_sector if sim else "plastic_injection"
    cur_day = sim.current_day if sim else 1
    cfg = EVENT_BY_CODE[event_code]

    existing_active = db.scalars(
        select(CrisisEvent).where(
            CrisisEvent.code == event_code,
            CrisisEvent.status == CrisisEventStatus.ACTIVE,
        )
    ).first()
    if existing_active is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{event_code} olayı zaten aktif durumda; önce mevcut olaya müdahale edin.",
        )

    payload: dict[str, Any] = {
        "event_code": event_code,
        "category": cfg["category"],
        "options": cfg["options"],
    }

    # Resolve primary sector items/machines dynamically so events work in BOTH plastic_injection & food_bottling
    raw_item = db.scalars(
        select(Item).where(Item.type == ItemType.RAW_MATERIAL).order_by(Item.current_stock.desc())
    ).first()
    fg_item = db.scalars(
        select(Item).where(Item.type == ItemType.FINISHED_GOOD).order_by(Item.code)
    ).first()
    spare_item = db.scalars(
        select(Item).where(Item.type == ItemType.SPARE_PART).order_by(Item.id)
    ).first()
    std_supplier = db.scalars(
        select(Supplier).where(Supplier.tier == SupplierTier.STANDARD)
    ).first()
    presses = db.scalars(
        select(Machine)
        .where(Machine.machine_type == MachineType.INJECTION_PRESS)
        .order_by(Machine.code)
    ).all()
    critical_machine = next(
        (m for m in presses if m.code in ("ENJ-05", "DLM-02")),
        presses[0] if presses else None,
    )
    high_tonnage_machine = presses[-1] if presses else critical_machine

    now = utc_now()

    try:
        # Apply REAL physical effects immediately on trigger
        if event_code == "QM-EV01" and raw_item is not None:
            # 8% of a 500-unit incoming raw lot fails -> 40 units to quarantine + failed inspection + NCR
            lot_qty = 500.0
            rej_qty = round(lot_qty * 0.08, 2)
            deduct = min(raw_item.current_stock, rej_qty)
            raw_item.current_stock = max(0.0, round(raw_item.current_stock - deduct, 4))
            raw_item.quarantine_stock = round(raw_item.quarantine_stock + rej_qty, 4)
            ins = QualityInspection(
                inspection_no=_next_code(db, QualityInspection, QualityInspection.inspection_no, "KLT", 201),
                inspection_type=InspectionType.INCOMING,
                status=InspectionStatus.PARTIAL,
                item_id=raw_item.id,
                supplier_id=std_supplier.id if std_supplier else None,
                lot_qty=lot_qty,
                sample_size=5,
                inspected_qty=lot_qty,
                approved_qty=lot_qty - rej_qty,
                rejected_qty=rej_qty,
                defect_type="Hammadde Nem / Kirlilik",
                measurements_json=[
                    {"parameter": "Nem Oranı", "unit": "%", "samples": [0.18, 0.21, 0.19, 0.22, 0.20], "target": 0.08, "lsl": 0.0, "usl": 0.15, "in_spec": False}
                ],
                inspector_name="Giriş Kalite Kontrol",
                notes="QM-EV01: Gelen partinin %8'i nem limitini aştığı için karantinaya alındı.",
                inspection_day=cur_day,
                completed_at=now,
            )
            db.add(ins)
            db.flush()
            ncr = NonConformanceReport(
                ncr_no=_next_code(db, NonConformanceReport, NonConformanceReport.ncr_no, "NCR", 201),
                inspection_id=ins.id,
                item_id=raw_item.id,
                supplier_id=std_supplier.id if std_supplier else None,
                defect_category="Hammadde Nem / Kirlilik",
                severity=NcrSeverity.HIGH,
                qty_affected=rej_qty,
                disposition=NcrDisposition.QUARANTINE,
                status=NcrStatus.OPEN,
                description=f"QM-EV01: {raw_item.code} partisinin %8'i ({rej_qty} {raw_item.unit}) karantinada.",
                five_why_json=[],
                capa_status="OPEN",
                created_day=cur_day,
            )
            db.add(ncr)
            db.flush()
            payload.update({"item_id": raw_item.id, "ncr_id": ncr.id, "qty": rej_qty})

        elif event_code == "QM-EV02" and fg_item is not None and critical_machine is not None:
            # Mold-related dimensional defect -> out-of-control SPC sample + NCR
            rej_qty = 120.0
            fg_item.quarantine_stock = round(fg_item.quarantine_stock + rej_qty, 4)
            ins = QualityInspection(
                inspection_no=_next_code(db, QualityInspection, QualityInspection.inspection_no, "KLT", 201),
                inspection_type=InspectionType.IN_PROCESS,
                status=InspectionStatus.FAILED,
                item_id=fg_item.id,
                machine_id=critical_machine.id,
                lot_qty=1000.0,
                sample_size=5,
                inspected_qty=200.0,
                approved_qty=182.0,
                rejected_qty=18.0,
                defect_type="Boyutsal Sapma",
                measurements_json=[
                    {"parameter": "Parça Ağırlığı", "unit": "g", "samples": [87.1, 87.4, 86.9, 87.3, 87.2], "target": 85.0, "lsl": 83.5, "usl": 86.5, "in_spec": False}
                ],
                inspector_name="Proses Kalite",
                notes=f"QM-EV02: {critical_machine.code} üzerinde kalıp kaynaklı boyutsal sapma tespit edildi.",
                inspection_day=cur_day,
                completed_at=now,
            )
            db.add(ins)
            db.flush()
            ncr = NonConformanceReport(
                ncr_no=_next_code(db, NonConformanceReport, NonConformanceReport.ncr_no, "NCR", 201),
                inspection_id=ins.id,
                item_id=fg_item.id,
                machine_id=critical_machine.id,
                defect_category="Boyutsal Sapma",
                severity=NcrSeverity.HIGH,
                qty_affected=rej_qty,
                disposition=NcrDisposition.QUARANTINE,
                status=NcrStatus.OPEN,
                description=f"QM-EV02: {critical_machine.code} kalıp sapması ({rej_qty:g} adet karantinada).",
                five_why_json=[],
                capa_status="OPEN",
                created_day=cur_day,
            )
            db.add(ncr)
            db.flush()
            payload.update({"item_id": fg_item.id, "machine_id": critical_machine.id, "ncr_id": ncr.id})

        elif event_code == "QM-EV03" and fg_item is not None and critical_machine is not None:
            rej_qty = 180.0
            fg_item.quarantine_stock = round(fg_item.quarantine_stock + rej_qty, 4)
            ins = QualityInspection(
                inspection_no=_next_code(db, QualityInspection, QualityInspection.inspection_no, "KLT", 201),
                inspection_type=InspectionType.IN_PROCESS,
                status=InspectionStatus.PARTIAL,
                item_id=fg_item.id,
                machine_id=critical_machine.id,
                lot_qty=2000.0,
                sample_size=5,
                inspected_qty=2000.0,
                approved_qty=1820.0,
                rejected_qty=rej_qty,
                defect_type="Çapak / Yüzey Kusuru",
                measurements_json=[],
                inspector_name="Proses Kalite",
                notes="QM-EV03: Parti fire oranı %9 ile hedefin üzerine çıktı.",
                inspection_day=cur_day,
                completed_at=now,
            )
            db.add(ins)
            db.flush()
            ncr = NonConformanceReport(
                ncr_no=_next_code(db, NonConformanceReport, NonConformanceReport.ncr_no, "NCR", 201),
                inspection_id=ins.id,
                item_id=fg_item.id,
                machine_id=critical_machine.id,
                defect_category="Çapak / Yüzey Kusuru",
                severity=NcrSeverity.HIGH,
                qty_affected=rej_qty,
                disposition=NcrDisposition.QUARANTINE,
                status=NcrStatus.OPEN,
                description=f"QM-EV03: {fg_item.code} partisinde beklenenden yüksek fire ({rej_qty:g} adet).",
                five_why_json=[],
                capa_status="OPEN",
                created_day=cur_day,
            )
            db.add(ncr)
            db.flush()
            payload.update({"item_id": fg_item.id, "ncr_id": ncr.id})

        elif event_code == "QM-EV04" and fg_item is not None:
            lot_qty = 1000.0
            rej_qty = 100.0
            deduct = min(fg_item.current_stock, rej_qty)
            fg_item.current_stock = max(0.0, round(fg_item.current_stock - deduct, 4))
            fg_item.quarantine_stock = round(fg_item.quarantine_stock + rej_qty, 4)
            ins = QualityInspection(
                inspection_no=_next_code(db, QualityInspection, QualityInspection.inspection_no, "KLT", 201),
                inspection_type=InspectionType.FINAL,
                status=InspectionStatus.PARTIAL,
                item_id=fg_item.id,
                lot_qty=lot_qty,
                sample_size=10,
                inspected_qty=lot_qty,
                approved_qty=lot_qty - rej_qty,
                rejected_qty=rej_qty,
                defect_type="Final Muayene Reddi",
                measurements_json=[],
                inspector_name="Final Kalite",
                notes="QM-EV04: Sevkiyatın %10'u final kontrolden geçemedi ve karantinaya alındı.",
                inspection_day=cur_day,
                completed_at=now,
            )
            db.add(ins)
            db.flush()
            ncr = NonConformanceReport(
                ncr_no=_next_code(db, NonConformanceReport, NonConformanceReport.ncr_no, "NCR", 201),
                inspection_id=ins.id,
                item_id=fg_item.id,
                defect_category="Final Muayene Reddi",
                severity=NcrSeverity.CRITICAL,
                qty_affected=rej_qty,
                disposition=NcrDisposition.QUARANTINE,
                status=NcrStatus.OPEN,
                description=f"QM-EV04: {fg_item.code} sevkiyatının %10'u ({rej_qty:g} adet) karantinada.",
                five_why_json=[],
                capa_status="OPEN",
                created_day=cur_day,
            )
            db.add(ncr)
            db.flush()
            payload.update({"item_id": fg_item.id, "ncr_id": ncr.id})

        elif event_code == "QM-EV05" and raw_item is not None and std_supplier is not None:
            rej_qty = 60.0
            raw_item.quarantine_stock = round(raw_item.quarantine_stock + rej_qty, 4)
            ins = QualityInspection(
                inspection_no=_next_code(db, QualityInspection, QualityInspection.inspection_no, "KLT", 201),
                inspection_type=InspectionType.INCOMING,
                status=InspectionStatus.FAILED,
                item_id=raw_item.id,
                supplier_id=std_supplier.id,
                lot_qty=500.0,
                sample_size=10,
                inspected_qty=500.0,
                approved_qty=440.0,
                rejected_qty=rej_qty,
                defect_type="Tedarikçi Kalite Bozulması",
                measurements_json=[],
                inspector_name="Tedarikçi Kalite",
                notes=f"QM-EV05: {std_supplier.name} kalite performansında %12 hata oranı tespit edildi.",
                inspection_day=cur_day,
                completed_at=now,
            )
            db.add(ins)
            db.flush()
            ncr = NonConformanceReport(
                ncr_no=_next_code(db, NonConformanceReport, NonConformanceReport.ncr_no, "NCR", 201),
                inspection_id=ins.id,
                item_id=raw_item.id,
                supplier_id=std_supplier.id,
                defect_category="Tedarikçi Kalite Bozulması",
                severity=NcrSeverity.HIGH,
                qty_affected=rej_qty,
                disposition=NcrDisposition.QUARANTINE,
                status=NcrStatus.OPEN,
                description=f"QM-EV05: {std_supplier.name} PPM artışı ({rej_qty:g} {raw_item.unit} red).",
                five_why_json=[],
                capa_status="OPEN",
                created_day=cur_day,
            )
            db.add(ncr)
            db.flush()
            payload.update({"item_id": raw_item.id, "ncr_id": ncr.id, "supplier_id": std_supplier.id})

        elif event_code == "PM-EV01" and critical_machine is not None:
            mwo = create_maintenance_order(
                db,
                MaintenanceWorkOrderCreate(
                    machine_id=critical_machine.id,
                    maintenance_type=MaintenanceType.BREAKDOWN,
                    priority=MaintenancePriority.CRITICAL,
                    description=f"PM-EV01: {critical_machine.code} kritik hidrolik/mekanik arıza.",
                    planned_start_day=cur_day,
                    planned_end_day=cur_day,
                    downtime_hours=16.0,
                    labor_hours=10.0,
                    labor_rate=350.0,
                    assigned_technician="Acil Bakım Ekibi",
                    start_immediately=True,
                ),
            )
            payload.update({"machine_id": critical_machine.id, "mwo_id": mwo.id})

        elif event_code == "PM-EV02":
            sch = db.scalars(
                select(MaintenanceSchedule)
                .where(MaintenanceSchedule.is_active.is_(True))
                .order_by(MaintenanceSchedule.next_due_day)
            ).first()
            if sch is not None:
                payload.update({"schedule_id": sch.id, "machine_id": sch.machine_id})

        elif event_code == "PM-EV03" and spare_item is not None and critical_machine is not None:
            # Deplete spare part to 0 to simulate stockout during breakdown repair
            if spare_item.current_stock > 0:
                db.add(
                    StockMovement(
                        item_id=spare_item.id,
                        change_qty=-spare_item.current_stock,
                        reason="PM_SPARE_CONSUMPTION",
                        reference_no="PM-EV03",
                    )
                )
                spare_item.current_stock = 0.0
            payload.update({"spare_item_id": spare_item.id, "machine_id": critical_machine.id})

        elif event_code == "PM-EV04" and critical_machine is not None:
            payload.update({"machine_id": critical_machine.id})

        elif event_code == "PM-EV05" and high_tonnage_machine is not None:
            mwo = create_maintenance_order(
                db,
                MaintenanceWorkOrderCreate(
                    machine_id=high_tonnage_machine.id,
                    maintenance_type=MaintenanceType.BREAKDOWN,
                    priority=MaintenancePriority.CRITICAL,
                    description=f"PM-EV05: {high_tonnage_machine.code} arızası teslimat riski oluşturuyor.",
                    planned_start_day=cur_day,
                    planned_end_day=cur_day,
                    downtime_hours=16.0,
                    labor_hours=8.0,
                    labor_rate=350.0,
                    assigned_technician="Bakım Ekibi #2",
                    start_immediately=True,
                ),
            )
            payload.update({"machine_id": high_tonnage_machine.id, "mwo_id": mwo.id})

        crisis = CrisisEvent(
            sector=sector,
            trigger_day=cur_day,
            code=event_code,
            title=cfg["title"],
            description=cfg["description"],
            event_type=cfg["event_type"],
            status=CrisisEventStatus.ACTIVE,
            payload_json=payload,
            selected_action=None,
        )
        db.add(crisis)
        db.commit()
        db.refresh(crisis)
        return crisis
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise


def resolve_qm_pm_crisis(
    db: Session, sim: SimulationState, crisis: CrisisEvent, action_key: str
) -> None:
    """Execute real calculated ERP/QM/PM side effects for any of the 10 QM/PM events."""
    payload = crisis.payload_json or {}
    code = payload.get("event_code", crisis.code)

    if code == "QM-EV01":
        ncr_id = payload.get("ncr_id")
        if action_key == "request_replacement" and ncr_id:
            exp_sup = db.scalars(
                select(Supplier).where(Supplier.tier == SupplierTier.EXPRESS)
            ).first()
            apply_ncr_disposition(
                db,
                ncr_id,
                NcrDispositionRequest(
                    disposition=NcrDisposition.RETURN_TO_SUPPLIER,
                    create_replacement_po=True,
                    supplier_id=exp_sup.id if exp_sup else None,
                ),
            )
        elif action_key == "increase_inspection":
            sim.extra_costs = round(sim.extra_costs + 1500.0, 2)
            plans = db.scalars(
                select(QualityInspectionPlan).where(
                    QualityInspectionPlan.inspection_type == InspectionType.INCOMING
                )
            ).all()
            for p in plans:
                p.sample_size = min(50, p.sample_size * 2)
                p.frequency_note = "Sıkılaştırılmış kontrol (2x örneklem)"

    elif code == "QM-EV02":
        mach_id = payload.get("machine_id")
        ncr_id = payload.get("ncr_id")
        if action_key == "stop_and_maintain" and mach_id:
            mwo = create_maintenance_order(
                db,
                MaintenanceWorkOrderCreate(
                    machine_id=mach_id,
                    maintenance_type=MaintenanceType.CORRECTIVE,
                    priority=MaintenancePriority.HIGH,
                    description="QM-EV02: Kalıp kaynaklı boyutsal sapma düzeltici ayarı.",
                    planned_start_day=sim.current_day,
                    planned_end_day=sim.current_day,
                    downtime_hours=4.0,
                    labor_hours=8.0,
                    labor_rate=350.0,
                    assigned_technician="Kalıp Bakım Ekibi",
                    start_immediately=True,
                ),
            )
            complete_maintenance_order(db, mwo.id)
        elif action_key == "rework_and_inspect" and ncr_id:
            apply_ncr_disposition(
                db, ncr_id, NcrDispositionRequest(disposition=NcrDisposition.REWORK)
            )
            plans = db.scalars(
                select(QualityInspectionPlan).where(
                    QualityInspectionPlan.inspection_type == InspectionType.IN_PROCESS
                )
            ).all()
            for p in plans:
                p.sample_size = min(50, p.sample_size * 2)

    elif code == "QM-EV03":
        ncr_id = payload.get("ncr_id")
        if ncr_id:
            disp = (
                NcrDisposition.SCRAP
                if action_key == "scrap_defects"
                else NcrDisposition.REWORK
            )
            apply_ncr_disposition(db, ncr_id, NcrDispositionRequest(disposition=disp))

    elif code == "QM-EV04":
        ncr_id = payload.get("ncr_id")
        if ncr_id:
            disp = (
                NcrDisposition.REWORK
                if action_key == "rework_shipment"
                else NcrDisposition.SCRAP
            )
            apply_ncr_disposition(db, ncr_id, NcrDispositionRequest(disposition=disp))

    elif code == "QM-EV05":
        ncr_id = payload.get("ncr_id")
        if action_key == "switch_express_supplier" and ncr_id:
            exp_sup = db.scalars(
                select(Supplier).where(Supplier.tier == SupplierTier.EXPRESS)
            ).first()
            apply_ncr_disposition(
                db,
                ncr_id,
                NcrDispositionRequest(
                    disposition=NcrDisposition.RETURN_TO_SUPPLIER,
                    create_replacement_po=True,
                    supplier_id=exp_sup.id if exp_sup else None,
                ),
            )
        elif action_key == "tighten_incoming_qc":
            sim.extra_costs = round(sim.extra_costs + 2000.0, 2)
            plans = db.scalars(
                select(QualityInspectionPlan).where(
                    QualityInspectionPlan.inspection_type == InspectionType.INCOMING
                )
            ).all()
            for p in plans:
                p.sample_size = min(50, p.sample_size * 2)
                p.frequency_note = "%100 Giriş Muayenesi (TED-STD CAPA)"

    elif code == "PM-EV01":
        mach_id = payload.get("machine_id")
        mwo_id = payload.get("mwo_id")
        if action_key == "stop_and_repair" and mwo_id:
            # Complete emergency repair: restore 10h of capacity loss (net 6h downtime) + cost
            complete_maintenance_order(db, mwo_id)
            sim.extra_costs = round(sim.extra_costs + 3300.0, 2)
            if mach_id:
                mach = db.get(Machine, mach_id)
                if mach is not None:
                    mach.weekly_capacity_hours = round(mach.weekly_capacity_hours + 10.0, 2)
            sim.downtime_hours = max(0.0, round(sim.downtime_hours - 10.0, 2))
        elif action_key == "transfer_alternative" and mach_id:
            alts = get_alternative_machines(db, mach_id)
            if alts:
                target_id = alts[0]["machine_id"]
                affected_wos = db.scalars(
                    select(WorkOrder).where(
                        WorkOrder.machine_id == mach_id,
                        WorkOrder.status.in_([WorkOrderStatus.PLANNED, WorkOrderStatus.IN_PROGRESS]),
                    )
                ).all()
                for wo in affected_wos:
                    try:
                        reassign_work_order_machine(db, wo.id, target_id)
                    except HTTPException:
                        pass

    elif code == "PM-EV02":
        sch_id = payload.get("schedule_id")
        if action_key == "execute_pm_now" and sch_id:
            mwo = trigger_preventive_schedule(db, sch_id)
            complete_maintenance_order(db, mwo.id)
        elif action_key == "postpone_pm" and sch_id:
            sch = db.get(MaintenanceSchedule, sch_id)
            if sch is not None:
                sch.next_due_day += 2
            sim.extra_costs = round(sim.extra_costs + 4500.0, 2)

    elif code == "PM-EV03":
        spare_id = payload.get("spare_item_id")
        mach_id = payload.get("machine_id")
        if action_key == "express_spare_order" and spare_id:
            item = db.get(Item, spare_id)
            exp_sup = db.scalars(
                select(Supplier).where(Supplier.tier == SupplierTier.EXPRESS)
            ).first()
            if item is not None:
                base_moq = float((item.specs or {}).get("moq", 2.0))
                qty = max(2.0, round(base_moq * (exp_sup.moq_multiplier if exp_sup else 0.5), 0))
                po = create_purchase_order(
                    db,
                    PurchaseOrderCreate(
                        item_id=item.id,
                        supplier_id=exp_sup.id if exp_sup else None,
                        quantity=qty,
                    ),
                )
                # Receive immediately via express courier
                item.current_stock = round(item.current_stock + qty, 4)
                sim.extra_costs = round(sim.extra_costs + 3500.0, 2)
                db.add(
                    StockMovement(
                        item_id=item.id,
                        change_qty=qty,
                        reason="PO_RECEIPT",
                        reference_no=po.po_no,
                    )
                )
        elif action_key == "reschedule_wait_spare" and mach_id:
            mach = db.get(Machine, mach_id)
            if mach is not None:
                mach.weekly_capacity_hours = max(0.0, round(mach.weekly_capacity_hours - 8.0, 2))
            sim.downtime_hours = round(sim.downtime_hours + 8.0, 2)

    elif code == "PM-EV04":
        mach_id = payload.get("machine_id")
        if action_key == "hire_external_tech":
            sim.extra_costs = round(sim.extra_costs + 7500.0, 2)
            sim.downtime_hours = round(sim.downtime_hours + 2.0, 2)
            if mach_id:
                mach = db.get(Machine, mach_id)
                if mach is not None:
                    mach.weekly_capacity_hours = max(0.0, round(mach.weekly_capacity_hours - 2.0, 2))
        elif action_key == "wait_internal_team":
            sim.downtime_hours = round(sim.downtime_hours + 8.0, 2)
            if mach_id:
                mach = db.get(Machine, mach_id)
                if mach is not None:
                    mach.weekly_capacity_hours = max(0.0, round(mach.weekly_capacity_hours - 8.0, 2))

    elif code == "PM-EV05":
        mach_id = payload.get("machine_id")
        mwo_id = payload.get("mwo_id")
        if action_key == "repair_and_overtime" and mwo_id and mach_id:
            complete_maintenance_order(db, mwo_id)
            sim.extra_costs = round(sim.extra_costs + 2700.0, 2)
            mach = db.get(Machine, mach_id)
            if mach is not None and not mach.overtime_enabled:
                toggle_machine_overtime(db, mach_id, True)
        elif action_key == "reschedule_accept_delay" and mwo_id:
            # Leave reduced capacity intact, mark repair completed after full 16h downtime
            complete_maintenance_order(db, mwo_id)
