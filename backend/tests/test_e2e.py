"""End-to-end verification tests for the core Mini-ERP API (adapted to 10-machine enterprise scale)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client() -> TestClient:
    """Provide a TestClient with a freshly reset sandbox before each test."""
    with TestClient(app) as test_client:
        res = test_client.post("/api/sandbox/reset", json={"sector": "plastic_injection"})
        assert res.status_code == 200
        yield test_client


def _by_code(records: list[dict], key: str = "code") -> dict[str, dict]:
    return {r[key]: r for r in records}


def test_initial_seed_state_and_dashboard(client: TestClient) -> None:
    """Verify seeded machines, inventory, BOMs, sales orders, and dashboard KPIs."""
    dashboard = client.get("/api/dashboard").json()
    assert dashboard["open_orders_count"] == 12
    # Critical: HM-ABS, HM-PA6 + 4 semi-finished (stock 0) + 10 finished goods (stock 0) = 16
    assert dashboard["critical_stock_count"] == 16
    assert dashboard["avg_machine_utilization_pct"] == 0.0
    assert dashboard["completed_work_orders_count"] == 0
    assert len(dashboard["sales_orders"]) == 12

    items = _by_code(client.get("/api/items").json())
    assert items["HM-PP"]["current_stock"] == 1400.0
    assert items["HM-ABS"]["current_stock"] == 350.0
    assert items["HM-ABS"]["is_critical"] is True
    assert items["HM-PA6"]["is_critical"] is True

    machines = _by_code(client.get("/api/machines").json())
    assert len(machines) == 10
    assert machines["ENJ-01"]["specs"]["tonnage"] == 80
    assert machines["ENJ-05"]["specs"]["tonnage"] == 160
    assert machines["ENJ-09"]["specs"]["tonnage"] == 400

    boms = client.get("/api/boms").json()
    assert len(boms) == 14  # 10 finished goods + 4 semi-finished goods


def test_full_end_to_end_engineering_flow(client: TestClient) -> None:
    """Verify tonnage check, hour calc, atomic MRP block, PO receipt, WO completion, SO fulfillment, and reset."""
    items = _by_code(client.get("/api/items").json())
    machines = _by_code(client.get("/api/machines").json())
    suppliers = _by_code(client.get("/api/suppliers").json())
    sales_orders = _by_code(client.get("/api/sales-orders").json(), key="order_no")

    mm_buat = items["MM-BUAT"]
    hm_abs = items["HM-ABS"]
    enj_01 = machines["ENJ-01"]
    enj_05 = machines["ENJ-05"]
    sip_103 = sales_orders["SIP-103"]  # 12,000 MM-BUAT

    # 1. Assign MM-BUAT (160T) to ENJ-01 (80T) -> Expect 400 tonnage error
    bad_wo = client.post(
        "/api/work-orders",
        json={
            "item_id": mm_buat["id"],
            "machine_id": enj_01["id"],
            "planned_qty": 12000,
        },
    )
    assert bad_wo.status_code == 400
    assert (
        bad_wo.json()["detail"]
        == "Tonaj uyumsuzluğu: Seçilen kalıp en az 160T pres gerektiriyor, ENJ-01 (80T) uygun değil."
    )

    # 2. Create valid WO for 12,000 MM-BUAT on ENJ-05 (160T)
    # Expected hours: (((12000 / 4) * 35) / 3600) + (60 / 60) = 29.1667 + 1.0 = 30.17
    wo_res = client.post(
        "/api/work-orders",
        json={
            "item_id": mm_buat["id"],
            "machine_id": enj_05["id"],
            "planned_qty": 12000,
        },
    )
    assert wo_res.status_code == 201
    wo = wo_res.json()
    assert wo["estimated_hours"] == 30.17
    assert wo["status"] == "PLANNED"
    assert wo["mold_code"] == "BUAT-M05"

    # Confirm machine utilization updated on ENJ-05 (30.17 / 160.0 = 18.9%)
    machines_after_wo = _by_code(client.get("/api/machines").json())
    assert machines_after_wo["ENJ-05"]["allocated_hours"] == 30.17
    assert machines_after_wo["ENJ-05"]["utilization_pct"] == round((30.17 / 160.0) * 100, 1)

    # Start production (PLANNED -> IN_PROGRESS)
    start_res = client.patch(
        f"/api/work-orders/{wo['id']}/status", json={"status": "IN_PROGRESS"}
    )
    assert start_res.status_code == 200
    assert start_res.json()["status"] == "IN_PROGRESS"

    # 3. Attempt to complete WO while HM-ABS is insufficient (need 12000*0.085*1.04=1060.8kg, have 350kg)
    fail_complete = client.patch(
        f"/api/work-orders/{wo['id']}/status", json={"status": "COMPLETED"}
    )
    assert fail_complete.status_code == 400
    assert "HM-ABS" in fail_complete.json()["detail"]

    # Confirm ZERO stock mutation happened (atomic check)
    items_after_fail = _by_code(client.get("/api/items").json())
    assert items_after_fail["HM-ABS"]["current_stock"] == 350.0
    assert items_after_fail["MM-BUAT"]["current_stock"] == 0.0

    # 4. Create & receive PO for HM-ABS (800 kg >= 400 kg MOQ)
    po_abs = client.post(
        "/api/purchase-orders",
        json={
            "item_id": hm_abs["id"],
            "supplier_id": suppliers["TED-STD"]["id"],
            "quantity": 800,
        },
    )
    assert po_abs.status_code == 201
    rec_abs = client.post(f"/api/purchase-orders/{po_abs.json()['id']}/receive")
    assert rec_abs.status_code == 200
    assert rec_abs.json()["status"] == "RECEIVED"

    # Complete the WO now that HM-ABS (1150kg), HM-MB-BYZ (60kg >= 37.44kg), AMB-KL (450 >= 240) are sufficient
    complete_res = client.patch(
        f"/api/work-orders/{wo['id']}/status", json={"status": "COMPLETED"}
    )
    assert complete_res.status_code == 200
    assert complete_res.json()["status"] == "COMPLETED"

    items_after_complete = _by_code(client.get("/api/items").json())
    assert items_after_complete["HM-ABS"]["current_stock"] == pytest.approx(89.2, abs=1e-4)
    assert items_after_complete["MM-BUAT"]["current_stock"] == pytest.approx(12000.0, abs=1e-4)

    # Fulfill SIP-103 (12,000 MM-BUAT)
    fulfill_res = client.post(f"/api/sales-orders/{sip_103['id']}/fulfill")
    assert fulfill_res.status_code == 200
    assert fulfill_res.json()["status"] == "FULFILLED"

    # 5. Reset sandbox and confirm exact initial state
    reset_res = client.post("/api/sandbox/reset")
    assert reset_res.status_code == 200
    items_reset = _by_code(client.get("/api/items").json())
    assert items_reset["HM-ABS"]["current_stock"] == 350.0
    assert items_reset["MM-BUAT"]["current_stock"] == 0.0
    assert client.get("/api/work-orders").json() == []
    assert client.get("/api/dashboard").json()["open_orders_count"] == 12


def test_horizon_capacity_overflow_rejection(client: TestClient) -> None:
    """Ensure 160h horizon machine capacity is strictly enforced."""
    items = _by_code(client.get("/api/items").json())
    machines = _by_code(client.get("/api/machines").json())

    # MM-KONSOL on ENJ-09 (1 cav, 52s, 90m setup): 12,000 units = 174.83h > 160h
    res = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-KONSOL"]["id"],
            "machine_id": machines["ENJ-09"]["id"],
            "planned_qty": 12000,
        },
    )
    assert res.status_code == 400
    assert "Kapasite aşımı" in res.json()["detail"]
    assert "160.00" in res.json()["detail"]


def test_sales_order_fulfillment_insufficient_stock(client: TestClient) -> None:
    """Verify shipping an order without stock returns a clear Turkish 400 error."""
    sales_orders = _by_code(client.get("/api/sales-orders").json(), key="order_no")
    res = client.post(f"/api/sales-orders/{sales_orders['SIP-101']['id']}/fulfill")
    assert res.status_code == 400
    assert "Yetersiz mamul stoğu" in res.json()["detail"]
