"""Automated verification suite for Phase 4 Enterprise Factory Scale-Up."""

from __future__ import annotations

from io import BytesIO

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client() -> TestClient:
    """Provide a TestClient cleanly reset to the 10-day plastic_injection sector."""
    with TestClient(app) as test_client:
        res = test_client.post("/api/sandbox/reset", json={"sector": "plastic_injection"})
        assert res.status_code == 200
        yield test_client


def _by_code(records: list[dict], key: str = "code") -> dict[str, dict]:
    return {r[key]: r for r in records}


def test_enterprise_seed_scale(client: TestClient) -> None:
    """Confirm 10 machines, 4 semi-finished, 10 finished goods, 12 orders, 2 suppliers, 10-day horizon."""
    machines = client.get("/api/machines").json()
    assert len(machines) == 10
    m_map = _by_code(machines)
    assert m_map["ENJ-01"]["specs"]["tonnage"] == 80
    assert m_map["ENJ-09"]["specs"]["tonnage"] == 400
    assert m_map["MNT-01"]["machine_type"] == "ASSEMBLY_LINE"
    assert m_map["ENJ-01"]["base_capacity_hours"] == 160.0
    assert m_map["ENJ-01"]["overtime_enabled"] is False

    items = client.get("/api/items").json()
    semi = [i for i in items if i["type"] == "SEMI_FINISHED"]
    fg = [i for i in items if i["type"] == "FINISHED_GOOD"]
    raw_pkg = [i for i in items if i["type"] in ("RAW_MATERIAL", "PACKAGING")]
    assert len(semi) == 4
    assert len(fg) == 10
    assert len(raw_pkg) == 7

    i_map = _by_code(items)
    assert i_map["HM-ABS"]["is_critical"] is True
    assert i_map["HM-PA6"]["is_critical"] is True

    orders = client.get("/api/sales-orders").json()
    assert len(orders) == 12

    suppliers = client.get("/api/suppliers").json()
    assert len(suppliers) == 2
    s_map = _by_code(suppliers)
    assert s_map["TED-STD"]["lead_time_days"] == 3
    assert s_map["TED-EXP"]["lead_time_days"] == 1
    assert s_map["TED-EXP"]["price_multiplier"] == 1.2
    assert s_map["TED-EXP"]["moq_multiplier"] == 0.5

    sim = client.get("/api/simulation/state").json()
    assert sim["max_days"] == 10


def test_sequence_dependent_purging_setup(client: TestClient) -> None:
    """Test BLACK -> WHITE (+90 min) and resin switch (+60 min) sequence purging."""
    items = _by_code(client.get("/api/items").json())
    machines = _by_code(client.get("/api/machines").json())

    # First WO on ENJ-01: MM-KLP (PP, BLACK) -> 0 min purging
    # Base hours for 8000 MM-KLP (8 cav, 20s, 45m setup): ((8000/8)*20)/3600 + 0.75 = 5.5556 + 0.75 = 6.31h
    wo1 = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-KLP"]["id"],
            "machine_id": machines["ENJ-01"]["id"],
            "planned_qty": 8000,
        },
    )
    assert wo1.status_code == 201
    assert wo1.json()["purging_setup_min"] == 0.0
    assert wo1.json()["estimated_hours"] == 6.31

    # Second WO on ENJ-01: MM-DUY (PP, WHITE) -> BLACK -> WHITE triggers +90 min (+1.5h) purging!
    # Base hours for 8000 MM-DUY (8 cav, 22s, 45m setup): ((8000/8)*22)/3600 + 0.75 = 6.1111 + 0.75 = 6.8611h
    # With +90m purging (+1.5h): 6.8611 + 1.5 = 8.36h
    wo2 = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-DUY"]["id"],
            "machine_id": machines["ENJ-01"]["id"],
            "planned_qty": 8000,
        },
    )
    assert wo2.status_code == 201
    assert wo2.json()["purging_setup_min"] == 90.0
    assert wo2.json()["estimated_hours"] == 8.36
    assert "90 dk" in (wo2.json()["purging_note"] or "")

    # Third WO on ENJ-03: MM-SOKET (PA6, BLACK) -> then MM-KAPAK (PP, WHITE) -> BLACK->WHITE 90m
    # Also test PA6 BLACK -> PP BLACK (different resin family -> +60 min) on ENJ-07:
    # MM-FAN (PA6, BLACK, 250T) -> YM-FLT-UST (PP, BLACK, 250T) = +60 min purging
    wo_pa6 = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-FAN"]["id"],
            "machine_id": machines["ENJ-07"]["id"],
            "planned_qty": 1000,
        },
    )
    assert wo_pa6.status_code == 201
    assert wo_pa6.json()["purging_setup_min"] == 0.0

    wo_pp = client.post(
        "/api/work-orders",
        json={
            "item_id": items["YM-FLT-UST"]["id"],
            "machine_id": machines["ENJ-07"]["id"],
            "planned_qty": 1000,
        },
    )
    assert wo_pp.status_code == 201
    assert wo_pp.json()["purging_setup_min"] == 60.0
    assert "PA6 -> PP" in (wo_pp.json()["purging_note"] or "")


