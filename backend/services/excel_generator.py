"""Dynamic Excel (.xlsx) template generator for Plastic Injection MRP & Capacity Planning."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from io import BytesIO
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Protection, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models import (
    BomItem,
    ExcelSubmission,
    ExcelSubmissionStatus,
    Item,
    ItemType,
    Machine,
    MachineType,
    Mold,
    SalesOrder,
    SalesOrderStatus,
)
from app.services import calculate_estimated_hours

# Corporate Slate/Indigo Excel Styling Palette
HEADER_FILL = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
SUBHEADER_FILL = PatternFill(start_color="334155", end_color="334155", fill_type="solid")
SECTION_FILL = PatternFill(start_color="E0E7FF", end_color="E0E7FF", fill_type="solid")
INPUT_FILL = PatternFill(start_color="FFF9C4", end_color="FFF9C4", fill_type="solid")
ZEBRA_FILL = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
WARNING_FILL = PatternFill(start_color="FEF2F2", end_color="FEF2F2", fill_type="solid")

TITLE_FONT = Font(name="Calibri", size=14, bold=True, color="FFFFFF")
SUBTITLE_FONT = Font(name="Calibri", size=10, italic=True, color="E2E8F0")
HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
SECTION_FONT = Font(name="Calibri", size=11, bold=True, color="1E1B4B")
BODY_FONT = Font(name="Calibri", size=10, bold=False, color="0F172A")
BODY_BOLD_FONT = Font(name="Calibri", size=10, bold=True, color="0F172A")
WARNING_FONT = Font(name="Calibri", size=11, bold=True, color="991B1B")

THIN_BORDER_SIDE = Side(style="thin", color="CBD5E1")
INPUT_BORDER_SIDE = Side(style="medium", color="D97706")
CELL_BORDER = Border(
    left=THIN_BORDER_SIDE,
    right=THIN_BORDER_SIDE,
    top=THIN_BORDER_SIDE,
    bottom=THIN_BORDER_SIDE,
)
INPUT_BORDER = Border(
    left=INPUT_BORDER_SIDE,
    right=INPUT_BORDER_SIDE,
    top=INPUT_BORDER_SIDE,
    bottom=INPUT_BORDER_SIDE,
)

LOCKED = Protection(locked=True)
UNLOCKED = Protection(locked=False)

ITEM_TYPE_TR = {
    ItemType.RAW_MATERIAL: "Hammadde",
    ItemType.SEMI_FINISHED: "Yarı Mamul",
    ItemType.FINISHED_GOOD: "Mamul",
    ItemType.PACKAGING: "Ambalaj",
}


def _auto_fit_columns(ws: Worksheet, min_width: int = 12, max_width: int = 44) -> None:
    """Adjust column widths cleanly based on cell content."""
    for col_cells in ws.columns:
        col_letter = get_column_letter(col_cells[0].column)
        max_len = 0
        for cell in col_cells:
            if cell.value is None:
                continue
            # Ignore very wide merged title banners when sizing individual columns
            if cell.row in (1, 2) and ws.title != "Talimatlar":
                continue
            text = str(cell.value)
            longest_line = max((len(line) for line in text.splitlines()), default=0)
            if longest_line > max_len:
                max_len = longest_line
        ws.column_dimensions[col_letter].width = max(min_width, min(max_len + 4, max_width))


def _style_table_header(ws: Worksheet, row: int, headers: list[str]) -> None:
    """Write and style a dark slate header row."""
    ws.row_dimensions[row].height = 24
    for col_idx, label in enumerate(headers, start=1):
        cell = ws.cell(row=row, column=col_idx, value=label)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = CELL_BORDER
        cell.protection = LOCKED


def _select_suitable_machine(
    machines: list[Machine], required_tonnage: int, is_assembly: bool = False
) -> Machine:
    """Return the most appropriate press or assembly line for a producible item."""
    if is_assembly:
        assembly_lines = [m for m in machines if m.machine_type == MachineType.ASSEMBLY_LINE]
        if assembly_lines:
            return assembly_lines[0]
    presses = [m for m in machines if m.machine_type == MachineType.INJECTION_PRESS] or machines
    eligible = [m for m in presses if int(m.specs.get("tonnage", 0)) >= required_tonnage]
    if eligible:
        return sorted(eligible, key=lambda m: (int(m.specs.get("tonnage", 0)), m.code))[0]
    return sorted(presses, key=lambda m: int(m.specs.get("tonnage", 0)), reverse=True)[0]


def _explode_multilevel_bom(
    item_id: int,
    qty: float,
    bom_by_parent: dict[int, list[BomItem]],
    acc: dict[int, float],
    depth: int = 0,
) -> None:
    """Recursively explode multi-level BOMs (FINISHED_GOOD -> SEMI_FINISHED -> RAW_MATERIAL)."""
    if depth > 5:
        return
    for bom in bom_by_parent.get(item_id, []):
        gross = bom.quantity_per_unit * (1.0 + bom.scrap_rate) * qty
        if bom.component_item.type in (ItemType.RAW_MATERIAL, ItemType.PACKAGING):
            acc[bom.component_item_id] = acc.get(bom.component_item_id, 0.0) + gross
        else:
            _explode_multilevel_bom(
                bom.component_item_id, gross, bom_by_parent, acc, depth + 1
            )


def _build_instructions_sheet(ws: Worksheet) -> None:
    """Populate the locked Turkish instructions sheet."""
    ws.views.sheetView[0].showGridLines = True

    ws.merge_cells("A1:F1")
    title = ws["A1"]
    title.value = "SANAL FABRİKA SİMÜLATÖRÜ – PLASTİK ENJEKSİYON PLANLAMA VAKASI (HAFTA 1)"
    title.fill = HEADER_FILL
    title.font = TITLE_FONT
    title.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 32

    ws.merge_cells("A2:F2")
    subtitle = ws["A2"]
    subtitle.value = "Malzeme İhtiyaç Planlaması (MRP) ve Haftalık Makine Kapasite Analizi Çalışma Kitabı"
    subtitle.fill = SUBHEADER_FILL
    subtitle.font = SUBTITLE_FONT
    subtitle.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 22

    # Mandatory Warning Box
    ws.merge_cells("A4:F5")
    warn = ws["A4"]
    warn.value = (
        "ÖNEMLİ UYARI: Sadece sarı renkli hücreleri doldurunuz. Tüm hesaplamalarda Excel formülü (=) "
        "kullanmanız zorunludur; elle sabit sayı girilen hücrelerden puan kırılır. "
        "Dosyayı Excel/LibreOffice'te kaydedip sisteme yükleyiniz."
    )
    warn.fill = WARNING_FILL
    warn.font = WARNING_FONT
    warn.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True, indent=1)
    for r in (4, 5):
        ws.row_dimensions[r].height = 24
        for c in range(1, 7):
            ws.cell(row=r, column=c).border = CELL_BORDER
            ws.cell(row=r, column=c).protection = LOCKED

    instructions = [
        ("1. Vaka Amacı", "Ham_Veriler sekmesindeki canlı sipariş, stok, ürün ağacı (BOM), makine ve kalıp verilerini kullanarak 1 haftalık malzeme satın alma ve üretim kapasite planını hazırlayınız."),
        ("2. MRP_Hesabi Sekmesi", "F sütununda (Brüt İhtiyaç) her malzeme için tüm açık siparişlerden gelen fire dahil toplam tüketimi [Miktar × (1 + Fire) × Sipariş Adedi] formülle hesaplayınız. G sütununda (Net Satın Alma İhtiyacı) negatif değer oluşmaması için MAX(0; Brüt İhtiyaç + Emniyet Stoğu - Mevcut Stok) veya EĞER/MAK formülü kullanınız."),
        ("3. Kapasite_Plani Sekmesi", "E sütununda (Üretim Süresi - Saat) [((Sipariş Adedi / Göz Sayısı) × Çevrim Süresi) / 3600 + (Setup Süresi / 60)] formülünü kurunuz. F sütununda (Haftalık Doluluk %) üretim süresini 120 saatlik kapasiteye bölünüz (=E4/120). G sütununda (Kapasite Durumu) EĞER (IF) formülü ile süre <= 120 ise 'UYGUN', aksi halde 'AŞIM' döndürünüz."),
        ("4. Puanlama Kuralları", "Geçme notu 80 / 100'dür. Doğru değer + Formül = %100 hücre puanı | Doğru değer + Sabit Sayı (Hardcoded) = %40 | Formül var fakat hatalı değer = %20 | Boş veya tamamen hatalı = %0."),
        ("5. Kaydetme Notu", "Dosyayı yüklemeden önce Microsoft Excel veya LibreOffice Calc içinde kaydedin ki formüllerin hesaplanmış değerleri dosyada saklansın."),
    ]

    row = 7
    _style_table_header(ws, row, ["Bölüm", "Açıklama", "", "", "", ""])
    ws.merge_cells(start_row=row, start_column=2, end_row=row, end_column=6)

    for idx, (heading, body) in enumerate(instructions, start=1):
        r = row + idx
        ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=6)
        c1 = ws.cell(row=r, column=1, value=heading)
        c1.font = BODY_BOLD_FONT
        c1.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        c2 = ws.cell(row=r, column=2, value=body)
        c2.font = BODY_FONT
        c2.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        fill = ZEBRA_FILL if idx % 2 == 0 else PatternFill(fill_type=None)
        for col in range(1, 7):
            cell = ws.cell(row=r, column=col)
            cell.border = CELL_BORDER
            cell.protection = LOCKED
            if fill.fill_type:
                cell.fill = fill
        ws.row_dimensions[r].height = 46

    ws.column_dimensions["A"].width = 24
    for col_letter in ("B", "C", "D", "E", "F"):
        ws.column_dimensions[col_letter].width = 18

    ws.protection.sheet = True


def _build_raw_data_sheet(
    ws: Worksheet,
    sales_orders: list[SalesOrder],
    items: list[Item],
    bom_items: list[BomItem],
    machines: list[Machine],
    molds: list[Mold],
) -> dict[str, Any]:
    """Populate the locked Ham_Veriler sheet and return structured cell coordinates."""
    ws.merge_cells("A1:G1")
    title = ws["A1"]
    title.value = "HAM VERİLER – CANLI SANDBOX REFERANS TABLOLARI (SALT OKUNUR)"
    title.fill = HEADER_FILL
    title.font = TITLE_FONT
    title.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 30

    ws.merge_cells("A2:G2")
    sub = ws["A2"]
    sub.value = "MRP_Hesabi ve Kapasite_Plani sekmelerindeki formüllerinizde bu sayfadaki hücrelere referans verebilirsiniz."
    sub.fill = SUBHEADER_FILL
    sub.font = SUBTITLE_FONT
    sub.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 20

    ref_map: dict[str, Any] = {
        "sales_orders": {},
        "items": {},
        "boms": [],
        "machines": {},
        "molds": {},
    }

    current_row = 4

    # 1. Open Sales Orders
    ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=5)
    sec = ws.cell(row=current_row, column=1, value="1. AÇIK MÜŞTERİ SİPARİŞLERİ")
    sec.fill = SECTION_FILL
    sec.font = SECTION_FONT
    ws.row_dimensions[current_row].height = 22
    current_row += 1

    _style_table_header(
        ws,
        current_row,
        ["Sipariş No", "Mamul Kodu", "Mamul Adı", "Sipariş Adedi", "Teslim Günü"],
    )
    current_row += 1

    for so in sales_orders:
        values = [so.order_no, so.item.code, so.item.name, so.quantity, so.due_day]
        for col_idx, val in enumerate(values, start=1):
            c = ws.cell(row=current_row, column=col_idx, value=val)
            c.font = BODY_FONT
            c.border = CELL_BORDER
            c.protection = LOCKED
            if col_idx == 4:
                c.number_format = "#,##0"
        ref_map["sales_orders"][so.order_no] = {
            "row": current_row,
            "item_code": so.item.code,
            "qty_cell": f"Ham_Veriler!D{current_row}",
        }
        current_row += 1

    current_row += 1

    # 2. Inventory Stock
    ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=6)
    sec = ws.cell(row=current_row, column=1, value="2. STOK DURUMU")
    sec.fill = SECTION_FILL
    sec.font = SECTION_FONT
    ws.row_dimensions[current_row].height = 22
    current_row += 1

    _style_table_header(
        ws,
        current_row,
        ["SKU", "Malzeme Adı", "Tür", "Mevcut Stok", "Emniyet Stoğu", "Birim"],
    )
    current_row += 1

    for item in items:
        values = [
            item.code,
            item.name,
            ITEM_TYPE_TR.get(item.type, item.type.value),
            round(item.current_stock, 4),
            round(item.safety_stock, 4),
            item.unit,
        ]
        for col_idx, val in enumerate(values, start=1):
            c = ws.cell(row=current_row, column=col_idx, value=val)
            c.font = BODY_FONT
            c.border = CELL_BORDER
            c.protection = LOCKED
            if col_idx in (4, 5):
                c.number_format = "#,##0.00"
        ref_map["items"][item.code] = {
            "row": current_row,
            "stock_cell": f"Ham_Veriler!D{current_row}",
            "safety_cell": f"Ham_Veriler!E{current_row}",
        }
        current_row += 1

    current_row += 1

    # 3. Bill of Materials (BOM)
    ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=4)
    sec = ws.cell(row=current_row, column=1, value="3. ÜRÜN AĞACI (BOM)")
    sec.fill = SECTION_FILL
    sec.font = SECTION_FONT
    ws.row_dimensions[current_row].height = 22
    current_row += 1

    _style_table_header(
        ws,
        current_row,
        ["Mamul SKU", "Bileşen SKU", "Birim Miktar", "Fire Oranı"],
    )
    current_row += 1

    for bom in bom_items:
        values = [
            bom.parent_item.code,
            bom.component_item.code,
            bom.quantity_per_unit,
            bom.scrap_rate,
        ]
        for col_idx, val in enumerate(values, start=1):
            c = ws.cell(row=current_row, column=col_idx, value=val)
            c.font = BODY_FONT
            c.border = CELL_BORDER
            c.protection = LOCKED
            if col_idx == 3:
                c.number_format = "0.000"
            elif col_idx == 4:
                c.number_format = "0.0%"
        ref_map["boms"].append(
            {
                "row": current_row,
                "parent_code": bom.parent_item.code,
                "component_code": bom.component_item.code,
                "qty_cell": f"Ham_Veriler!C{current_row}",
                "scrap_cell": f"Ham_Veriler!D{current_row}",
            }
        )
        current_row += 1

    current_row += 1

    # 4. Machines
    ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=4)
    sec = ws.cell(row=current_row, column=1, value="4. MAKİNELER")
    sec.fill = SECTION_FILL
    sec.font = SECTION_FONT
    ws.row_dimensions[current_row].height = 22
    current_row += 1

    _style_table_header(
        ws,
        current_row,
        ["Makine Kodu", "Makine Adı", "Tonaj (T)", "Haftalık Kapasite (Saat)"],
    )
    current_row += 1

    for machine in machines:
        tonnage = int(machine.specs.get("tonnage", 0))
        values = [machine.code, machine.name, tonnage, machine.weekly_capacity_hours]
        for col_idx, val in enumerate(values, start=1):
            c = ws.cell(row=current_row, column=col_idx, value=val)
            c.font = BODY_FONT
            c.border = CELL_BORDER
            c.protection = LOCKED
            if col_idx == 4:
                c.number_format = "#,##0.00"
        ref_map["machines"][machine.code] = {
            "row": current_row,
            "tonnage_cell": f"Ham_Veriler!C{current_row}",
            "capacity_cell": f"Ham_Veriler!D{current_row}",
        }
        current_row += 1

    current_row += 1

    # 5. Molds
    ws.merge_cells(start_row=current_row, start_column=1, end_row=current_row, end_column=6)
    sec = ws.cell(row=current_row, column=1, value="5. ENJEKSİYON KALIPLARI")
    sec.fill = SECTION_FILL
    sec.font = SECTION_FONT
    ws.row_dimensions[current_row].height = 22
    current_row += 1

    _style_table_header(
        ws,
        current_row,
        [
            "Kalıp Kodu",
            "Mamul SKU",
            "Göz Sayısı",
            "Çevrim Süresi (sn)",
            "Setup Süresi (dk)",
            "Gerekli Tonaj (T)",
        ],
    )
    current_row += 1

    for mold in molds:
        values = [
            mold.code,
            mold.finished_good.code,
            mold.cavity_count,
            mold.cycle_time_sec,
            mold.setup_time_min,
            mold.required_tonnage,
        ]
        for col_idx, val in enumerate(values, start=1):
            c = ws.cell(row=current_row, column=col_idx, value=val)
            c.font = BODY_FONT
            c.border = CELL_BORDER
            c.protection = LOCKED
        ref_map["molds"][mold.finished_good.code] = {
            "row": current_row,
            "mold_code": mold.code,
            "cavity_cell": f"Ham_Veriler!C{current_row}",
            "cycle_cell": f"Ham_Veriler!D{current_row}",
            "setup_cell": f"Ham_Veriler!E{current_row}",
            "tonnage_cell": f"Ham_Veriler!F{current_row}",
        }
        current_row += 1

    _auto_fit_columns(ws)
    ws.protection.sheet = True
    return ref_map


def generate_planning_template(db: Session) -> tuple[BytesIO, ExcelSubmission]:
    """Generate a live, protected 5-sheet Excel workbook and persist its ground-truth snapshot."""
    # Query live sandbox data
    sales_orders = db.scalars(
        select(SalesOrder)
        .options(joinedload(SalesOrder.item))
        .where(SalesOrder.status != SalesOrderStatus.FULFILLED)
        .order_by(SalesOrder.due_day, SalesOrder.order_no)
    ).all()

    all_items = db.scalars(select(Item).order_by(Item.code)).all()
    type_priority = {
        ItemType.RAW_MATERIAL: 0,
        ItemType.PACKAGING: 1,
        ItemType.SEMI_FINISHED: 2,
        ItemType.FINISHED_GOOD: 3,
    }
    all_items_sorted = sorted(all_items, key=lambda i: (type_priority.get(i.type, 9), i.code))

    # Deterministic order for MRP rows: HM-PP, HM-ABS, HM-MB, AMB-KL (raw materials then packaging)
    mrp_items = [
        i for i in all_items_sorted if i.type in (ItemType.RAW_MATERIAL, ItemType.PACKAGING)
    ]

    bom_items = db.scalars(
        select(BomItem)
        .options(joinedload(BomItem.parent_item), joinedload(BomItem.component_item))
    ).all()
    bom_items = sorted(bom_items, key=lambda b: (b.parent_item.code, b.component_item.code))

    machines = db.scalars(select(Machine).order_by(Machine.code)).all()
    molds = db.scalars(
        select(Mold).options(joinedload(Mold.finished_good)).order_by(Mold.code)
    ).all()
    mold_by_fg_id = {m.finished_good_id: m for m in molds}

    session_id = str(uuid.uuid4())
    generated_at = datetime.now(timezone.utc)

    wb = Workbook()
    ws_instructions = wb.active
    ws_instructions.title = "Talimatlar"
    ws_raw = wb.create_sheet(title="Ham_Veriler")
    ws_mrp = wb.create_sheet(title="MRP_Hesabi")
    ws_cap = wb.create_sheet(title="Kapasite_Plani")
    ws_meta = wb.create_sheet(title="_meta")

    # 1. Talimatlar
    _build_instructions_sheet(ws_instructions)

    # 2. Ham_Veriler
    reference_cells = _build_raw_data_sheet(
        ws_raw, sales_orders, all_items_sorted, bom_items, machines, molds
    )

    targets: list[dict[str, Any]] = []

    # 3. MRP_Hesabi
    ws_mrp.merge_cells("A1:G1")
    t_mrp = ws_mrp["A1"]
    t_mrp.value = "MRP HESABI – MALZEME İHTİYAÇ PLANLAMASI"
    t_mrp.fill = HEADER_FILL
    t_mrp.font = TITLE_FONT
    t_mrp.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_mrp.row_dimensions[1].height = 30

    ws_mrp.merge_cells("A2:G2")
    s_mrp = ws_mrp["A2"]
    s_mrp.value = "Sarı renkli F (Brüt İhtiyaç) ve G (Net Satın Alma İhtiyacı) hücrelerini Excel formülü (=) ile hesaplayınız."
    s_mrp.fill = SUBHEADER_FILL
    s_mrp.font = SUBTITLE_FONT
    s_mrp.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_mrp.row_dimensions[2].height = 20

    _style_table_header(
        ws_mrp,
        3,
        [
            "SKU",
            "Malzeme Adı",
            "Birim",
            "Mevcut Stok",
            "Emniyet Stoğu",
            "Brüt İhtiyaç",
            "Net Satın Alma İhtiyacı",
        ],
    )

    # Pre-index BOM lines by parent finished/semi-finished good and explode recursively
    bom_by_parent: dict[int, list[BomItem]] = {}
    for b in bom_items:
        bom_by_parent.setdefault(b.parent_item_id, []).append(b)

    total_gross_by_material: dict[int, float] = {}
    for so in sales_orders:
        _explode_multilevel_bom(so.item_id, float(so.quantity), bom_by_parent, total_gross_by_material)

    for idx, material in enumerate(mrp_items):
        row = 4 + idx
        ws_mrp.row_dimensions[row].height = 22

        # Exact multi-level exploded gross requirement across all open sales orders
        gross_req = round(total_gross_by_material.get(material.id, 0.0), 4)
        net_po = round(max(0.0, gross_req + material.safety_stock - material.current_stock), 4)

        readonly_vals = [
            material.code,
            material.name,
            material.unit,
            round(material.current_stock, 4),
            round(material.safety_stock, 4),
        ]
        for col_idx, val in enumerate(readonly_vals, start=1):
            cell = ws_mrp.cell(row=row, column=col_idx, value=val)
            cell.font = BODY_BOLD_FONT if col_idx == 1 else BODY_FONT
            cell.border = CELL_BORDER
            cell.protection = LOCKED
            if col_idx in (4, 5):
                cell.number_format = "#,##0.00"
            elif col_idx == 3:
                cell.alignment = Alignment(horizontal="center")

        # Yellow unlocked student input cells: F and G
        cell_f = ws_mrp.cell(row=row, column=6, value=None)
        cell_f.fill = INPUT_FILL
        cell_f.font = BODY_BOLD_FONT
        cell_f.border = INPUT_BORDER
        cell_f.number_format = "#,##0.00"
        cell_f.protection = UNLOCKED

        cell_g = ws_mrp.cell(row=row, column=7, value=None)
        cell_g.fill = INPUT_FILL
        cell_g.font = BODY_BOLD_FONT
        cell_g.border = INPUT_BORDER
        cell_g.number_format = "#,##0.00"
        cell_g.protection = UNLOCKED

        targets.append(
            {
                "sheet": "MRP_Hesabi",
                "cell": f"F{row}",
                "field": "Brüt İhtiyaç",
                "entity_code": material.code,
                "expected_value": gross_req,
                "value_type": "number",
                "requires_conditional": None,
            }
        )
        targets.append(
            {
                "sheet": "MRP_Hesabi",
                "cell": f"G{row}",
                "field": "Net Satın Alma İhtiyacı",
                "entity_code": material.code,
                "expected_value": net_po,
                "value_type": "number",
                "requires_conditional": "MAX_OR_IF",
            }
        )

    _auto_fit_columns(ws_mrp)
    ws_mrp.column_dimensions["F"].width = 20
    ws_mrp.column_dimensions["G"].width = 24
    ws_mrp.protection.sheet = True

    # 4. Kapasite_Plani
    ws_cap.merge_cells("A1:G1")
    t_cap = ws_cap["A1"]
    t_cap.value = "KAPASİTE PLANI – HAFTALIK PRES DOLULUK ANALİZİ"
    t_cap.fill = HEADER_FILL
    t_cap.font = TITLE_FONT
    t_cap.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_cap.row_dimensions[1].height = 30

    ws_cap.merge_cells("A2:G2")
    s_cap = ws_cap["A2"]
    s_cap.value = "Sarı renkli E (Üretim Süresi), F (Doluluk % – örn. =E4/120) ve G (Kapasite Durumu – UYGUN/AŞIM) hücrelerini formülle doldurunuz."
    s_cap.fill = SUBHEADER_FILL
    s_cap.font = SUBTITLE_FONT
    s_cap.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws_cap.row_dimensions[2].height = 20

    _style_table_header(
        ws_cap,
        3,
        [
            "Sipariş No",
            "Mamul Kodu",
            "Sipariş Adedi",
            "Uygun Makine",
            "Üretim Süresi (Saat)",
            "Haftalık Doluluk (%)",
            "Kapasite Durumu",
        ],
    )

    for idx, so in enumerate(sales_orders):
        row = 4 + idx
        ws_cap.row_dimensions[row].height = 22

        mold = mold_by_fg_id[so.item_id]
        is_assembly = bool((so.item.specs or {}).get("assembly_required", False))
        suitable_machine = _select_suitable_machine(
            machines, mold.required_tonnage, is_assembly=is_assembly
        )
        est_hours = calculate_estimated_hours(so.quantity, mold)
        utilization_ratio = round(est_hours / suitable_machine.weekly_capacity_hours, 6)
        capacity_status = (
            "UYGUN" if est_hours <= suitable_machine.weekly_capacity_hours else "AŞIM"
        )

        readonly_vals = [
            so.order_no,
            so.item.code,
            so.quantity,
            suitable_machine.code,
        ]
        for col_idx, val in enumerate(readonly_vals, start=1):
            cell = ws_cap.cell(row=row, column=col_idx, value=val)
            cell.font = BODY_BOLD_FONT if col_idx in (1, 2) else BODY_FONT
            cell.border = CELL_BORDER
            cell.protection = LOCKED
            if col_idx == 3:
                cell.number_format = "#,##0"
            elif col_idx == 4:
                cell.alignment = Alignment(horizontal="center")

        # Yellow unlocked student input cells: E, F, G
        cell_e = ws_cap.cell(row=row, column=5, value=None)
        cell_e.fill = INPUT_FILL
        cell_e.font = BODY_BOLD_FONT
        cell_e.border = INPUT_BORDER
        cell_e.number_format = "#,##0.00"
        cell_e.protection = UNLOCKED

        cell_f = ws_cap.cell(row=row, column=6, value=None)
        cell_f.fill = INPUT_FILL
        cell_f.font = BODY_BOLD_FONT
        cell_f.border = INPUT_BORDER
        cell_f.number_format = "0.0%"
        cell_f.protection = UNLOCKED

        cell_g = ws_cap.cell(row=row, column=7, value=None)
        cell_g.fill = INPUT_FILL
        cell_g.font = BODY_BOLD_FONT
        cell_g.border = INPUT_BORDER
        cell_g.alignment = Alignment(horizontal="center")
        cell_g.protection = UNLOCKED

        targets.append(
            {
                "sheet": "Kapasite_Plani",
                "cell": f"E{row}",
                "field": "Üretim Süresi (Saat)",
                "entity_code": so.order_no,
                "expected_value": est_hours,
                "value_type": "number",
                "requires_conditional": None,
            }
        )
        targets.append(
            {
                "sheet": "Kapasite_Plani",
                "cell": f"F{row}",
                "field": "Haftalık Doluluk (%)",
                "entity_code": so.order_no,
                "expected_value": utilization_ratio,
                "value_type": "percentage",
                "requires_conditional": None,
            }
        )
        targets.append(
            {
                "sheet": "Kapasite_Plani",
                "cell": f"G{row}",
                "field": "Kapasite Durumu",
                "entity_code": so.order_no,
                "expected_value": capacity_status,
                "value_type": "text",
                "requires_conditional": "IF",
            }
        )

    _auto_fit_columns(ws_cap)
    ws_cap.column_dimensions["E"].width = 22
    ws_cap.column_dimensions["F"].width = 22
    ws_cap.column_dimensions["G"].width = 20
    ws_cap.protection.sheet = True

    # 5. _meta (veryHidden)
    ws_meta["A1"] = session_id
    ws_meta["B1"] = generated_at.isoformat()
    ws_meta.sheet_state = "veryHidden"

    # Persist submission snapshot in DB
    expected_snapshot = {
        "session_id": session_id,
        "generated_at": generated_at.isoformat(),
        "targets": targets,
        "reference_cells": reference_cells,
    }
    submission = ExcelSubmission(
        session_id=session_id,
        filename=None,
        status=ExcelSubmissionStatus.GENERATED,
        score=None,
        passed=False,
        expected_snapshot=expected_snapshot,
        feedback_json=None,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)
    return stream, submission
