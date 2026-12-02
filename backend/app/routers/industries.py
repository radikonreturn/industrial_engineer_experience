"""REST endpoints for the extensible multi-sector Industry Registry."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, status

from sectors.industries import get_industry_config, list_industries

router = APIRouter(tags=["Industry Registry"])


@router.get("")
def get_industries() -> list[dict[str, Any]]:
    """Return all selectable industries registered in the platform."""
    return list_industries()


@router.get("/{industry_id}")
def get_industry_detail(industry_id: str) -> dict[str, Any]:
    """Return sector-specific configuration and engine integration metadata."""
    try:
        return get_industry_config(industry_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Sektör bulunamadı: {industry_id}",
        ) from exc
