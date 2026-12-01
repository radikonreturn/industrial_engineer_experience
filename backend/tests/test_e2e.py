"""End-to-end verification tests for the Plastic Injection Mini-ERP API."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client() -> TestClient:
    """Provide a TestClient with a freshly reset sandbox before each test."""
    with TestClient(app) as test_client:
        res = test_client.post("/api/sandbox/reset")
        assert res.status_code == 200
        yield test_client


def _by_code(records: list[dict], key: str = "code") -> dict[str, dict]:
    return {r[key]: r for r in records}


def test_initial_seed_state_and_dashboard(client: TestClient) -> None:
    """Verify seeded machines, inventory, BOMs, sales orders, and dashboard KPIs."""
    dashboard = client.get("/api/dashboard").json()
    assert dashboard["open_orders_count"] == 3
    # HM-ABS (180 < 250) + MM-KLP (0 < 2000) + MM-BUAT (0 < 500) + MM-FLT (0 < 300) = 4 critical items
    assert dashboard["critical_stock_count"] == 4
    assert dashboard["avg_machine_utilization_pct"] == 0.0
    assert dashboard["completed_work_orders_count"] == 0
    assert len(dashboard["sales_orders"]) == 3

    items = _by_code(client.get("/api/items").json())
    assert items["HM-PP"]["current_stock"] == 450.0
    assert items["HM-ABS"]["current_stock"] == 180.0
    assert items["HM-ABS"]["is_critical"] is True
    assert items["HM-MB"]["current_stock"] == 40.0
    assert items["AMB-KL"]["current_stock"] == 120.0

    raw_only = client.get("/api/items?type=RAW_MATERIAL").json()
    assert {i["code"] for i in raw_only} == {"HM-PP", "HM-ABS", "HM-MB"}

    machines = _by_code(client.get("/api/machines").json())
    assert set(machines.keys()) == {"ENJ-01", "ENJ-02", "ENJ-03"}
    assert machines["ENJ-01"]["specs"]["tonnage"] == 80
    assert machines["ENJ-02"]["specs"]["tonnage"] == 160
    assert machines["ENJ-03"]["specs"]["tonnage"] == 250

    boms = client.get("/api/boms").json()
    assert len(boms) == 3


def test_full_end_to_end_engineering_flow(client: TestClient) -> None:
    """Verify tonnage check, hour calc, atomic MRP block, PO receipt, WO completion, SO fulfillment, and reset."""
    items = _by_code(client.get("/api/items").json())
    machines = _by_code(client.get("/api/machines").json())
    sales_orders = _by_code(client.get("/api/sales-orders").json(), key="order_no")

    mm_buat = items["MM-BUAT"]
    hm_abs = items["HM-ABS"]
    amb_kl = items["AMB-KL"]
    enj_01 = machines["ENJ-01"]
    enj_02 = machines["ENJ-02"]
    sip_102 = sales_orders["SIP-102"]

    # 1. Assign MM-BUAT (160T) to ENJ-01 (80T) -> Expect 400 tonnage error
    bad_wo = client.post(
        "/api/work-orders",
        json={
            "item_id": mm_buat["id"],
            "machine_id": enj_01["id"],
            "planned_qty": 8000,
        },
    )
    assert bad_wo.status_code == 400
    assert (
        bad_wo.json()["detail"]
        == "Tonaj uyumsuzluğu: Seçilen kalıp en az 160T pres gerektiriyor, ENJ-01 (80T) uygun değil."
    )

    # 2. Create valid WO for 8,000 MM-BUAT on ENJ-02 (160T)
    # Expected hours: (((8000 / 4) * 35) / 3600) + (60 / 60) = 19.4444 + 1.0 = 20.44
    wo_res = client.post(
        "/api/work-orders",
        json={
            "item_id": mm_buat["id"],
            "machine_id": enj_02["id"],
            "planned_qty": 8000,
        },
    )
    assert wo_res.status_code == 201
    wo = wo_res.json()
    assert wo["estimated_hours"] == 20.44
    assert wo["status"] == "PLANNED"
    assert wo["mold_code"] == "BUAT-M02"

    # Confirm machine utilization updated on ENJ-02
    machines_after_wo = _by_code(client.get("/api/machines").json())
    assert machines_after_wo["ENJ-02"]["allocated_hours"] == 20.44
    assert machines_after_wo["ENJ-02"]["utilization_pct"] == round((20.44 / 120.0) * 100, 1)

    # Start production (PLANNED -> IN_PROGRESS)
    start_res = client.patch(
        f"/api/work-orders/{wo['id']}/status", json={"status": "IN_PROGRESS"}
    )
    assert start_res.status_code == 200
    assert start_res.json()["status"] == "IN_PROGRESS"

    # 3. Attempt to complete WO while HM-ABS (and AMB-KL) are insufficient -> Expect atomic 400 rejection
    fail_complete = client.patch(
        f"/api/work-orders/{wo['id']}/status", json={"status": "COMPLETED"}
    )
    assert fail_complete.status_code == 400
    assert "HM-ABS" in fail_complete.json()["detail"]
    assert "AMB-KL" in fail_complete.json()["detail"]

    # Confirm ZERO stock mutation happened (atomic check)
    items_after_fail = _by_code(client.get("/api/items").json())
    assert items_after_fail["HM-ABS"]["current_stock"] == 180.0
    assert items_after_fail["HM-MB"]["current_stock"] == 40.0
    assert items_after_fail["AMB-KL"]["current_stock"] == 120.0
    assert items_after_fail["MM-BUAT"]["current_stock"] == 0.0

    # 4. Create & receive POs for HM-ABS (need 707.2 kg, have 180 -> order 600 kg) and AMB-KL (need 160, have 120 -> order 100)
    po_abs = client.post(
        "/api/purchase-orders",
        json={"item_id": hm_abs["id"], "quantity": 600, "lead_time_days": 2},
    )
    assert po_abs.status_code == 201
    po_abs_id = po_abs.json()["id"]
    rec_abs = client.post(f"/api/purchase-orders/{po_abs_id}/receive")
    assert rec_abs.status_code == 200
    assert rec_abs.json()["status"] == "RECEIVED"

    po_amb = client.post(
        "/api/purchase-orders",
        json={"item_id": amb_kl["id"], "quantity": 100, "lead_time_days": 1},
    )
    assert po_amb.status_code == 201
    rec_amb = client.post(f"/api/purchase-orders/{po_amb.json()['id']}/receive")
    assert rec_amb.status_code == 200

    # Complete the WO now that materials are stocked
    complete_res = client.patch(
        f"/api/work-orders/{wo['id']}/status", json={"status": "COMPLETED"}
    )
    assert complete_res.status_code == 200
    assert complete_res.json()["status"] == "COMPLETED"

    # Verify raw material deduction and finished good increase
    # HM-ABS: 180 + 600 - (8000 * 0.085 * 1.04 = 707.2) = 72.8
    # HM-MB:  40 - (8000 * 0.003 * 1.04 = 24.96) = 15.04
    # AMB-KL: 120 + 100 - (8000 * 0.02 * 1.00 = 160.0) = 60.0
    # MM-BUAT: 0 + 8000 = 8000.0
    items_after_complete = _by_code(client.get("/api/items").json())
    assert items_after_complete["HM-ABS"]["current_stock"] == pytest.approx(72.8, abs=1e-4)
    assert items_after_complete["HM-MB"]["current_stock"] == pytest.approx(15.04, abs=1e-4)
    assert items_after_complete["AMB-KL"]["current_stock"] == pytest.approx(60.0, abs=1e-4)
    assert items_after_complete["MM-BUAT"]["current_stock"] == pytest.approx(8000.0, abs=1e-4)

    # Fulfill SIP-102 (8,000 MM-BUAT)
    fulfill_res = client.post(f"/api/sales-orders/{sip_102['id']}/fulfill")
    assert fulfill_res.status_code == 200
    assert fulfill_res.json()["status"] == "FULFILLED"

    items_after_ship = _by_code(client.get("/api/items").json())
    assert items_after_ship["MM-BUAT"]["current_stock"] == 0.0

    # Verify stock movements audit trail contains PO_RECEIPT, WO_CONSUMPTION, WO_PRODUCTION, SO_SHIPMENT
    dashboard = client.get("/api/dashboard").json()
    reasons = {m["reason"] for m in dashboard["recent_stock_movements"]}
    assert {"PO_RECEIPT", "WO_CONSUMPTION", "WO_PRODUCTION", "SO_SHIPMENT"}.issubset(reasons)
    assert dashboard["open_orders_count"] == 2
    assert dashboard["completed_work_orders_count"] == 1

    # 5. Reset sandbox and confirm exact initial state
    reset_res = client.post("/api/sandbox/reset")
    assert reset_res.status_code == 200

    items_reset = _by_code(client.get("/api/items").json())
    assert items_reset["HM-ABS"]["current_stock"] == 180.0
    assert items_reset["HM-MB"]["current_stock"] == 40.0
    assert items_reset["AMB-KL"]["current_stock"] == 120.0
    assert items_reset["MM-BUAT"]["current_stock"] == 0.0
    assert client.get("/api/work-orders").json() == []
    assert client.get("/api/purchase-orders").json() == []
    assert client.get("/api/dashboard").json()["open_orders_count"] == 3


def test_weekly_capacity_overflow_rejection(client: TestClient) -> None:
    """Ensure weekly machine capacity (>120h) is strictly enforced."""
    items = _by_code(client.get("/api/items").json())
    machines = _by_code(client.get("/api/machines").json())

    # MM-FLT on ENJ-03: 4000 units = 29.28h. 18000 units = (((18000/2)*50)/3600)+1.5 = 126.5h > 120h
    res = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-FLT"]["id"],
            "machine_id": machines["ENJ-03"]["id"],
            "planned_qty": 18000,
        },
    )
    assert res.status_code == 400
    assert "Kapasite aşımı" in res.json()["detail"]
    assert "120.00" in res.json()["detail"]


def test_sales_order_fulfillment_insufficient_stock(client: TestClient) -> None:
    """Verify shipping an order without stock returns a clear Turkish 400 error."""
    sales_orders = _by_code(client.get("/api/sales-orders").json(), key="order_no")
    res = client.post(f"/api/sales-orders/{sales_orders['SIP-101']['id']}/fulfill")
    assert res.status_code == 400
    assert "Yetersiz mamul stoğu" in res.json()["detail"]
