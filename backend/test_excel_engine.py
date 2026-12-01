"""Automated end-to-end verification suite for Phase 2 Dynamic Excel Engine."""

from __future__ import annotations

import sys
import xml.etree.ElementTree as ET
import zipfile
from io import BytesIO
from pathlib import Path

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.main import app

MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"


def _inject_cached_values_into_xlsx(
    xlsx_bytes: bytes, cached_map: dict[tuple[str, str], object]
) -> bytes:
    """
    Simulate Microsoft Excel / LibreOffice Calc saving cached <v> values alongside <f> formulas.

    openpyxl does not evaluate Excel formulas on save, leaving data_only=True as None.
    Injecting standard OOXML <v> elements into formula cells replicates an Excel-saved workbook.
    """
    ET.register_namespace("", MAIN_NS)

    with zipfile.ZipFile(BytesIO(xlsx_bytes), "r") as zin:
        # Map sheet names -> worksheet XML archive paths via workbook.xml & workbook.xml.rels
        wb_xml = ET.fromstring(zin.read("xl/workbook.xml"))
        rels_xml = ET.fromstring(zin.read("xl/_rels/workbook.xml.rels"))

        rel_targets = {
            rel.attrib["Id"]: rel.attrib["Target"]
            for rel in rels_xml.findall(f"{{{PKG_REL_NS}}}Relationship")
        }
        sheet_paths: dict[str, str] = {}
        for sheet_el in wb_xml.findall(f".//{{{MAIN_NS}}}sheet"):
            name = sheet_el.attrib["name"]
            rid = sheet_el.attrib[f"{{{REL_NS}}}id"]
            target = rel_targets[rid].lstrip("/")
            if not target.startswith("xl/"):
                target = f"xl/{target}"
            sheet_paths[name] = target

        # Group cached values by archive path
        updates_by_path: dict[str, dict[str, object]] = {}
        for (sheet_name, cell_ref), val in cached_map.items():
            path = sheet_paths[sheet_name]
            updates_by_path.setdefault(path, {})[cell_ref] = val

        out_buf = BytesIO()
        with zipfile.ZipFile(out_buf, "w", zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                raw = zin.read(item.filename)
                if item.filename in updates_by_path:
                    root = ET.fromstring(raw)
                    cell_updates = updates_by_path[item.filename]
                    for c_el in root.findall(f".//{{{MAIN_NS}}}c"):
                        ref = c_el.attrib.get("r")
                        if ref not in cell_updates:
                            continue
                        val = cell_updates[ref]
                        v_el = c_el.find(f"{{{MAIN_NS}}}v")
                        if v_el is None:
                            v_el = ET.SubElement(c_el, f"{{{MAIN_NS}}}v")
                        if isinstance(val, str):
                            c_el.attrib["t"] = "str"
                            v_el.text = val
                        else:
                            c_el.attrib.pop("t", None)
                            v_el.text = str(val)
                    raw = ET.tostring(root, encoding="utf-8", xml_declaration=True)
                zout.writestr(item, raw)

    return out_buf.getvalue()


@pytest.fixture()
def client() -> TestClient:
    """Provide a TestClient with a freshly reset sandbox before each test."""
    with TestClient(app) as test_client:
        reset_res = test_client.post("/api/sandbox/reset")
        assert reset_res.status_code == 200
        yield test_client


def _download_template(client: TestClient) -> bytes:
    """Download a fresh .xlsx planning template from GET /api/excel/template."""
    res = client.get("/api/excel/template")
    assert res.status_code == 200
    assert (
        res.headers["content-type"]
        == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert "Plastik_Enjeksiyon_Planlama_Sablonu.xlsx" in res.headers["content-disposition"]
    return res.content


def _compute_expected_values(wb: openpyxl.Workbook) -> dict[tuple[str, str], object]:
    """Read row codes from the downloaded workbook and return exact pilot expected values."""
    expected: dict[tuple[str, str], object] = {}

    mrp_truth = {
        "HM-ABS": (707.20, 777.20),
        "HM-MB": (71.81, 46.81),
        "HM-PP": (1300.15, 1050.15),
        "AMB-KL": (360.00, 290.00),
    }
    ws_mrp = wb["MRP_Hesabi"]
    for row in range(4, 8):
        sku = ws_mrp[f"A{row}"].value
        gross, net_po = mrp_truth[sku]
        expected[("MRP_Hesabi", f"F{row}")] = gross
        expected[("MRP_Hesabi", f"G{row}")] = net_po

    cap_truth = {
        "SIP-101": (18.11, round(18.11 / 120.0, 6), "UYGUN"),
        "SIP-102": (20.44, round(20.44 / 120.0, 6), "UYGUN"),
        "SIP-103": (29.28, round(29.28 / 120.0, 6), "UYGUN"),
    }
    ws_cap = wb["Kapasite_Plani"]
    for row in range(4, 7):
        order_no = ws_cap[f"A{row}"].value
        hours, util, status_txt = cap_truth[order_no]
        expected[("Kapasite_Plani", f"E{row}")] = hours
        expected[("Kapasite_Plani", f"F{row}")] = util
        expected[("Kapasite_Plani", f"G{row}")] = status_txt

    return expected


def test_template_structure_and_protection(client: TestClient) -> None:
    """Verify 5 sheets, protection flags, unlocked yellow cells, and veryHidden _meta."""
    content = _download_template(client)
    wb = openpyxl.load_workbook(BytesIO(content), data_only=False)

    assert wb.sheetnames == [
        "Talimatlar",
        "Ham_Veriler",
        "MRP_Hesabi",
        "Kapasite_Plani",
        "_meta",
    ]
    assert wb["_meta"].sheet_state == "veryHidden"
    assert wb["_meta"]["A1"].value is not None
    assert wb["_meta"]["B1"].value is not None

    for visible_sheet in ("Talimatlar", "Ham_Veriler", "MRP_Hesabi", "Kapasite_Plani"):
        assert wb[visible_sheet].protection.sheet is True

    # Verify yellow student cells are unlocked while reference cells remain locked
    assert wb["MRP_Hesabi"]["A4"].protection.locked is True
    assert wb["MRP_Hesabi"]["F4"].protection.locked is False
    assert wb["MRP_Hesabi"]["G4"].protection.locked is False
    assert wb["Kapasite_Plani"]["A4"].protection.locked is True
    assert wb["Kapasite_Plani"]["E4"].protection.locked is False
    assert wb["Kapasite_Plani"]["F4"].protection.locked is False
    assert wb["Kapasite_Plani"]["G4"].protection.locked is False


def test_case_1_hardcoding_penalized(client: TestClient) -> None:
    """Test Case 1: Hardcoded correct answers without '=' formulas must be flagged HARDCODED and score < 80."""
    template_bytes = _download_template(client)
    wb = openpyxl.load_workbook(BytesIO(template_bytes), data_only=False)
    expected = _compute_expected_values(wb)

    for (sheet_name, cell_ref), val in expected.items():
        wb[sheet_name][cell_ref] = val

    buf = BytesIO()
    wb.save(buf)
    buf.seek(0)

    res = client.post(
        "/api/excel/grade",
        files={
            "file": (
                "hardcoded_solution.xlsx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert res.status_code == 200
    data = res.json()

    assert data["score"] == 40.0
    assert data["score"] < 80.0
    assert data["passed"] is False
    assert data["summary"]["hardcoded_count"] == len(expected)
    assert data["summary"]["pass_count"] == 0
    assert all(cell["status"] == "HARDCODED" for cell in data["cells"])


def test_case_2_valid_formulas_full_score(client: TestClient) -> None:
    """Test Case 2: Valid Excel formulas with cached results must achieve score == 100.0 and passed == True."""
    template_bytes = _download_template(client)
    wb = openpyxl.load_workbook(BytesIO(template_bytes), data_only=False)
    expected = _compute_expected_values(wb)

    # Write real Excel formulas into MRP_Hesabi
    ws_mrp = wb["MRP_Hesabi"]
    for row in range(4, 8):
        gross_val = expected[("MRP_Hesabi", f"F{row}")]
        ws_mrp[f"F{row}"] = f"=SUM({gross_val})"
        ws_mrp[f"G{row}"] = f"=MAX(0, F{row}+E{row}-D{row})"

    # Write real Excel formulas into Kapasite_Plani
    ws_cap = wb["Kapasite_Plani"]
    for row in range(4, 7):
        hours_val = expected[("Kapasite_Plani", f"E{row}")]
        ws_cap[f"E{row}"] = f"=ROUND({hours_val}, 2)"
        ws_cap[f"F{row}"] = f"=E{row}/120"
        ws_cap[f"G{row}"] = f'=IF(E{row}<=120, "UYGUN", "AŞIM")'

    raw_buf = BytesIO()
    wb.save(raw_buf)

    # Inject cached Excel values alongside the formulas to simulate saving in Excel/LibreOffice
    excel_saved_bytes = _inject_cached_values_into_xlsx(raw_buf.getvalue(), expected)

    res = client.post(
        "/api/excel/grade",
        files={
            "file": (
                "valid_formula_solution.xlsx",
                excel_saved_bytes,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert res.status_code == 200
    data = res.json()

    assert data["score"] == 100.0
    assert data["passed"] is True
    assert data["global_warning"] is None
    assert data["summary"]["pass_count"] == len(expected)
    assert all(cell["status"] == "PASS" for cell in data["cells"])

    # Verify history endpoint includes this graded submission
    history = client.get("/api/excel/submissions").json()
    assert len(history) >= 1
    assert history[0]["filename"] == "valid_formula_solution.xlsx"
    assert history[0]["score"] == 100.0
    assert history[0]["passed"] is True


def test_case_3_invalid_file_without_meta_rejected(client: TestClient) -> None:
    """Test Case 3: Uploading a workbook without _meta sheet must return HTTP 400."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "MRP_Hesabi"
    ws["F4"] = 100

    buf = BytesIO()
    wb.save(buf)

    res = client.post(
        "/api/excel/grade",
        files={
            "file": (
                "unauthorized_workbook.xlsx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert res.status_code == 400
    assert "Geçersiz şablon dosyası" in res.json()["detail"]


def test_case_4_uncached_formulas_flagged_with_warning(client: TestClient) -> None:
    """Verify formulas saved without Excel cached values trigger UNCACHED status and global warning."""
    template_bytes = _download_template(client)
    wb = openpyxl.load_workbook(BytesIO(template_bytes), data_only=False)

    wb["MRP_Hesabi"]["F4"] = "=100+200"
    wb["MRP_Hesabi"]["G4"] = "=MAX(0, F4+E4-D4)"

    buf = BytesIO()
    wb.save(buf)

    res = client.post(
        "/api/excel/grade",
        files={
            "file": (
                "uncached_formulas.xlsx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["summary"]["uncached_count"] == 2
    assert data["global_warning"] is not None
    assert "Microsoft Excel veya LibreOffice Calc" in data["global_warning"]


if __name__ == "__main__":
    # Allow direct script execution: python test_excel_engine.py
    sys.exit(pytest.main(["-v", str(Path(__file__).resolve())]))
