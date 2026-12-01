"""Plastic Injection Molding (Plastik Enjeksiyon) sector dataset and crisis definitions."""

from __future__ import annotations

from typing import Any

from app.models import CrisisEventType, ItemType, MachineStatus, SalesOrderStatus

SECTOR_DEF: dict[str, Any] = {
    "key": "plastic_injection",
    "name": "Plastik Enjeksiyon",
    "short_label": "Pilot Sektör: Plastik Enjeksiyon – Hafta 1",
    "excel_filename": "Plastik_Enjeksiyon_Planlama_Sablonu.xlsx",
    "mission_summary": (
        "SIP-101 (25.000 MM-KLP), SIP-102 (8.000 MM-BUAT) ve SIP-103 (4.000 MM-FLT) "
        "siparişlerini 5 iş günü içinde teslim günlerine göre planlayın. Eksik hammaddeleri "
        "tedarik edin, kalıp tonajına uygun enjeksiyon preslerine iş emri atayın, hafta ortası "
        "krizlerini yönetin ve mamulleri zamanında sevk edin."
    ),
    "machines": [
        {
            "code": "ENJ-01",
            "name": "80 Ton Enjeksiyon Presi",
            "status": MachineStatus.IDLE,
            "weekly_capacity_hours": 120.0,
            "specs": {"tonnage": 80, "hourly_cost": 320, "sector": "plastic_injection"},
        },
        {
            "code": "ENJ-02",
            "name": "160 Ton Enjeksiyon Presi",
            "status": MachineStatus.IDLE,
            "weekly_capacity_hours": 120.0,
            "specs": {"tonnage": 160, "hourly_cost": 450, "sector": "plastic_injection"},
        },
        {
            "code": "ENJ-03",
            "name": "250 Ton Enjeksiyon Presi",
            "status": MachineStatus.IDLE,
            "weekly_capacity_hours": 120.0,
            "specs": {"tonnage": 250, "hourly_cost": 620, "sector": "plastic_injection"},
        },
    ],
    "items": [
        {
            "code": "HM-PP",
            "name": "PP Granül",
            "type": ItemType.RAW_MATERIAL,
            "unit": "kg",
            "current_stock": 450.0,
            "safety_stock": 200.0,
            "unit_cost": 42.0,
            "specs": {"polymer": "Polypropylene", "melt_flow_index": 12},
        },
        {
            "code": "HM-ABS",
            "name": "ABS Granül",
            "type": ItemType.RAW_MATERIAL,
            "unit": "kg",
            "current_stock": 180.0,
            "safety_stock": 250.0,
            "unit_cost": 68.0,
            "specs": {"polymer": "ABS", "melt_flow_index": 18},
        },
        {
            "code": "HM-MB",
            "name": "Siyah Masterbatch Boya",
            "type": ItemType.RAW_MATERIAL,
            "unit": "kg",
            "current_stock": 40.0,
            "safety_stock": 15.0,
            "unit_cost": 150.0,
            "specs": {"color": "RAL 9005 Siyah", "carrier": "Universal"},
        },
        {
            "code": "AMB-KL",
            "name": "Sevkiyat Kolisi",
            "type": ItemType.PACKAGING,
            "unit": "adet",
            "current_stock": 120.0,
            "safety_stock": 50.0,
            "unit_cost": 25.0,
            "specs": {"dimensions_cm": "60x40x40", "ply": "Dopel"},
        },
        {
            "code": "MM-KLP",
            "name": "Otomotiv Kablo Klipsi",
            "type": ItemType.FINISHED_GOOD,
            "unit": "adet",
            "current_stock": 0.0,
            "safety_stock": 2000.0,
            "unit_cost": 1.25,
            "specs": {"sector": "Otomotiv", "part_weight_g": 15},
        },
        {
            "code": "MM-BUAT",
            "name": "Elektrik Buat Kutusu",
            "type": ItemType.FINISHED_GOOD,
            "unit": "adet",
            "current_stock": 0.0,
            "safety_stock": 500.0,
            "unit_cost": 8.50,
            "specs": {"sector": "Elektrik", "part_weight_g": 85},
        },
        {
            "code": "MM-FLT",
            "name": "Hava Filtresi Kapağı",
            "type": ItemType.FINISHED_GOOD,
            "unit": "adet",
            "current_stock": 0.0,
            "safety_stock": 300.0,
            "unit_cost": 16.50,
            "specs": {"sector": "Otomotiv Yan Sanayi", "part_weight_g": 220},
        },
    ],
    "molds": [
        {
            "code": "KLP-M01",
            "name": "Kablo Klipsi 8 Gözlü Kalıp",
            "finished_good_code": "MM-KLP",
            "cavity_count": 8,
            "cycle_time_sec": 20.0,
            "setup_time_min": 45.0,
            "required_tonnage": 80,
        },
        {
            "code": "BUAT-M02",
            "name": "Buat Kutusu 4 Gözlü Kalıp",
            "finished_good_code": "MM-BUAT",
            "cavity_count": 4,
            "cycle_time_sec": 35.0,
            "setup_time_min": 60.0,
            "required_tonnage": 160,
        },
        {
            "code": "FLT-M03",
            "name": "Hava Filtresi 2 Gözlü Kalıp",
            "finished_good_code": "MM-FLT",
            "cavity_count": 2,
            "cycle_time_sec": 50.0,
            "setup_time_min": 90.0,
            "required_tonnage": 250,
        },
    ],
    "boms": [
        {"parent_code": "MM-KLP", "component_code": "HM-PP", "quantity_per_unit": 0.015, "scrap_rate": 0.05},
        {"parent_code": "MM-KLP", "component_code": "HM-MB", "quantity_per_unit": 0.001, "scrap_rate": 0.05},
        {"parent_code": "MM-BUAT", "component_code": "HM-ABS", "quantity_per_unit": 0.085, "scrap_rate": 0.04},
        {"parent_code": "MM-BUAT", "component_code": "HM-MB", "quantity_per_unit": 0.003, "scrap_rate": 0.04},
        {"parent_code": "MM-BUAT", "component_code": "AMB-KL", "quantity_per_unit": 0.02, "scrap_rate": 0.00},
        {"parent_code": "MM-FLT", "component_code": "HM-PP", "quantity_per_unit": 0.220, "scrap_rate": 0.03},
        {"parent_code": "MM-FLT", "component_code": "HM-MB", "quantity_per_unit": 0.005, "scrap_rate": 0.03},
        {"parent_code": "MM-FLT", "component_code": "AMB-KL", "quantity_per_unit": 0.05, "scrap_rate": 0.00},
    ],
    "sales_orders": [
        {
            "order_no": "SIP-101",
            "customer_name": "Otomotiv A.Ş.",
            "item_code": "MM-KLP",
            "quantity": 25000,
            "due_day": 3,
            "status": SalesOrderStatus.OPEN,
        },
        {
            "order_no": "SIP-102",
            "customer_name": "Enerji Sistemleri Ltd.",
            "item_code": "MM-BUAT",
            "quantity": 8000,
            "due_day": 4,
            "status": SalesOrderStatus.OPEN,
        },
        {
            "order_no": "SIP-103",
            "customer_name": "Filtre Sanayi A.Ş.",
            "item_code": "MM-FLT",
            "quantity": 4000,
            "due_day": 5,
            "status": SalesOrderStatus.OPEN,
        },
    ],
    "crises": [
        {
            "trigger_day": 2,
            "code": "KRIZ-01",
            "title": "ENJ-02 (160T) Hidrolik Arızası",
            "description": (
                "ENJ-02 (160 Ton) enjeksiyon presinde ana hidrolik basınç valfi arızalandı. "
                "Presin haftalık kapasitesi 24 saat düşerek 120 saatten 96 saate indi ve "
                "plansız duruş kaydedildi. Müdahale stratejinizi seçin."
            ),
            "event_type": CrisisEventType.MACHINE_BREAKDOWN,
            "payload_json": {
                "machine_code": "ENJ-02",
                "capacity_loss_hours": 24.0,
                "repair_cost": 12500.0,
                "reduced_downtime_hours": 6.0,
                "options": [
                    {
                        "key": "option_a",
                        "label": "Bakım Ekibi Çağır – Ekspres Onarım",
                        "description": (
                            "Dış teknik servis ile ekspres valf değişimi yapılır. "
                            "ENJ-02 kapasitesi tekrar 120 saate çıkar ve plansız duruş 6 saate düşer."
                        ),
                        "cost_impact_tl": 12500.0,
                        "capacity_note": "ENJ-02: 120 saat · Duruş: 6 saat",
                    },
                    {
                        "key": "option_b",
                        "label": "Kapasite Kaybını Kabul Et / İşi ENJ-03'e Kaydır",
                        "description": (
                            "Ek bakım maliyeti ödenmez. ENJ-02 haftayı 96 saat kapasiteyle sürdürür; "
                            "gerekirse 160T kalıpları 250T ENJ-03 presinde planlayabilirsiniz."
                        ),
                        "cost_impact_tl": 0.0,
                        "capacity_note": "ENJ-02: 96 saat · Duruş: 24 saat",
                    },
                ],
            },
        },
        {
            "trigger_day": 3,
            "code": "KRIZ-02",
            "title": "Acil Müşteri Talebi – Otomotiv A.Ş.",
            "description": (
                "Ana müşteriniz Otomotiv A.Ş., montaj hattındaki ani talep artışı nedeniyle "
                "Gün 5 teslimli 10.000 adet ek MM-KLP (Otomotiv Kablo Klipsi) siparişi (SIP-104) "
                "talep ediyor. Hammadde ve makine kapasitenizi göz önünde bulundurarak karar verin."
            ),
            "event_type": CrisisEventType.URGENT_ORDER,
            "payload_json": {
                "order_no": "SIP-104",
                "customer_name": "Otomotiv A.Ş. (Acil)",
                "item_code": "MM-KLP",
                "quantity": 10000,
                "due_day": 5,
                "decline_penalty": 8000.0,
                "options": [
                    {
                        "key": "option_a",
                        "label": "Acil Siparişi Kabul Et (SIP-104 Ekle)",
                        "description": (
                            "10.000 adet MM-KLP için Gün 5 teslimli SIP-104 siparişi açılır. "
                            "Ek PP Granül ve Masterbatch ihtiyacını karşılayıp üretimi planlamanız gerekir."
                        ),
                        "cost_impact_tl": 0.0,
                        "capacity_note": "+10.000 adet MM-KLP (~7,7 saat ENJ-01)",
                    },
                    {
                        "key": "option_b",
                        "label": "Kapasite Yetersizliği Nedeniyle Reddet",
                        "description": (
                            "Acil sipariş reddedilir. Mevcut plan bozulmaz ancak sözleşme gereği "
                            "8.000 TL müşteri telafi / fırsat maliyeti kaydedilir."
                        ),
                        "cost_impact_tl": 8000.0,
                        "capacity_note": "Mevcut plan korunur",
                    },
                ],
            },
        },
    ],
}