def test_supplier_moq_and_express_pricing(client: TestClient) -> None:
    """Test MOQ rejection (400) for Standard supplier and 0.5x MOQ + 1.2x price for Express."""
    items = _by_code(client.get("/api/items").json())
    suppliers = _by_code(client.get("/api/suppliers").json())

    hm_abs = items["HM-ABS"]  # base MOQ = 400 kg, unit_cost = 68 TL
    std = suppliers["TED-STD"]
    exp = suppliers["TED-EXP"]

    # Standard supplier below 400 kg MOQ -> 400 Bad Request
    bad_po = client.post(
        "/api/purchase-orders",
        json={"item_id": hm_abs["id"], "supplier_id": std["id"], "quantity": 250},
    )
    assert bad_po.status_code == 400
    assert "MOQ" in bad_po.json()["detail"]

    # Express supplier allows 250 kg (>= 400 * 0.5 = 200 kg), 1.2x price, 1-day lead time
    ok_exp = client.post(
        "/api/purchase-orders",
        json={"item_id": hm_abs["id"], "supplier_id": exp["id"], "quantity": 250},
    )
    assert ok_exp.status_code == 201
    po = ok_exp.json()
    assert po["lead_time_days"] == 1
    assert po["delivery_day"] == 2
    assert po["total_cost"] == pytest.approx(250 * 68.0 * 1.20, abs=1e-2)
    assert po["supplier_tier"] == "EXPRESS"


