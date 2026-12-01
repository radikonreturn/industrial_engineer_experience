"""Automated end-to-end tests for Phase 3: Crisis Engine, Factory Scorecard & Multi-Sector."""

from __future__ import annotations

from io import BytesIO

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.main import app
from test_excel_engine import (
    _download_template,
    _inject_cached_values_into_xlsx,
    _load_expected_values_for_workbook,
)


@pytest.fixture()
def client() -> TestClient:
    """Provide a TestClient reset to default plastic_injection sector before each test."""
    with TestClient(app) as test_client:
        res = test_client.post("/api/sandbox/reset", json={"sector": "plastic_injection"})
        assert res.status_code == 200
        yield test_client


def test_day_progression_and_crisis_option_a(client: TestClient) -> None:
    """Verify Day 3 ENJ-05 breakdown (express repair) and Day 6 urgent order acceptance (SIP-113)."""
    state1 = client.get("/api/simulation/state").json()
    assert state1["active_sector"] == "plastic_injection"
    assert state1["current_day"] == 1
    assert state1["max_days"] == 10
    assert state1["status"] == "RUNNING"

    # Day 1 -> Day 2 (no crisis) -> Day 3 (triggers KRIZ-01 on ENJ-05)
    assert client.post("/api/simulation/advance-day").json()["current_day"] == 2
    state3 = client.post("/api/simulation/advance-day").json()
    assert state3["current_day"] == 3
    assert len(state3["active_crises"]) == 1
    kriz1 = state3["active_crises"][0]
    assert kriz1["code"] == "KRIZ-01"
    assert state3["downtime_hours"] == 24.0

    machines_during = {m["code"]: m for m in client.get("/api/machines").json()}
    assert machines_during["ENJ-05"]["weekly_capacity_hours"] == 136.0
    assert machines_during["ENJ-05"]["status"] == "MAINTENANCE"

    # Cannot advance while active crisis unresolved
    blocked = client.post("/api/simulation/advance-day")
    assert blocked.status_code == 400
    assert "KRIZ-01" in blocked.json()["detail"]

    # Resolve KRIZ-01 with Option A (Express Repair: 12,500 TL, restores 160h, downtime 6h)
    state3_resolved = client.post(
        f"/api/simulation/crises/{kriz1['id']}/resolve",
        json={"action_key": "option_a"},
    ).json()
    assert state3_resolved["active_crises"] == []
    assert state3_resolved["extra_costs"] == 12500.0
    assert state3_resolved["downtime_hours"] == 6.0

    machines_after = {m["code"]: m for m in client.get("/api/machines").json()}
    assert machines_after["ENJ-05"]["weekly_capacity_hours"] == 160.0
    assert machines_after["ENJ-05"]["status"] == "IDLE"

    # Advance Day 3 -> 4 -> 5 -> 6: triggers KRIZ-02 (Urgent Order SIP-113)
    client.post("/api/simulation/advance-day")
    client.post("/api/simulation/advance-day")
    state6 = client.post("/api/simulation/advance-day").json()
    assert state6["current_day"] == 6
    kriz2 = state6["active_crises"][0]
    assert kriz2["code"] == "KRIZ-02"

    # Resolve KRIZ-02 with Option A (Accept urgent order SIP-113)
    res_k2 = client.post(
        f"/api/simulation/crises/{kriz2['id']}/resolve",
        json={"action_key": "option_a"},
    )
    assert res_k2.status_code == 200
    orders = {o["order_no"]: o for o in client.get("/api/sales-orders").json()}
    assert "SIP-113" in orders
    assert orders["SIP-113"]["quantity"] == 15000
    assert orders["SIP-113"]["due_day"] == 9


def test_crisis_option_b_tradeoffs(client: TestClient) -> None:
    """Verify Option B keeps repair cost 0 (ENJ-05 stays 136h) and adds 8,000 TL on declined order."""
    client.post("/api/simulation/advance-day")
    state3 = client.post("/api/simulation/advance-day").json()
    kriz1 = state3["active_crises"][0]
    res1 = client.post(
        f"/api/simulation/crises/{kriz1['id']}/resolve",
        json={"action_key": "option_b"},
    ).json()
    assert res1["extra_costs"] == 0.0
    assert res1["downtime_hours"] == 24.0
    machines = {m["code"]: m for m in client.get("/api/machines").json()}
    assert machines["ENJ-05"]["weekly_capacity_hours"] == 136.0

    client.post("/api/simulation/advance-day")
    client.post("/api/simulation/advance-day")
    state6 = client.post("/api/simulation/advance-day").json()
    kriz2 = state6["active_crises"][0]
    res2 = client.post(
        f"/api/simulation/crises/{kriz2['id']}/resolve",
        json={"action_key": "option_b"},
    ).json()
    assert res2["extra_costs"] == 8000.0
    orders = {o["order_no"]: o for o in client.get("/api/sales-orders").json()}
    assert "SIP-113" not in orders


