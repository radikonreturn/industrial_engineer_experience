"""Modular multi-sector registry for the Virtual Factory Simulator."""

from __future__ import annotations

from typing import Any

from sectors.food_bottling import SECTOR_DEF as FOOD_BOTTLING_SECTOR
from sectors.plastic_injection import SECTOR_DEF as PLASTIC_INJECTION_SECTOR

DEFAULT_SECTOR = "plastic_injection"

SECTORS: dict[str, dict[str, Any]] = {
    PLASTIC_INJECTION_SECTOR["key"]: PLASTIC_INJECTION_SECTOR,
    FOOD_BOTTLING_SECTOR["key"]: FOOD_BOTTLING_SECTOR,
}


def get_sector_definition(sector_key: str | None) -> dict[str, Any]:
    """Return a registered sector definition, raising ValueError if unknown."""
    key = sector_key or DEFAULT_SECTOR
    if key not in SECTORS:
        raise ValueError(f"Unknown sector: {key}")
    return SECTORS[key]


def list_sectors() -> list[dict[str, str]]:
    """Return lightweight metadata for all playable sectors."""
    return [
        {
            "key": sec["key"],
            "name": sec["name"],
            "short_label": sec["short_label"],
            "mission_summary": sec["mission_summary"],
        }
        for sec in SECTORS.values()
    ]
