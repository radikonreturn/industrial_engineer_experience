"""Textile sector configuration and production engine integration contract.

This module registers the Textile industry metadata, process stages, machine
archetypes, and integration points so the shared ERP core and Entry Screen can
route users into `/factory/textile` without duplicating ERP modules. The full
Textile production simulation engine can plug directly into `TextileEngineAdapter`
when ready.
"""

from __future__ import annotations

from typing import Any

TEXTILE_SECTOR_CONFIG: dict[str, Any] = {
    "id": "textile",
    "key": "textile",
    "name": "Textile",
    "display_name": "Textile",
    "short_label": "Tekstil Üretimi · Dokuma & Konfeksiyon",
    "route": "/factory/textile",
    "engine_status": "CONFIGURED",
    "simulation_ready": False,
    "short_description": (
        "Weaving, dyeing, cutting, and garment line planning with shade-lot "
        "tracking and fabric quality control."
    ),
    "mission_summary": (
        "Tekstil üretim tesisi: iplik hazırlık, dokuma/örme, boya-terbiye, "
        "kesim-dikim ve kumaş kalite kontrol süreçleri için paylaşımlı ERP "
        "entegrasyon katmanı."
    ),
    "planning_horizon_days": 10,
    "production_stages": [
        {
            "code": "STG-01",
            "name": "Yarn Preparation & Warping",
            "local_name": "İplik Hazırlık & Çözgü",
            "primary_unit": "kg",
            "key_constraint": "Yarn lot moisture & twist uniformity",
        },
        {
            "code": "STG-02",
            "name": "Weaving & Knitting",
            "local_name": "Dokuma & Örme",
            "primary_unit": "m",
            "key_constraint": "Loom RPM efficiency & warp beam changeover time",
        },
        {
            "code": "STG-03",
            "name": "Dyeing & Finishing",
            "local_name": "Boya & Terbiye",
            "primary_unit": "kg",
            "key_constraint": "Color-sequence bath cleaning (dark-to-light purge)",
        },
        {
            "code": "STG-04",
            "name": "Cutting & Sewing",
            "local_name": "Kesim & Konfeksiyon",
            "primary_unit": "adet",
            "key_constraint": "Line balancing (SMV) & marker fabric utilization",
        },
        {
            "code": "STG-05",
            "name": "Fabric Quality & Packing",
            "local_name": "Kumaş Kalite & Paketleme",
            "primary_unit": "adet",
            "key_constraint": "4-Point fabric defect scoring & shade consistency",
        },
    ],
    "machine_archetypes": [
        {
            "code_prefix": "DOK",
            "type": "AIR_JET_LOOM",
            "name": "Air-Jet Weaving Loom",
            "capacity_metric": "picks/min & meter/hour",
        },
        {
            "code_prefix": "ORM",
            "type": "CIRCULAR_KNITTING",
            "name": "Circular Knitting Machine",
            "capacity_metric": "kg/shift",
        },
        {
            "code_prefix": "BOY",
            "type": "JET_DYEING_UNIT",
            "name": "HT Jet Dyeing Vessel",
            "capacity_metric": "batch kg & liquor ratio",
        },
        {
            "code_prefix": "KES",
            "type": "AUTO_CUTTER",
            "name": "Automated CNC Fabric Cutter",
            "capacity_metric": "plies/hour",
        },
        {
            "code_prefix": "DIK",
            "type": "SEWING_LINE",
            "name": "Modular Sewing Line",
            "capacity_metric": "SMV / operator-hours",
        },
    ],
    "kpi_focus": [
        "Loom & Line OEE (%)",
        "4-Point Fabric Defect Rate (pts / 100 m²)",
        "Dye-House Shade Continuity (%)",
        "Marker Fabric Utilization (%)",
        "On-Time Delivery (OTD %)",
    ],
    "shared_erp_modules": [
        "Inventory & Lot Traceability",
        "Multi-Level BOM (Yarn -> Greige -> Dyed -> Garment)",
        "Work Orders & Line Capacity",
        "Procurement & Supplier Quality",
        "Quality Management (QM / SPC / NCR)",
        "Plant Maintenance (PM / MTBF / MTTR)",
        "Factory Scorecard",
    ],
    "engine_integration_points": [
        {
            "hook": "seed_blueprint",
            "module": "sectors.textile.TextileEngineAdapter.get_sector_blueprint",
            "status": "INTERFACE_READY",
            "description": "Supplies Textile items, multi-level fabric BOMs, looms, dye vats, and sales orders to the shared ERP seed loader.",
        },
        {
            "hook": "setup_changeover_matrix",
            "module": "sectors.textile.TextileEngineAdapter.get_setup_matrix_rules",
            "status": "INTERFACE_READY",
            "description": "Defines warp beam knotting times and dye-vat dark-to-light washout durations.",
        },
        {
            "hook": "capacity_calculator",
            "module": "sectors.textile.TextileEngineAdapter.get_capacity_rules",
            "status": "INTERFACE_READY",
            "description": "Maps fabric meterage, GSM weight, and garment SMV into shared WorkOrder machine hours.",
        },
        {
            "hook": "qm_pm_profiles",
            "module": "sectors.qm_pm_defaults.QM_PM_BLUEPRINTS['textile']",
            "status": "INTERFACE_READY",
            "description": "Connects 4-point fabric inspection plans, shade tolerances, and loom preventive maintenance schedules.",
        },
    ],
}


class TextileEngineAdapter:
    """Extensible integration contract for the Textile simulation engine.

    Shared ERP services can query this adapter without coupling to a specific
    industry implementation. Full Textile production datasets and rules will
    populate these methods in the dedicated Textile engine phase.
    """

    industry_id: str = "textile"

    @classmethod
    def is_simulation_ready(cls) -> bool:
        return bool(TEXTILE_SECTOR_CONFIG["simulation_ready"])

    @classmethod
    def get_sector_blueprint(cls) -> dict[str, Any]:
        return TEXTILE_SECTOR_CONFIG

    @classmethod
    def get_capacity_rules(cls) -> dict[str, Any]:
        return {
            "shift_hours_per_week": 80.0,
            "horizon_days": TEXTILE_SECTOR_CONFIG["planning_horizon_days"],
            "supports_overtime_shift": True,
            "unit_conversion": "SMV / meterage -> machine hours",
        }

    @classmethod
    def get_setup_matrix_rules(cls) -> dict[str, Any]:
        return {
            "warp_beam_change_min": 120,
            "dye_dark_to_light_wash_min": 90,
            "style_changeover_min": 45,
        }
