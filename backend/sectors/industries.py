"""Extensible top-level Industry Registry connecting Entry Screen selections to sector modules.

New industries can be added to `INDUSTRY_REGISTRY` without modifying the entry
screen UI or duplicating shared ERP services.
"""

from __future__ import annotations

from typing import Any

from sectors.plastic_injection import SECTOR_DEF as PLASTIC_INJECTION_SECTOR
from sectors.textile import TEXTILE_SECTOR_CONFIG


def _build_plastic_industry_entry() -> dict[str, Any]:
    machines = PLASTIC_INJECTION_SECTOR.get("machines", [])
    items = PLASTIC_INJECTION_SECTOR.get("items", [])
    molds = PLASTIC_INJECTION_SECTOR.get("molds", [])
    orders = PLASTIC_INJECTION_SECTOR.get("sales_orders", [])
    return {
        "id": "plastic",
        "display_name": "Plastic",
        "backend_sector_key": PLASTIC_INJECTION_SECTOR["key"],
        "short_label": PLASTIC_INJECTION_SECTOR["short_label"],
        "route": "/factory/plastic",
        "engine_status": "ACTIVE",
        "simulation_ready": True,
        "short_description": (
            "Injection molding presses, multi-level BOM, mold tonnage constraints, "
            "resin purging, and assembly planning."
        ),
        "mission_summary": PLASTIC_INJECTION_SECTOR["mission_summary"],
        "planning_horizon_days": int(PLASTIC_INJECTION_SECTOR.get("total_days", 10)),
        "metrics_summary": {
            "machines": len(machines),
            "items": len(items),
            "molds": len(molds),
            "sales_orders": len(orders),
        },
        "shared_erp_modules": [
            "Inventory & Warehouse",
            "Multi-Level BOM & Molds",
            "Production & Work Orders",
            "Procurement & Supplier MOQ",
            "Quality Management (QM / SPC / NCR)",
            "Plant Maintenance (PM / MTBF / MTTR)",
            "Excel Planning & Grading",
            "Factory Scorecard",
        ],
    }


def _build_textile_industry_entry() -> dict[str, Any]:
    return {
        "id": TEXTILE_SECTOR_CONFIG["id"],
        "display_name": TEXTILE_SECTOR_CONFIG["display_name"],
        "backend_sector_key": TEXTILE_SECTOR_CONFIG["key"],
        "short_label": TEXTILE_SECTOR_CONFIG["short_label"],
        "route": TEXTILE_SECTOR_CONFIG["route"],
        "engine_status": TEXTILE_SECTOR_CONFIG["engine_status"],
        "simulation_ready": TEXTILE_SECTOR_CONFIG["simulation_ready"],
        "short_description": TEXTILE_SECTOR_CONFIG["short_description"],
        "mission_summary": TEXTILE_SECTOR_CONFIG["mission_summary"],
        "planning_horizon_days": TEXTILE_SECTOR_CONFIG["planning_horizon_days"],
        "production_stages": TEXTILE_SECTOR_CONFIG["production_stages"],
        "machine_archetypes": TEXTILE_SECTOR_CONFIG["machine_archetypes"],
        "kpi_focus": TEXTILE_SECTOR_CONFIG["kpi_focus"],
        "shared_erp_modules": TEXTILE_SECTOR_CONFIG["shared_erp_modules"],
        "engine_integration_points": TEXTILE_SECTOR_CONFIG["engine_integration_points"],
    }


INDUSTRY_REGISTRY: dict[str, dict[str, Any]] = {
    "plastic": _build_plastic_industry_entry(),
    "textile": _build_textile_industry_entry(),
}


def list_industries() -> list[dict[str, Any]]:
    """Return all registered selectable industries in display order."""
    return list(INDUSTRY_REGISTRY.values())


def get_industry_config(industry_id: str) -> dict[str, Any]:
    """Return full configuration for a registered industry ID."""
    key = (industry_id or "").strip().lower()
    if key not in INDUSTRY_REGISTRY:
        raise ValueError(f"Unknown industry: {industry_id}")
    return INDUSTRY_REGISTRY[key]
