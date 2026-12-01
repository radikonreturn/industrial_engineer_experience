"""Food Bottling & Packaging (Gıda Dolum & Paketleme) second playable sector dataset."""

from __future__ import annotations

from typing import Any

from app.models import (
    CrisisEventType,
    ItemType,
    MachineStatus,
    MachineType,
    SalesOrderStatus,
    SupplierTier,
)

SECTOR_DEF: dict[str, Any] = {
    "key": "food_bottling",
    "name": "Gıda Dolum & Paketleme",
    "short_label": "Gıda Dolum & Paketleme · 5 Günlük Planlama",
    "excel_filename": "Gida_Dolum_Planlama_Sablonu.xlsx",
    "total_days": 5,
    "overtime_bonus_hours": 40.0,
    "mission_summary": (
        "SIP-201 (20.000 adet 500 ml Portakal Suyu), SIP-202 (10.000 adet 1 L Şeftali Nektarı) "
        "ve SIP-203 (4.000 adet 5 L Doğal Kaynak Suyu) siparişlerini 5 iş günü içinde planlayın. "
        "Kritik stoktaki şurup/aroma konsantresini tedarik edin, hat sınıfına uygun dolum hatlarına "
        "iş emri atayın ve sevkiyatları zamanında tamamlayın."
    ),
    "suppliers": [
        {
            "code": "TED-STD",
            "name": "Ege Gıda Tedarik (Standart)",
            "tier": SupplierTier.STANDARD,
            "lead_time_days": 3,
            "price_multiplier": 1.0,
            "moq_multiplier": 1.0,
        },
        {
            "code": "TED-EXP",
            "name": "Soğuk Zincir Ekspres A.Ş.",
            "tier": SupplierTier.EXPRESS,
            "lead_time_days": 1,
            "price_multiplier": 1.20,
            "moq_multiplier": 0.5,
        },
    ],
    "machines": [
        {
            "code": "DLM-01",
            "name": "500 ml PET Dolum Hattı (Sınıf 100)",
            "machine_type": MachineType.INJECTION_PRESS,
            "status": MachineStatus.IDLE,
            "base_capacity_hours": 120.0,
            "weekly_capacity_hours": 120.0,
            "overtime_enabled": False,
            "specs": {
                "tonnage": 100,
                "hourly_cost": 380,
                "sector": "food_bottling",
                "line_class": "Küçük Şişe",
            },
        },
        {
            "code": "DLM-02",
            "name": "1 L Cam Şişe Dolum Hattı (Sınıf 200)",
            "machine_type": MachineType.INJECTION_PRESS,
            "status": MachineStatus.IDLE,
            "base_capacity_hours": 120.0,
            "weekly_capacity_hours": 120.0,
            "overtime_enabled": False,
            "specs": {
                "tonnage": 200,
                "hourly_cost": 520,
                "sector": "food_bottling",
                "line_class": "Orta Cam Şişe",
            },
        },
        {
            "code": "DLM-03",
            "name": "5 L Bidon Dolum Hattı (Sınıf 300)",
            "machine_type": MachineType.INJECTION_PRESS,
            "status": MachineStatus.IDLE,
            "base_capacity_hours": 120.0,
            "weekly_capacity_hours": 120.0,
            "overtime_enabled": False,
            "specs": {
                "tonnage": 300,
                "hourly_cost": 680,
                "sector": "food_bottling",
                "line_class": "Yüksek Hacim",
            },
        },
    ],
    "items": [
        {
            "code": "GD-SU",
            "name": "Arıtılmış Kaynak Suyu",
            "type": ItemType.RAW_MATERIAL,
            "unit": "L",
            "current_stock": 18000.0,
            "safety_stock": 5000.0,
            "unit_cost": 4.0,
            "specs": {"filtration": "UV + RO", "ph": 7.4, "moq": 5000.0},
        },
        {
            "code": "GD-SKR",
            "name": "Meyve Konsantresi & Şurup",
            "type": ItemType.RAW_MATERIAL,
            "unit": "kg",
            "current_stock": 420.0,
            "safety_stock": 600.0,
            "unit_cost": 95.0,
            "specs": {"brix": 65, "storage": "Soğuk Depo 4C", "moq": 200.0},
        },
        {
            "code": "AMB-SIS",
            "name": "Şişe & Kapak Seti",
            "type": ItemType.PACKAGING,
            "unit": "adet",
            "current_stock": 15000.0,
            "safety_stock": 6000.0,
            "unit_cost": 3.5,
            "specs": {"material": "Food-Grade PET/Cam", "moq": 2000.0},
        },
        {
            "code": "AMB-SHR",
            "name": "Shrink Film & Koli",
            "type": ItemType.PACKAGING,
            "unit": "adet",
            "current_stock": 650.0,
            "safety_stock": 300.0,
            "unit_cost": 18.0,
            "specs": {"pack_type": "12li Koli", "moq": 200.0},
        },
        {
            "code": "MM-MS500",
            "name": "500 ml Portakal Suyu",
            "type": ItemType.FINISHED_GOOD,
            "unit": "adet",
            "current_stock": 0.0,
            "safety_stock": 1500.0,
            "unit_cost": 11.50,
            "specs": {"volume_ml": 500, "shelf_life_days": 180},
        },
        {
            "code": "MM-MS1L",
            "name": "1 L Şeftali Nektarı",
            "type": ItemType.FINISHED_GOOD,
            "unit": "adet",
            "current_stock": 0.0,
            "safety_stock": 800.0,
            "unit_cost": 21.00,
            "specs": {"volume_ml": 1000, "shelf_life_days": 240},
        },
        {
            "code": "MM-SU5L",
            "name": "5 L Doğal Kaynak Suyu",
            "type": ItemType.FINISHED_GOOD,
            "unit": "adet",
            "current_stock": 0.0,
            "safety_stock": 400.0,
            "unit_cost": 32.00,
            "specs": {"volume_ml": 5000, "shelf_life_days": 365},
        },
    ],
    "molds": [
        {
            "code": "HAT-D01",
            "name": "500 ml 12 Başlıklı Dolum Nozulu",
            "finished_good_code": "MM-MS500",
            "cavity_count": 12,
            "cycle_time_sec": 15.0,
            "setup_time_min": 45.0,
            "required_tonnage": 100,
        },
        {
            "code": "HAT-D02",
            "name": "1 L 8 Başlıklı Cam Dolum Nozulu",
            "finished_good_code": "MM-MS1L",
            "cavity_count": 8,
            "cycle_time_sec": 24.0,
            "setup_time_min": 60.0,
            "required_tonnage": 200,
        },
        {
            "code": "HAT-D03",
            "name": "5 L 4 Başlıklı Bidon Dolum Nozulu",
            "finished_good_code": "MM-SU5L",
            "cavity_count": 4,
            "cycle_time_sec": 36.0,
            "setup_time_min": 75.0,
            "required_tonnage": 300,
        },
    ],
    "boms": [
        {"parent_code": "MM-MS500", "component_code": "GD-SU", "quantity_per_unit": 0.50, "scrap_rate": 0.02},
        {"parent_code": "MM-MS500", "component_code": "GD-SKR", "quantity_per_unit": 0.03, "scrap_rate": 0.03},
        {"parent_code": "MM-MS500", "component_code": "AMB-SIS", "quantity_per_unit": 1.00, "scrap_rate": 0.02},
        {"parent_code": "MM-MS500", "component_code": "AMB-SHR", "quantity_per_unit": 0.08, "scrap_rate": 0.00},
        {"parent_code": "MM-MS1L", "component_code": "GD-SU", "quantity_per_unit": 1.00, "scrap_rate": 0.02},
        {"parent_code": "MM-MS1L", "component_code": "GD-SKR", "quantity_per_unit": 0.06, "scrap_rate": 0.03},
        {"parent_code": "MM-MS1L", "component_code": "AMB-SIS", "quantity_per_unit": 1.00, "scrap_rate": 0.03},
        {"parent_code": "MM-MS1L", "component_code": "AMB-SHR", "quantity_per_unit": 0.10, "scrap_rate": 0.00},
        {"parent_code": "MM-SU5L", "component_code": "GD-SU", "quantity_per_unit": 5.00, "scrap_rate": 0.01},
        {"parent_code": "MM-SU5L", "component_code": "AMB-SIS", "quantity_per_unit": 1.00, "scrap_rate": 0.01},
        {"parent_code": "MM-SU5L", "component_code": "AMB-SHR", "quantity_per_unit": 0.25, "scrap_rate": 0.00},
    ],
    "sales_orders": [
        {
            "order_no": "SIP-201",
            "customer_name": "Anadolu Marketler Zinciri",
            "item_code": "MM-MS500",
            "quantity": 20000,
            "due_day": 3,
            "status": SalesOrderStatus.OPEN,
        },
        {
            "order_no": "SIP-202",
            "customer_name": "Ege Gıda Dağıtım A.Ş.",
            "item_code": "MM-MS1L",
            "quantity": 10000,
            "due_day": 4,
            "status": SalesOrderStatus.OPEN,
        },
        {
            "order_no": "SIP-203",
            "customer_name": "Marmara Otelcilik Ltd.",
            "item_code": "MM-SU5L",
            "quantity": 4000,
            "due_day": 5,
            "status": SalesOrderStatus.OPEN,
        },
    ],
    "crises": [
        {
            "trigger_day": 2,
            "code": "KRIZ-G01",
            "title": "DLM-02 Pastörizatör Sensör Arızası",
            "description": (
                "DLM-02 (1 L Cam Şişe Dolum Hattı) pastörizasyon sıcaklık sensörü kalibrasyon "
                "hatası verdi. Hattın haftalık kapasitesi 20 saat düşerek 100 saate indi."
            ),
            "event_type": CrisisEventType.MACHINE_BREAKDOWN,
            "payload_json": {
                "machine_code": "DLM-02",
                "capacity_loss_hours": 20.0,
                "repair_cost": 9500.0,
                "reduced_downtime_hours": 5.0,
                "options": [
                    {
                        "key": "option_a",
                        "label": "Acil Servis Çağır – Hızlı Kalibrasyon",
                        "description": (
                            "Yetkili servis aynı gün sensörü değiştirir. DLM-02 tekrar 120 saat "
                            "kapasiteye ulaşır ve plansız duruş 5 saate düşer."
                        ),
                        "cost_impact_tl": 9500.0,
                        "capacity_note": "DLM-02: 120 saat · Duruş: 5 saat",
                    },
                    {
                        "key": "option_b",
                        "label": "Kapasite Kaybını Kabul Et / DLM-03'ü Kullan",
                        "description": (
                            "Ek servis ücreti ödenmez. DLM-02 100 saat kapasiteyle devam eder; "
                            "gerekirse 1 L üretimi DLM-03 hattına kaydırılabilir."
                        ),
                        "cost_impact_tl": 0.0,
                        "capacity_note": "DLM-02: 100 saat · Duruş: 20 saat",
                    },
                ],
            },
        },
        {
            "trigger_day": 3,
            "code": "KRIZ-G02",
            "title": "Tedarikçi Gecikmesi – Meyve Konsantresi (GD-SKR)",
            "description": (
                "Soğuk zincir lojistik yoğunluğu nedeniyle ana şurup tedarikçisinde 2 günlük "
                "sevkiyat gecikmesi oluştu. Açık GD-SKR siparişleriniz gecikebilir."
            ),
            "event_type": CrisisEventType.SUPPLIER_DELAY,
            "payload_json": {
                "item_code": "GD-SKR",
                "delay_days": 2,
                "expedite_qty": 400.0,
                "expedite_cost": 11000.0,
                "options": [
                    {
                        "key": "option_a",
                        "label": "Ekspres Soğuk Zincir Kargo (+400 kg GD-SKR)",
                        "description": (
                            "Alternatif tedarikçiden ekspres kargo ile 400 kg GD-SKR anında "
                            "depo stoğuna alınır. Ek nakliye/fark maliyeti: 11.000 TL."
                        ),
                        "cost_impact_tl": 11000.0,
                        "capacity_note": "+400 kg GD-SKR anında stokta",
                    },
                    {
                        "key": "option_b",
                        "label": "Standart Sevkiyatı Bekle (+2 Gün Gecikme)",
                        "description": (
                            "Ek maliyet ödenmez ancak açık GD-SKR satın alma siparişlerinin "
                            "tedarik süresi 2 gün uzar."
                        ),
                        "cost_impact_tl": 0.0,
                        "capacity_note": "Açık GD-SKR siparişleri +2 gün",
                    },
                ],
            },
        },
    ],
}
