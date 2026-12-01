"""Automated end-to-end tests for Phase 3: Crisis Engine, Factory Scorecard & Multi-Sector."""

from __future__ import annotations

from io import BytesIO

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.main import app
from test_excel_engine import (
    _compute_expected_values,
    _download_template,
    _inject_cached_values_into_xlsx,
)


@pytest.fixture()
def client() -> TestClient:
    """Provide a TestClient reset to default plastic_injection sector before each test."""
    with TestClient(app) as test_client:
        res = test_client.post("/api/sandbox/reset", json={"sector": "plastic_injection"})
        assert res.status_code == 200
        yield test_client


def test_day_progression_and_crisis_option_a(client: TestClient) -> None:
    """Verify Day 2 breakdown (express repair) and Day 3 urgent order acceptance (SIP-104)."""
    state1 = client.get("/api/simulation/state").json()
    assert state1["active_sector"] == "plastic_injection"
    assert state1["current_day"] == 1
    assert state1["status"] == "RUNNING"
    assert state1["active_crises"] == []

    # Advance Day 1 -> Day 2: triggers KRIZ-01 (ENJ-02 breakdown)
    state2 = client.post("/api/simulation/advance-day").json()
    assert state2["current_day"] == 2
    assert len(state2["active_crises"]) == 1
    kriz1 = state2["active_crises"][0]
    assert kriz1["code"] == "KRIZ-01"
    assert state2["downtime_hours"] == 24.0

    machines_during = {m["code"]: m for m in client.get("/api/machines").json()}
    assert machines_during["ENJ-02"]["weekly_capacity_hours"] == 96.0
    assert machines_during["ENJ-02"]["status"] == "MAINTENANCE"

    # Cannot advance while active crisis unresolved
    blocked = client.post("/api/simulation/advance-day")
    assert blocked.status_code == 400
    assert "KRIZ-01" in blocked.json()["detail"]

    # Resolve KRIZ-01 with Option A (Express Repair: 12,500 TL, restores 120h, downtime 6h)
    res_k1 = client.post(
        f"/api/simulation/crises/{kriz1['id']}/resolve",
        json={"action_key": "option_a"},
    )
    assert res_k1.status_code == 200
    state2_resolved = res_k1.json()
    assert state2_resolved["active_crises"] == []
    assert state2_resolved["extra_costs"] == 12500.0
    assert state2_resolved["downtime_hours"] == 6.0

    machines_after = {m["code"]: m for m in client.get("/api/machines").json()}
    assert machines_after["ENJ-02"]["weekly_capacity_hours"] == 120.0
    assert machines_after["ENJ-02"]["status"] == "IDLE"

    # Advance Day 2 -> Day 3: triggers KRIZ-02 (Urgent Order SIP-104)
    state3 = client.post("/api/simulation/advance-day").json()
    assert state3["current_day"] == 3
    assert len(state3["active_crises"]) == 1
    kriz2 = state3["active_crises"][0]
    assert kriz2["code"] == "KRIZ-02"

    # Resolve KRIZ-02 with Option A (Accept urgent order SIP-104)
    res_k2 = client.post(
        f"/api/simulation/crises/{kriz2['id']}/resolve",
        json={"action_key": "option_a"},
    )
    assert res_k2.status_code == 200
    orders = {o["order_no"]: o for o in client.get("/api/sales-orders").json()}
    assert "SIP-104" in orders
    assert orders["SIP-104"]["quantity"] == 10000
    assert orders["SIP-104"]["due_day"] == 5


