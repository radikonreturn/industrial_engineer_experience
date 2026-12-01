"""Dual-layer Excel (.xlsx) grading engine checking both formulas and cached values."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from io import BytesIO
from typing import Any

import openpyxl
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import ExcelSubmission, ExcelSubmissionStatus
from app.schemas import ExcelCellGrade, ExcelGradeResponse, ExcelGradeSummary

PASSING_SCORE = 80.0

INVALID_TEMPLATE_MSG = (
    "Geçersiz şablon dosyası. Lütfen sistemden indirdiğiniz güncel şablonu kullanın."
)
UNCACHED_WARNING_MSG = (
    "Bazı formüllerin hesaplanmış değerleri dosyada bulunamadı. "
    "Lütfen dosyayı Microsoft Excel veya LibreOffice Calc içinde açıp yeniden kaydederek yükleyin."
)

# Turkish-aware casefold map for status text normalization (e.g., "UYGUN", "AŞIM")
_TR_UPPER_MAP = str.maketrans(
    {
        "i": "İ",
        "ı": "I",
        "ğ": "Ğ",
        "ü": "Ü",
        "ş": "Ş",
        "ö": "Ö",
        "ç": "Ç",
    }
)
_TR_ASCII_FOLD = str.maketrans(
    {
        "İ": "I",
        "I": "I",
        "Ğ": "G",
        "Ü": "U",
        "Ş": "S",
        "Ö": "O",
        "Ç": "C",
    }
)


def _normalize_turkish_text(val: Any) -> str:
    """Normalize text for case-insensitive Turkish comparison."""
    text = str(val).strip().translate(_TR_UPPER_MAP).upper()
    return text.translate(_TR_ASCII_FOLD)


def _to_float(val: Any) -> float | None:
    """Safely convert numeric cell values (including comma-decimal strings) to float."""
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return float(val)
    if isinstance(val, str):
        cleaned = val.strip().replace("%", "").replace(" ", "")
        if not cleaned:
            return None
        # Handle Turkish decimal comma when dot is absent
        if "," in cleaned and "." not in cleaned:
            cleaned = cleaned.replace(",", ".")
        try:
            return float(cleaned)
        except ValueError:
            return None
    return None


def _format_display_value(val: Any, value_type: str) -> str:
    """Format expected/student values cleanly for Turkish diagnostic messages."""
    if val is None:
        return "-"
    if value_type == "percentage":
        num = _to_float(val)
        if num is not None:
            return f"%{num * 100:.1f}"
    if value_type == "number":
        num = _to_float(val)
        if num is not None:
            return f"{num:.2f}"
    return str(val)


def _values_match(student_val: Any, expected_val: Any, value_type: str) -> bool:
    """Compare student value against expected ground truth using domain tolerances."""
    if student_val is None:
        return False

    if value_type == "text":
        return _normalize_turkish_text(student_val) == _normalize_turkish_text(expected_val)

    student_num = _to_float(student_val)
    expected_num = _to_float(expected_val)
    if student_num is None or expected_num is None:
        return False

    if value_type == "percentage":
        return abs(student_num - expected_num) <= 0.005

    tolerance = max(0.05, abs(expected_num) * 0.01)
    return abs(student_num - expected_num) <= tolerance


def _check_conditional_bonus(formula_str: str, requirement: str | None) -> str | None:
    """Inspect internal English Excel function names for required conditional logic."""
    if not requirement:
        return None
    upper_formula = formula_str.upper()

    if requirement == "MAX_OR_IF":
        if not re.search(r"\b(MAX|IF|IFS)\s*\(", upper_formula):
            return (
                " Not: Negatif değerleri engellemek için formülde MAX veya IF "
                "(Türkçe Excel'de MAK/EĞER) fonksiyonu kullanmanız önerilir."
            )
    elif requirement == "IF":
        if not re.search(r"\b(IF|IFS)\s*\(", upper_formula):
            return (
                " Not: Kapasite durumu kontrolü için IF (Türkçe Excel'de EĞER) "
                "fonksiyonu kullanmanız önerilir."
            )
    return None


def grade_uploaded_workbook(
    db: Session, file_bytes: bytes, filename: str
) -> ExcelGradeResponse:
    """Perform dual-layer formula + cached value grading and persist results."""
    if not filename.lower().endswith(".xlsx"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Yalnızca .xlsx uzantılı Excel dosyaları yüklenebilir.",
        )

    try:
        wb_formula = openpyxl.load_workbook(BytesIO(file_bytes), data_only=False)
        wb_value = openpyxl.load_workbook(BytesIO(file_bytes), data_only=True)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Excel dosyası okunamadı. Lütfen geçerli bir .xlsx dosyası yükleyin.",
        ) from exc

    # Verify hidden _meta sheet & session_id
    if "_meta" not in wb_formula.sheetnames:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=INVALID_TEMPLATE_MSG,
        )

    raw_session_id = wb_formula["_meta"]["A1"].value
    session_id = str(raw_session_id).strip() if raw_session_id is not None else ""
    if not session_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=INVALID_TEMPLATE_MSG,
        )

    submission = db.scalars(
        select(ExcelSubmission).where(ExcelSubmission.session_id == session_id)
    ).first()
    if submission is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=INVALID_TEMPLATE_MSG,
        )

    targets: list[dict[str, Any]] = submission.expected_snapshot.get("targets", [])
    if not targets:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bu şablon oturumu için değerlendirilecek hedef hücre bulunamadı.",
        )

    points_per_cell = round(100.0 / len(targets), 4)
    cell_results: list[ExcelCellGrade] = []

    pass_count = 0
    hardcoded_count = 0
    wrong_value_count = 0
    fail_count = 0
    missing_count = 0
    uncached_count = 0
    total_ratio = 0.0

    for target in targets:
        sheet_name = target["sheet"]
        cell_ref = target["cell"]
        field_label = target["field"]
        entity_code = target["entity_code"]
        expected_val = target["expected_value"]
        value_type = target.get("value_type", "number")
        requires_conditional = target.get("requires_conditional")

        if sheet_name not in wb_formula.sheetnames:
            raw_formula = None
            cached_val = None
        else:
            raw_formula = wb_formula[sheet_name][cell_ref].value
            cached_val = wb_value[sheet_name][cell_ref].value

        # 1. Missing check
        if raw_formula is None or (isinstance(raw_formula, str) and raw_formula.strip() == ""):
            missing_count += 1
            cell_results.append(
                ExcelCellGrade(
                    sheet=sheet_name,
                    cell=cell_ref,
                    field=field_label,
                    entity_code=entity_code,
                    formula=None,
                    student_value=None,
                    expected_value=expected_val,
                    value_type=value_type,
                    status="MISSING",
                    points_earned=0.0,
                    points_possible=round(points_per_cell, 2),
                    feedback="Hücre boş bırakılmış.",
                )
            )
            continue

        formula_str = str(raw_formula).strip()
        has_formula = isinstance(raw_formula, str) and formula_str.startswith("=")

        # 2. Uncached formula check
        if has_formula and cached_val is None:
            uncached_count += 1
            cell_results.append(
                ExcelCellGrade(
                    sheet=sheet_name,
                    cell=cell_ref,
                    field=field_label,
                    entity_code=entity_code,
                    formula=formula_str,
                    student_value=None,
                    expected_value=expected_val,
                    value_type=value_type,
                    status="UNCACHED",
                    points_earned=0.0,
                    points_possible=round(points_per_cell, 2),
                    feedback=(
                        "Formül algılandı ancak hesaplanmış değer dosyada bulunamadı. "
                        "Dosyayı Excel/LibreOffice'te açıp kaydederek tekrar yükleyin."
                    ),
                )
            )
            continue

        # Effective evaluated value (cached_val if formula, else raw_formula literal)
        student_val = cached_val if has_formula else raw_formula
        is_value_correct = _values_match(student_val, expected_val, value_type)

        expected_disp = _format_display_value(expected_val, value_type)
        student_disp = _format_display_value(student_val, value_type)

        if has_formula and is_value_correct:
            cell_status = "PASS"
            ratio = 1.0
            pass_count += 1
            feedback = "Doğru formül ve doğru hesaplanan değer."
        elif not has_formula and is_value_correct:
            cell_status = "HARDCODED"
            ratio = 0.4
            hardcoded_count += 1
            feedback = "Sonuç doğru ancak formül yerine elle sabit sayı girilmiş."
        elif has_formula and not is_value_correct:
            cell_status = "WRONG_VALUE"
            ratio = 0.2
            wrong_value_count += 1
            feedback = (
                f"Formül kullanılmış ancak hesaplanan değer hatalı "
                f"(Beklenen: {expected_disp}, Bulunan: {student_disp})."
            )
        else:
            cell_status = "FAIL"
            ratio = 0.0
            fail_count += 1
            feedback = (
                f"Formül kullanılmamış ve girilen değer hatalı "
                f"(Beklenen: {expected_disp}, Bulunan: {student_disp})."
            )

        # Conditional formula check (MAX / IF) when a formula was provided
        if has_formula:
            bonus_note = _check_conditional_bonus(formula_str, requires_conditional)
            if bonus_note:
                feedback += bonus_note

        total_ratio += ratio
        cell_results.append(
            ExcelCellGrade(
                sheet=sheet_name,
                cell=cell_ref,
                field=field_label,
                entity_code=entity_code,
                formula=formula_str if has_formula else None,
                student_value=student_val,
                expected_value=expected_val,
                value_type=value_type,
                status=cell_status,
                points_earned=round(points_per_cell * ratio, 2),
                points_possible=round(points_per_cell, 2),
                feedback=feedback,
            )
        )

    final_score = round((total_ratio / len(targets)) * 100.0, 1)
    passed = final_score >= PASSING_SCORE
    global_warning = UNCACHED_WARNING_MSG if uncached_count > 0 else None
    graded_at = datetime.now(timezone.utc)

    summary = ExcelGradeSummary(
        total_cells=len(targets),
        pass_count=pass_count,
        hardcoded_count=hardcoded_count,
        wrong_value_count=wrong_value_count,
        fail_count=fail_count,
        missing_count=missing_count,
        uncached_count=uncached_count,
    )

    feedback_payload = {
        "global_warning": global_warning,
        "summary": summary.model_dump(),
        "cells": [c.model_dump() for c in cell_results],
    }

    submission.filename = filename
    submission.status = ExcelSubmissionStatus.GRADED
    submission.score = final_score
    submission.passed = passed
    submission.feedback_json = feedback_payload
    submission.graded_at = graded_at
    db.commit()
    db.refresh(submission)

    return ExcelGradeResponse(
        id=submission.id,
        session_id=submission.session_id,
        filename=filename,
        score=final_score,
        passed=passed,
        passing_threshold=PASSING_SCORE,
        global_warning=global_warning,
        summary=summary,
        cells=cell_results,
        graded_at=graded_at,
    )
