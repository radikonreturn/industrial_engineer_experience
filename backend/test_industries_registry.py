"""Automated tests for the multi-sector Industry Registry, Textile integration, and Plastic persistence."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app
from sectors.textile import TextileEngineAdapter


def test_industry_registry_lists_plastic_and_textile() -> None:
    """Verify /api/industries exposes both Plastic and Textile with proper routes and metadata."""
    with TestClient(app) as client:
        res = client.get("/api/industries")
        assert res.status_code == 200
        industries = res.json()
        by_id = {ind["id"]: ind for ind in industries}

        assert "plastic" in by_id
        assert "textile" in by_id

        plastic = by_id["plastic"]
        assert plastic["display_name"] == "Plastic"
        assert plastic["route"] == "/factory/plastic"
        assert plastic["backend_sector_key"] == "plastic_injection"
        assert plastic["simulation_ready"] is True
        assert plastic["metrics_summary"]["machines"] == 10

        textile = by_id["textile"]
        assert textile["display_name"] == "Textile"
        assert textile["route"] == "/factory/textile"
        assert textile["backend_sector_key"] == "textile"
        assert textile["engine_status"] == "CONFIGURED"


def test_textile_sector_detail_and_adapter_contract() -> None:
    """Verify Textile sector detail endpoint and production engine integration points."""
    with TestClient(app) as client:
        res = client.get("/api/industries/textile")
        assert res.status_code == 200
        detail = res.json()

        assert detail["id"] == "textile"
        assert detail["display_name"] == "Textile"
        assert detail["route"] == "/factory/textile"
        assert len(detail["production_stages"]) >= 5
        assert len(detail["machine_archetypes"]) >= 5
        assert len(detail["engine_integration_points"]) >= 4
        assert len(detail["shared_erp_modules"]) >= 5

        not_found = client.get("/api/industries/unknown_sector")
        assert not_found.status_code == 404

    assert TextileEngineAdapter.industry_id == "textile"
    assert TextileEngineAdapter.get_capacity_rules()["horizon_days"] == 10
    assert TextileEngineAdapter.get_setup_matrix_rules()["warp_beam_change_min"] > 0


def test_switching_to_textile_and_back_preserves_plastic_simulation_data() -> None:
    """Verify accessing Textile sector does not wipe or alter persistent Plastic ERP data."""
    with TestClient(app) as client:
        reset_res = client.post(
            "/api/simulation/switch-sector", json={"sector": "plastic_injection"}
        )
        assert reset_res.status_code == 200

        # Create a real Work Order and advance simulation day inside Plastic
        boms = client.get("/api/boms").json()
        machines = client.get("/api/machines").json()

        target_bom = next(
            b
            for b in boms
            if b.get("mold")
            and not (b["item"].get("specs") or {}).get("assembly_required")
        )
        target_machine = next(
            m
            for m in machines
            if m["machine_type"] == "INJECTION_PRESS"
            and m["specs"]["tonnage"] >= target_bom["mold"]["required_tonnage"]
        )

        wo_res = client.post(
            "/api/work-orders",
            json={
                "item_id": target_bom["item"]["id"],
                "machine_id": target_machine["id"],
                "mold_id": target_bom["mold"]["id"],
                "planned_qty": 1000,
            },
        )
        assert wo_res.status_code == 201
        created_wo_no = wo_res.json()["wo_no"]

        adv_res = client.post("/api/simulation/advance-day")
        assert adv_res.status_code == 200
        assert adv_res.json()["current_day"] == 2

        # User switches to Textile workspace (/factory/textile)
        textile_res = client.get("/api/industries/textile")
        assert textile_res.status_code == 200

        # User returns to Plastic (/factory/plastic): all simulation data MUST remain intact
        sim_state = client.get("/api/simulation/state").json()
        assert sim_state["active_sector"] == "plastic_injection"
        assert sim_state["current_day"] == 2

        work_orders = client.get("/api/work-orders").json()
        assert any(wo["wo_no"] == created_wo_no for wo in work_orders)