def test_crisis_option_b_tradeoffs(client: TestClient) -> None:
    """Verify Option B keeps repair cost 0 (ENJ-02 stays 96h) and adds 8,000 TL on declined order."""
    state2 = client.post("/api/simulation/advance-day").json()
    kriz1 = state2["active_crises"][0]
    res1 = client.post(
        f"/api/simulation/crises/{kriz1['id']}/resolve",
        json={"action_key": "option_b"},
    ).json()
    assert res1["extra_costs"] == 0.0
    assert res1["downtime_hours"] == 24.0
    machines = {m["code"]: m for m in client.get("/api/machines").json()}
    assert machines["ENJ-02"]["weekly_capacity_hours"] == 96.0
    assert machines["ENJ-02"]["status"] == "IDLE"

    state3 = client.post("/api/simulation/advance-day").json()
    kriz2 = state3["active_crises"][0]
    res2 = client.post(
        f"/api/simulation/crises/{kriz2['id']}/resolve",
        json={"action_key": "option_b"},
    ).json()
    assert res2["extra_costs"] == 8000.0
    orders = {o["order_no"]: o for o in client.get("/api/sales-orders").json()}
    assert "SIP-104" not in orders


def test_full_week_combined_scorecard_with_excel_and_erp(client: TestClient) -> None:
    """Verify Combined Final Score integrates Phase 2 Excel (40%) + Phase 3 ERP (60%)."""
    # 1. Submit perfect Phase 2 Excel workbook (score = 100.0)
    template_bytes = _download_template(client)
    wb = openpyxl.load_workbook(BytesIO(template_bytes), data_only=False)
    expected = _compute_expected_values(wb)
    for row in range(4, 8):
        wb["MRP_Hesabi"][f"F{row}"] = f"=SUM({expected[('MRP_Hesabi', f'F{row}')]})"
        wb["MRP_Hesabi"][f"G{row}"] = f"=MAX(0, F{row}+E{row}-D{row})"
    for row in range(4, 7):
        wb["Kapasite_Plani"][f"E{row}"] = f"=ROUND({expected[('Kapasite_Plani', f'E{row}')]}, 2)"
        wb["Kapasite_Plani"][f"F{row}"] = f"=E{row}/120"
        wb["Kapasite_Plani"][f"G{row}"] = f'=IF(E{row}<=120, "UYGUN", "AŞIM")'
    buf = BytesIO()
    wb.save(buf)
    saved = _inject_cached_values_into_xlsx(buf.getvalue(), expected)
    grade_res = client.post(
        "/api/excel/grade",
        files={"file": ("perfect.xlsx", saved, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert grade_res.status_code == 200
    assert grade_res.json()["score"] == 100.0

    # 2. Procure needed raw materials & packaging on Day 1
    items = {i["code"]: i for i in client.get("/api/items").json()}
    machines = {m["code"]: m for m in client.get("/api/machines").json()}
    orders = {o["order_no"]: o for o in client.get("/api/sales-orders").json()}

    for code, qty in [("HM-PP", 1200), ("HM-ABS", 800), ("HM-MB", 60), ("AMB-KL", 350)]:
        po = client.post(
            "/api/purchase-orders",
            json={"item_id": items[code]["id"], "quantity": qty, "lead_time_days": 1},
        ).json()
        assert client.post(f"/api/purchase-orders/{po['id']}/receive").status_code == 200

    # 3. Produce and fulfill all 3 sales orders on time
    for item_code, machine_code, qty, order_no in [
        ("MM-KLP", "ENJ-01", 25000, "SIP-101"),
        ("MM-BUAT", "ENJ-02", 8000, "SIP-102"),
        ("MM-FLT", "ENJ-03", 4000, "SIP-103"),
    ]:
        wo = client.post(
            "/api/work-orders",
            json={
                "item_id": items[item_code]["id"],
                "machine_id": machines[machine_code]["id"],
                "planned_qty": qty,
            },
        ).json()
        assert client.patch(f"/api/work-orders/{wo['id']}/status", json={"status": "COMPLETED"}).status_code == 200
        ful = client.post(f"/api/sales-orders/{orders[order_no]['id']}/fulfill")
        assert ful.status_code == 200
        assert ful.json()["fulfilled_day"] == 1

    # 4. Finish week and verify Factory Scorecard
    finished = client.post("/api/simulation/finish")
    assert finished.status_code == 200
    sim = finished.json()
    assert sim["status"] == "COMPLETED"
    sc = sim["scorecard"]
    assert sc["otd_pct"] == 100.0
    assert sc["on_time_orders"] == 3
    assert sc["oee"]["availability_pct"] == 100.0
    assert sc["oee"]["performance_pct"] == 100.0
    assert sc["oee"]["oee_pct"] > 90.0
    assert sc["costs"]["late_delivery_penalty"] == 0.0
    assert sc["excel_score"] == 100.0
    assert sc["final_score"] == round(0.40 * 100.0 + 0.60 * sc["erp_score"], 1)
    assert sc["passed"] is True


def test_multi_sector_food_bottling_and_supplier_delay_crisis(client: TestClient) -> None:
    """Verify switching to food_bottling sector, Excel template generation, and SUPPLIER_DELAY crisis."""
    sw = client.post("/api/simulation/switch-sector", json={"sector": "food_bottling"})
    assert sw.status_code == 200
    sim = sw.json()
    assert sim["active_sector"] == "food_bottling"
    assert sim["sector_name"] == "Gıda Dolum & Paketleme"
    assert sim["current_day"] == 1

    machines = {m["code"]: m for m in client.get("/api/machines").json()}
    assert set(machines.keys()) == {"DLM-01", "DLM-02", "DLM-03"}

    items = {i["code"]: i for i in client.get("/api/items").json()}
    assert {"GD-SU", "GD-SKR", "AMB-SIS", "AMB-SHR", "MM-MS500", "MM-MS1L", "MM-SU5L"} == set(
        items.keys()
    )

    orders = {o["order_no"]: o for o in client.get("/api/sales-orders").json()}
    assert set(orders.keys()) == {"SIP-201", "SIP-202", "SIP-203"}

    # Verify Phase 2 Excel template works seamlessly for food_bottling
    tpl_res = client.get("/api/excel/template")
    assert tpl_res.status_code == 200
    assert "Gida_Dolum_Planlama_Sablonu.xlsx" in tpl_res.headers["content-disposition"]
    wb = openpyxl.load_workbook(BytesIO(tpl_res.content), data_only=False)
    assert wb["MRP_Hesabi"]["A4"].value in {"GD-SKR", "GD-SU", "AMB-SHR", "AMB-SIS"}
    assert wb["Kapasite_Plani"]["A4"].value == "SIP-201"

    # Day 2: KRIZ-G01 (DLM-02 breakdown) -> resolve option_a
    s2 = client.post("/api/simulation/advance-day").json()
    assert s2["active_crises"][0]["code"] == "KRIZ-G01"
    client.post(
        f"/api/simulation/crises/{s2['active_crises'][0]['id']}/resolve",
        json={"action_key": "option_a"},
    )

    # Day 3: KRIZ-G02 (SUPPLIER_DELAY on GD-SKR) -> resolve option_a (+400 kg GD-SKR, +11,000 TL)
    s3 = client.post("/api/simulation/advance-day").json()
    assert s3["active_crises"][0]["code"] == "KRIZ-G02"
    assert s3["active_crises"][0]["event_type"] == "SUPPLIER_DELAY"

    res_delay = client.post(
        f"/api/simulation/crises/{s3['active_crises'][0]['id']}/resolve",
        json={"action_key": "option_a"},
    ).json()
    assert res_delay["extra_costs"] == 9500.0 + 11000.0

    items_after = {i["code"]: i for i in client.get("/api/items").json()}
    assert items_after["GD-SKR"]["current_stock"] == 820.0

    # Switch back to default plastic_injection
    back = client.post("/api/simulation/switch-sector", json={"sector": "plastic_injection"})
    assert back.status_code == 200
    assert back.json()["active_sector"] == "plastic_injection"
