"""Comprehensive integration tests for Quality Management (QM) & Plant Maintenance (PM)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client() -> TestClient:
    """Provide a TestClient cleanly reset to plastic_injection before each test."""
    with TestClient(app) as test_client:
        res = test_client.post("/api/sandbox/reset", json={"sector": "plastic_injection"})
        assert res.status_code == 200
        yield test_client


def _by_code(records: list[dict], key: str = "code") -> dict[str, dict]:
    return {r[key]: r for r in records}


def test_1_and_2_incoming_qc_fail_blocks_production_and_pass_enables_production(
    client: TestClient,
) -> None:
    """
    Scenario 1: Raw materials that fail quality inspection cannot be used in production.
    Scenario 2: Raw materials that pass inspection become available for production.
    """
    items = _by_code(client.get("/api/items").json())
    machines = _by_code(client.get("/api/machines").json())
    suppliers = _by_code(client.get("/api/suppliers").json())

    # HM-ABS starts at 350 kg; 12,000 MM-BUAT requires 12000 * 0.085 * 1.04 = 1060.8 kg
    wo = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-BUAT"]["id"],
            "machine_id": machines["ENJ-05"]["id"],
            "planned_qty": 12000,
        },
    ).json()

    # Order 800 kg HM-ABS and receive INTO INCOMING QC HOLD (require_qc=true)
    po1 = client.post(
        "/api/purchase-orders",
        json={
            "item_id": items["HM-ABS"]["id"],
            "supplier_id": suppliers["TED-STD"]["id"],
            "quantity": 800,
        },
    ).json()
    rec1 = client.post(f"/api/purchase-orders/{po1['id']}/receive?require_qc=true")
    assert rec1.status_code == 200

    # Verify stock is held in pending_qc_stock (NOT usable current_stock)
    items_hold = _by_code(client.get("/api/items").json())
    assert items_hold["HM-ABS"]["current_stock"] == 350.0
    assert items_hold["HM-ABS"]["pending_qc_stock"] == 800.0

    # Unapproved raw material MUST NOT be usable in production
    blocked_unapproved = client.patch(
        f"/api/work-orders/{wo['id']}/status", json={"status": "COMPLETED"}
    )
    assert blocked_unapproved.status_code == 400
    assert "onaysız malzeme" in blocked_unapproved.json()["detail"].lower()

    # Find the pending incoming inspection and REJECT all 800 kg -> moves to quarantine
    pending = client.get("/api/quality/inspections?status=PENDING").json()
    assert len(pending) == 1
    ins1 = pending[0]
    fail_res = client.post(
        f"/api/quality/inspections/{ins1['id']}/record",
        json={
            "inspected_qty": 800,
            "approved_qty": 0,
            "rejected_qty": 800,
            "defect_type": "Hammadde Nem / Kirlilik",
        },
    )
    assert fail_res.status_code == 200
    assert fail_res.json()["status"] == "FAILED"

    # Duplicate recording must be rejected
    dup_rec = client.post(
        f"/api/quality/inspections/{ins1['id']}/record",
        json={"inspected_qty": 800, "approved_qty": 800, "rejected_qty": 0},
    )
    assert dup_rec.status_code == 400

    # Rejected material is in quarantine_stock, still cannot be used in production!
    items_quar = _by_code(client.get("/api/items").json())
    assert items_quar["HM-ABS"]["current_stock"] == 350.0
    assert items_quar["HM-ABS"]["pending_qc_stock"] == 0.0
    assert items_quar["HM-ABS"]["quarantine_stock"] == 800.0

    blocked_quar = client.patch(
        f"/api/work-orders/{wo['id']}/status", json={"status": "COMPLETED"}
    )
    assert blocked_quar.status_code == 400

    # Scenario 2: Order a second 800 kg lot, receive into QC, PASS inspection -> becomes usable!
    po2 = client.post(
        "/api/purchase-orders",
        json={
            "item_id": items["HM-ABS"]["id"],
            "supplier_id": suppliers["TED-EXP"]["id"],
            "quantity": 800,
        },
    ).json()
    assert client.post(f"/api/purchase-orders/{po2['id']}/receive?require_qc=true").status_code == 200
    ins2 = client.get("/api/quality/inspections?status=PENDING").json()[0]
    pass_res = client.post(
        f"/api/quality/inspections/{ins2['id']}/record",
        json={"inspected_qty": 800, "approved_qty": 800, "rejected_qty": 0},
    )
    assert pass_res.status_code == 200
    assert pass_res.json()["status"] == "PASSED"

    items_ok = _by_code(client.get("/api/items").json())
    assert items_ok["HM-ABS"]["current_stock"] == 1150.0

    # Now production order succeeds!
    ok_wo = client.patch(
        f"/api/work-orders/{wo['id']}/status", json={"status": "COMPLETED"}
    )
    assert ok_wo.status_code == 200


def test_3_production_scrap_reflected_in_inventory_and_ncr(client: TestClient) -> None:
    """Scenario 3: Production scrap quantities update good_qty, inventory, NCR, and quality metrics."""
    items = _by_code(client.get("/api/items").json())
    machines = _by_code(client.get("/api/machines").json())

    # Produce 10,000 MM-KLP with 400 scrap -> 9,600 good enters inventory
    wo = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-KLP"]["id"],
            "machine_id": machines["ENJ-01"]["id"],
            "planned_qty": 10000,
        },
    ).json()

    done = client.patch(
        f"/api/work-orders/{wo['id']}/status",
        json={"status": "COMPLETED", "scrap_qty": 400},
    )
    assert done.status_code == 200
    wo_done = done.json()
    assert wo_done["good_qty"] == 9600
    assert wo_done["scrap_qty"] == 400

    items_after = _by_code(client.get("/api/items").json())
    assert items_after["MM-KLP"]["current_stock"] == 9600.0

    q_dash = client.get("/api/quality/dashboard").json()
    assert q_dash["kpis"]["total_scrap_qty"] >= 400.0


def test_4_failed_final_inspection_cannot_be_shipped(client: TestClient) -> None:
    """Scenario 4: Products that fail final inspection are quarantined and cannot be shipped."""
    items = _by_code(client.get("/api/items").json())
    machines = _by_code(client.get("/api/machines").json())
    orders = _by_code(client.get("/api/sales-orders").json(), key="order_no")

    # SIP-101 needs 30,000 MM-KLP. Produce 30,000 with require_final_qc=True
    wo = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-KLP"]["id"],
            "machine_id": machines["ENJ-01"]["id"],
            "planned_qty": 30000,
        },
    ).json()
    done = client.patch(
        f"/api/work-orders/{wo['id']}/status",
        json={"status": "COMPLETED", "require_final_qc": True},
    )
    assert done.status_code == 200
    assert done.json()["qc_status"] == "PENDING"

    # Cannot ship while awaiting final QC
    ship_pending = client.post(f"/api/sales-orders/{orders['SIP-101']['id']}/fulfill")
    assert ship_pending.status_code == 400
    assert "onaylanmayan ürünler sevk edilemez" in ship_pending.json()["detail"].lower()

    # Fail final QC (reject 3,000, approve 27,000) -> 3,000 quarantined, 27,000 < 30,000 -> STILL cannot ship!
    pending_final = client.get("/api/quality/inspections?inspection_type=FINAL&status=PENDING").json()
    assert len(pending_final) == 1
    rec = client.post(
        f"/api/quality/inspections/{pending_final[0]['id']}/record",
        json={
            "inspected_qty": 30000,
            "approved_qty": 27000,
            "rejected_qty": 3000,
            "defect_type": "Final Muayene Reddi",
        },
    )
    assert rec.status_code == 200

    items_q = _by_code(client.get("/api/items").json())
    assert items_q["MM-KLP"]["current_stock"] == 27000.0
    assert items_q["MM-KLP"]["quarantine_stock"] == 3000.0

    ship_failed = client.post(f"/api/sales-orders/{orders['SIP-101']['id']}/fulfill")
    assert ship_failed.status_code == 400


def test_5_6_7_breakdown_reduces_capacity_blocks_wo_and_restores_after_completion(
    client: TestClient,
) -> None:
    """
    Scenario 5: Machine breakdowns reduce available production capacity.
    Scenario 6: New operations cannot be assigned to broken machines (alternatives suggested & reassign works).
    Scenario 7: Machines become available again after maintenance completion (spare parts deducted).
    """
    items = _by_code(client.get("/api/items").json())
    machines = _by_code(client.get("/api/machines").json())
    enj05 = machines["ENJ-05"]
    valf = items["YDK-VALF"]  # stock = 4

    # Create a planned WO on ENJ-05 first so we can also test reassigning it
    planned_wo = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-BUAT"]["id"],
            "machine_id": enj05["id"],
            "planned_qty": 4000,
        },
    ).json()

    # Trigger a 20h breakdown maintenance work order on ENJ-05 using 1x YDK-VALF
    mwo_res = client.post(
        "/api/maintenance/work-orders",
        json={
            "machine_id": enj05["id"],
            "maintenance_type": "BREAKDOWN",
            "priority": "CRITICAL",
            "description": "ENJ-05 hidrolik valf arızası",
            "downtime_hours": 20.0,
            "labor_hours": 10.0,
            "labor_rate": 350.0,
            "spare_parts": [{"item_id": valf["id"], "qty": 1}],
            "start_immediately": True,
        },
    )
    assert mwo_res.status_code == 201
    mwo = mwo_res.json()

    # Scenario 5: Capacity dropped 160 -> 140 and status is BREAKDOWN
    m_after_bd = _by_code(client.get("/api/machines").json())
    assert m_after_bd["ENJ-05"]["status"] == "BREAKDOWN"
    assert m_after_bd["ENJ-05"]["weekly_capacity_hours"] == 140.0

    # Scenario 6: New production WO cannot be assigned to broken ENJ-05
    blocked = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-BUAT"]["id"],
            "machine_id": enj05["id"],
            "planned_qty": 2000,
        },
    )
    assert blocked.status_code == 400
    assert "arızalı" in blocked.json()["detail"].lower()

    # Alternative machine suggestion & reassigning planned WO
    alts = client.get(f"/api/maintenance/machines/{enj05['id']}/alternatives").json()
    assert any(a["machine_code"] == "ENJ-06" for a in alts)
    reassigned = client.post(
        f"/api/work-orders/{planned_wo['id']}/reassign",
        json={"target_machine_id": alts[0]["machine_id"]},
    )
    assert reassigned.status_code == 200
    assert reassigned.json()["machine_id"] == alts[0]["machine_id"]

    # Scenario 7: Complete maintenance -> spare part deducted, machine becomes IDLE again, new WO succeeds!
    comp = client.post(f"/api/maintenance/work-orders/{mwo['id']}/complete", json={})
    assert comp.status_code == 200
    # Cost = 10h * 350 + 1 * 4200 = 7700 TL
    assert comp.json()["maintenance_cost"] == 7700.0

    # Duplicate complete must fail
    assert client.post(f"/api/maintenance/work-orders/{mwo['id']}/complete", json={}).status_code == 400

    items_sp = _by_code(client.get("/api/items").json())
    assert items_sp["YDK-VALF"]["current_stock"] == 3.0

    m_restored = _by_code(client.get("/api/machines").json())
    assert m_restored["ENJ-05"]["status"] == "IDLE"

    new_wo = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-BUAT"]["id"],
            "machine_id": enj05["id"],
            "planned_qty": 2000,
        },
    )
    assert new_wo.status_code == 201


def test_8_and_9_preventive_maintenance_capacity_and_cost_in_reports(
    client: TestClient,
) -> None:
    """
    Scenario 8: Preventive maintenance deducts time from planned machine capacity.
    Scenario 9: Maintenance costs are reflected in PM dashboard and Factory Scorecard reports.
    """
    schedules = client.get("/api/maintenance/schedules").json()
    pb_enj05 = next(s for s in schedules if s["code"] == "PB-ENJ05")

    pm_before = client.get("/api/maintenance/dashboard").json()["kpis"]["total_maintenance_cost"]
    sc_before = client.get("/api/simulation/state").json()["live_preview"]["costs"]["maintenance_cost"]
    assert pm_before == sc_before

    # Trigger preventive schedule PB-ENJ05 (6h planned duration + 1x YDK-FLTR @ 540 TL)
    mwo = client.post(f"/api/maintenance/schedules/{pb_enj05['id']}/trigger").json()
    assert mwo["maintenance_type"] == "PREVENTIVE"

    # Duplicate trigger while open must be blocked
    assert client.post(f"/api/maintenance/schedules/{pb_enj05['id']}/trigger").status_code == 400

    # Scenario 8: Planned capacity deducted from ENJ-05 (160 -> 154)
    machines = _by_code(client.get("/api/machines").json())
    assert machines["ENJ-05"]["weekly_capacity_hours"] == 154.0

    # Complete preventive MWO -> cost = 6*350 + 540 = 2640 TL
    done = client.post(f"/api/maintenance/work-orders/{mwo['id']}/complete", json={}).json()
    assert done["maintenance_cost"] == 2640.0

    # Scenario 9: Reflected in BOTH PM dashboard and Factory Scorecard
    pm_after = client.get("/api/maintenance/dashboard").json()["kpis"]["total_maintenance_cost"]
    sc_after = client.get("/api/simulation/state").json()["live_preview"]["costs"]["maintenance_cost"]
    assert pm_after == pytest.approx(pm_before + 2640.0, abs=1e-2)
    assert sc_after == pytest.approx(sc_before + 2640.0, abs=1e-2)


def test_10_quality_and_maintenance_simulation_events_affect_metrics(
    client: TestClient,
) -> None:
    """Scenario 10: QM & PM simulation events mutate real DB records and affect KPIs/Scorecard."""
    catalog = client.get("/api/simulation/event-catalog").json()
    assert len(catalog) == 10
    assert len([e for e in catalog if e["category"] == "QUALITY"]) == 5
    assert len([e for e in catalog if e["category"] == "MAINTENANCE"]) == 5

    # Trigger QM-EV01 (8% incoming rejection -> quarantine + NCR) and resolve with replacement
    s1 = client.post("/api/simulation/trigger-event", json={"event_code": "QM-EV01"}).json()
    ev1 = next(c for c in s1["active_crises"] if c["code"] == "QM-EV01")
    q_mid = client.get("/api/quality/dashboard").json()
    assert q_mid["kpis"]["quarantined_stock_total"] >= 40.0
    assert q_mid["kpis"]["open_ncr_count"] >= 1

    res1 = client.post(
        f"/api/simulation/crises/{ev1['id']}/resolve",
        json={"action_key": "request_replacement"},
    )
    assert res1.status_code == 200
    assert len(client.get("/api/purchase-orders").json()) >= 1

    # Trigger QM-EV02 (SPC out-of-control mold drift) -> confirm SPC out_of_control_count >= 1
    s2 = client.post("/api/simulation/trigger-event", json={"event_code": "QM-EV02"}).json()
    ev2 = next(c for c in s2["active_crises"] if c["code"] == "QM-EV02")
    spc = client.get("/api/quality/spc").json()
    assert spc["xbar_r"]["out_of_control_count"] >= 1
    assert (
        client.post(
            f"/api/simulation/crises/{ev2['id']}/resolve",
            json={"action_key": "stop_and_maintain"},
        ).status_code
        == 200
    )

    # Trigger PM-EV01 (Critical machine breakdown) -> confirm downtime & maintenance cost impact Scorecard
    s3 = client.post("/api/simulation/trigger-event", json={"event_code": "PM-EV01"}).json()
    ev3 = next(c for c in s3["active_crises"] if c["code"] == "PM-EV01")
    assert s3["downtime_hours"] >= 16.0

    s3_res = client.post(
        f"/api/simulation/crises/{ev3['id']}/resolve",
        json={"action_key": "stop_and_repair"},
    ).json()
    assert s3_res["live_preview"]["costs"]["maintenance_cost"] > 0
    assert s3_res["live_preview"]["oee"]["availability_pct"] < 100.0
