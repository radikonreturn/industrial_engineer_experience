"""Automated end-to-end verification suite for Phase 2 Dynamic Excel Engine (multi-level BOM ready)."""

from __future__ import annotations

import sys
import xml.etree.ElementTree as ET
import zipfile
from io import BytesIO
from pathlib import Path

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app.models import ExcelSubmission

MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"


def _inject_cached_values_into_xlsx(
    xlsx_bytes: bytes, cached_map: dict[tuple[str, str], object]
) -> bytes:
    """Inject OOXML <v> cached values alongside <f> formulas to simulate an Excel-saved workbook."""
    ET.register_namespace("", MAIN_NS)

    with zipfile.ZipFile(BytesIO(xlsx_bytes), "r") as zin:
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
        reset_res = test_client.post("/api/sandbox/reset", json={"sector": "plastic_injection"})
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


def _load_expected_values_for_workbook(wb: openpyxl.Workbook) -> dict[tuple[str, str], object]:
    """Read ground-truth expected values from the persisted ExcelSubmission snapshot."""
    session_id = wb["_meta"]["A1"].value
    with SessionLocal() as db:
        sub = db.query(ExcelSubmission).filter_by(session_id=session_id).one()
        return {
            (t["sheet"], t["cell"]): t["expected_value"]
            for t in sub.expected_snapshot["targets"]
        }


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

    for visible_sheet in ("Talimatlar", "Ham_Veriler", "MRP_Hesabi", "Kapasite_Plani"):
        assert wb[visible_sheet].protection.sheet is True

    assert wb["MRP_Hesabi"]["A4"].protection.locked is True
    assert wb["MRP_Hesabi"]["F4"].protection.locked is False
    assert wb["MRP_Hesabi"]["G4"].protection.locked is False
    assert wb["Kapasite_Plani"]["E4"].protection.locked is False


def test_case_1_hardcoding_penalized(client: TestClient) -> None:
    """Test Case 1: Hardcoded correct answers without '=' formulas must be flagged HARDCODED and score < 80."""
    template_bytes = _download_template(client)
    wb = openpyxl.load_workbook(BytesIO(template_bytes), data_only=False)
    expected = _load_expected_values_for_workbook(wb)

    for (sheet_name, cell_ref), val in expected.items():
        wb[sheet_name][cell_ref] = val

    buf = BytesIO()
    wb.save(buf)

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
    assert data["passed"] is False
    assert data["summary"]["hardcoded_count"] == len(expected)
    assert all(cell["status"] == "HARDCODED" for cell in data["cells"])


def test_case_2_valid_formulas_full_score(client: TestClient) -> None:
    """Test Case 2: Valid Excel formulas with cached results must achieve score == 100.0 and passed == True."""
    template_bytes = _download_template(client)
    wb = openpyxl.load_workbook(BytesIO(template_bytes), data_only=False)
    expected = _load_expected_values_for_workbook(wb)

    for (sheet_name, cell_ref), val in expected.items():
        row_num = int(cell_ref[1:])
        col = cell_ref[0]
        if sheet_name == "MRP_Hesabi":
            if col == "F":
                wb[sheet_name][cell_ref] = f"=SUM({val})"
            else:
                wb[sheet_name][cell_ref] = f"=MAX(0, F{row_num}+E{row_num}-D{row_num})"
        elif sheet_name == "Kapasite_Plani":
            if col == "E":
                wb[sheet_name][cell_ref] = f"=ROUND({val}, 2)"
            elif col == "F":
                wb[sheet_name][cell_ref] = f"=E{row_num}/160"
            else:
                wb[sheet_name][cell_ref] = f'=IF(E{row_num}<=160, "UYGUN", "AŞIM")'

    raw_buf = BytesIO()
    wb.save(raw_buf)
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
    """Verify formulas saved without cached values trigger UNCACHED status and Turkish warning."""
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


if __name__ == "__main__":
    sys.exit(pytest.main(["-v", str(Path(__file__).resolve())]))