def test_combined_scorecard_with_excel_and_erp_on_food_bottling(client: TestClient) -> None:
    """Verify Combined Final Score integrates Phase 2 Excel (40%) + Phase 3 ERP (60%) on food_bottling."""
    assert client.post("/api/simulation/switch-sector", json={"sector": "food_bottling"}).status_code == 200

    # Submit perfect Excel workbook for food_bottling
    tpl_res = client.get("/api/excel/template")
    assert tpl_res.status_code == 200
    wb = openpyxl.load_workbook(BytesIO(tpl_res.content), data_only=False)
    expected = _load_expected_values_for_workbook(wb)
    for (sheet_name, cell_ref), val in expected.items():
        row_num = int(cell_ref[1:])
        col = cell_ref[0]
        if sheet_name == "MRP_Hesabi":
            wb[sheet_name][cell_ref] = f"=SUM({val})" if col == "F" else f"=MAX(0, F{row_num}+E{row_num}-D{row_num})"
        else:
            if col == "E":
                wb[sheet_name][cell_ref] = f"=ROUND({val}, 2)"
            elif col == "F":
                wb[sheet_name][cell_ref] = f"=E{row_num}/120"
            else:
                wb[sheet_name][cell_ref] = f'=IF(E{row_num}<=120, "UYGUN", "AŞIM")'
    buf = BytesIO()
    wb.save(buf)
    saved = _inject_cached_values_into_xlsx(buf.getvalue(), expected)
    grade_res = client.post(
        "/api/excel/grade",
        files={"file": ("food_perfect.xlsx", saved, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert grade_res.status_code == 200
    assert grade_res.json()["score"] == 100.0

    # Procure materials & fulfill all 3 food_bottling orders on Day 1
    items = {i["code"]: i for i in client.get("/api/items").json()}
    machines = {m["code"]: m for m in client.get("/api/machines").json()}
    suppliers = {s["code"]: s for s in client.get("/api/suppliers").json()}
    orders = {o["order_no"]: o for o in client.get("/api/sales-orders").json()}

    for code, qty in [("GD-SU", 26000), ("GD-SKR", 1200), ("AMB-SIS", 22000), ("AMB-SHR", 3200)]:
        po = client.post(
            "/api/purchase-orders",
            json={"item_id": items[code]["id"], "supplier_id": suppliers["TED-STD"]["id"], "quantity": qty},
        ).json()
        assert client.post(f"/api/purchase-orders/{po['id']}/receive").status_code == 200

    for item_code, machine_code, qty, order_no in [
        ("MM-MS500", "DLM-01", 20000, "SIP-201"),
        ("MM-MS1L", "DLM-02", 10000, "SIP-202"),
        ("MM-SU5L", "DLM-03", 4000, "SIP-203"),
    ]:
        wo = client.post(
            "/api/work-orders",
            json={"item_id": items[item_code]["id"], "machine_id": machines[machine_code]["id"], "planned_qty": qty},
        ).json()
        assert client.patch(f"/api/work-orders/{wo['id']}/status", json={"status": "COMPLETED"}).status_code == 200
        assert client.post(f"/api/sales-orders/{orders[order_no]['id']}/fulfill").status_code == 200

    finished = client.post("/api/simulation/finish")
    assert finished.status_code == 200
    sc = finished.json()["scorecard"]
    assert sc["otd_pct"] == 100.0
    assert sc["excel_score"] == 100.0
    assert sc["final_score"] == round(0.40 * 100.0 + 0.60 * sc["erp_score"], 1)
    assert sc["passed"] is True


def test_multi_sector_food_bottling_supplier_delay_crisis(client: TestClient) -> None:
    """Verify food_bottling sector 5-day horizon and SUPPLIER_DELAY crisis resolution."""
    sw = client.post("/api/simulation/switch-sector", json={"sector": "food_bottling"})
    assert sw.status_code == 200
    assert sw.json()["max_days"] == 5

    # Day 2: KRIZ-G01 -> option_a
    s2 = client.post("/api/simulation/advance-day").json()
    assert s2["active_crises"][0]["code"] == "KRIZ-G01"
    client.post(
        f"/api/simulation/crises/{s2['active_crises'][0]['id']}/resolve",
        json={"action_key": "option_a"},
    )

    # Day 3: KRIZ-G02 (SUPPLIER_DELAY on GD-SKR) -> option_a (+400 kg GD-SKR, +11,000 TL)
    s3 = client.post("/api/simulation/advance-day").json()
    assert s3["active_crises"][0]["code"] == "KRIZ-G02"
    res_delay = client.post(
        f"/api/simulation/crises/{s3['active_crises'][0]['id']}/resolve",
        json={"action_key": "option_a"},
    ).json()
    assert res_delay["extra_costs"] == 9500.0 + 11000.0
    items_after = {i["code"]: i for i in client.get("/api/items").json()}
    assert items_after["GD-SKR"]["current_stock"] == 820.0

    # Switch back to default plastic_injection
    assert client.post("/api/simulation/switch-sector", json={"sector": "plastic_injection"}).status_code == 200