def test_multilevel_bom_assembly_enforcement_and_overtime(client: TestClient) -> None:
    """Verify assembly WO blocks without semi-finished parts, succeeds after producing them, and overtime toggles cleanly."""
    items = _by_code(client.get("/api/items").json())
    machines = _by_code(client.get("/api/machines").json())

    # Toggle overtime ON for ENJ-07 (160h -> 240h, hourly cost 620 -> 930)
    ot_on = client.patch(
        f"/api/machines/{machines['ENJ-07']['id']}/overtime",
        json={"overtime_enabled": True},
    )
    assert ot_on.status_code == 200
    assert ot_on.json()["weekly_capacity_hours"] == 240.0
    assert ot_on.json()["effective_hourly_cost"] == 930.0

    # Assigning assembly product MM-FLT-SET to an injection press -> rejected 400
    wrong_line = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-FLT-SET"]["id"],
            "machine_id": machines["ENJ-07"]["id"],
            "planned_qty": 1000,
        },
    )
    assert wrong_line.status_code == 400
    assert "Montaj Hattına" in wrong_line.json()["detail"]

    # Create assembly WO on MNT-01
    wo_asm = client.post(
        "/api/work-orders",
        json={
            "item_id": items["MM-FLT-SET"]["id"],
            "machine_id": machines["MNT-01"]["id"],
            "planned_qty": 1000,
        },
    )
    assert wo_asm.status_code == 201

    # Attempting to complete MM-FLT-SET before producing YM-FLT-UST & YM-FLT-ALT -> atomic 400 rejection
    fail_asm = client.patch(
        f"/api/work-orders/{wo_asm.json()['id']}/status",
        json={"status": "COMPLETED"},
    )
    assert fail_asm.status_code == 400
    assert "YM-FLT-UST" in fail_asm.json()["detail"]
    assert "YM-FLT-ALT" in fail_asm.json()["detail"]
    assert "yarı mamulü" in fail_asm.json()["detail"]

    # Produce 1000 YM-FLT-UST on ENJ-07 and 1000 YM-FLT-ALT on ENJ-08 (HM-PP=1400kg & HM-MB-SYH=85kg are enough)
    wo_ust = client.post(
        "/api/work-orders",
        json={
            "item_id": items["YM-FLT-UST"]["id"],
            "machine_id": machines["ENJ-07"]["id"],
            "planned_qty": 1000,
        },
    ).json()
    wo_alt = client.post(
        "/api/work-orders",
        json={
            "item_id": items["YM-FLT-ALT"]["id"],
            "machine_id": machines["ENJ-08"]["id"],
            "planned_qty": 1000,
        },
    ).json()
    assert client.patch(f"/api/work-orders/{wo_ust['id']}/status", json={"status": "COMPLETED"}).status_code == 200
    assert client.patch(f"/api/work-orders/{wo_alt['id']}/status", json={"status": "COMPLETED"}).status_code == 200

    # Now complete assembly WO on MNT-01 -> succeeds and consumes semi-finished parts!
    ok_asm = client.patch(
        f"/api/work-orders/{wo_asm.json()['id']}/status",
        json={"status": "COMPLETED"},
    )
    assert ok_asm.status_code == 200
    items_after = _by_code(client.get("/api/items").json())
    assert items_after["YM-FLT-UST"]["current_stock"] == 0.0
    assert items_after["YM-FLT-ALT"]["current_stock"] == 0.0
    assert items_after["MM-FLT-SET"]["current_stock"] == 1000.0


def test_multilevel_excel_template_with_10_machines(client: TestClient) -> None:
    """Confirm GET /api/excel/template recursively explodes 2-level BOMs and lists all 10 machines."""
    res = client.get("/api/excel/template")
    assert res.status_code == 200
    wb = openpyxl.load_workbook(BytesIO(res.content), data_only=False)

    # All 7 raw/packaging items appear in MRP_Hesabi (rows 4..10)
    ws_mrp = wb["MRP_Hesabi"]
    mrp_skus = [ws_mrp[f"A{r}"].value for r in range(4, 11)]
    assert set(mrp_skus) == {
        "HM-PP",
        "HM-ABS",
        "HM-PA6",
        "HM-MB-SYH",
        "HM-MB-BYZ",
        "HM-CONTA",
        "AMB-KL",
    }

    # All 12 sales orders appear in Kapasite_Plani (rows 4..15), including MNT-01 for assembled sets
    ws_cap = wb["Kapasite_Plani"]
    cap_orders = {ws_cap[f"A{r}"].value: ws_cap[f"D{r}"].value for r in range(4, 16)}
    assert len(cap_orders) == 12
    assert cap_orders["SIP-106"] == "MNT-01"
    assert cap_orders["SIP-107"] == "MNT-01"
    assert cap_orders["SIP-112"] == "MNT-01"

    # All 10 machines appear in Ham_Veriler
    ws_raw = wb["Ham_Veriler"]
    raw_values = [cell.value for row in ws_raw.iter_rows() for cell in row if cell.value]
    for code in [f"ENJ-0{i}" for i in range(1, 10)] + ["MNT-01"]:
        assert code in raw_values
