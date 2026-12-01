"""REST endpoints for dynamic Excel template download, dual-layer grading, and history."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ExcelSubmission, ExcelSubmissionStatus
from app.schemas import (
    ExcelCellGrade,
    ExcelGradeResponse,
    ExcelGradeSummary,
    ExcelSubmissionListItem,
)
from app.seed import get_active_sector_key
from sectors import get_sector_definition
from services.excel_generator import generate_planning_template
from services.excel_grader import grade_uploaded_workbook

router = APIRouter(tags=["Excel Planning & Grading"])

XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@router.get("/template")
def download_excel_template(db: Session = Depends(get_db)) -> StreamingResponse:
    """Generate a fresh, cell-protected Excel template from live sandbox state."""
    sector_def = get_sector_definition(get_active_sector_key(db))
    filename = sector_def.get("excel_filename", "Plastik_Enjeksiyon_Planlama_Sablonu.xlsx")
    workbook_stream, submission = generate_planning_template(db)
    headers = {
        "Content-Disposition": f'attachment; filename="{filename}"',
        "X-Excel-Session-Id": submission.session_id,
    }
    return StreamingResponse(workbook_stream, media_type=XLSX_MIME, headers=headers)


@router.post("/grade", response_model=ExcelGradeResponse)
async def grade_excel_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> ExcelGradeResponse:
    """Upload a completed .xlsx workbook and run dual-layer formula & value grading."""
    filename = file.filename or ""
    if not filename.lower().endswith(".xlsx"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Yalnızca .xlsx uzantılı Excel dosyaları yüklenebilir.",
        )

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Yüklenen dosya boş. Lütfen doldurduğunuz şablon dosyasını seçin.",
        )

    return grade_uploaded_workbook(db, file_bytes, filename)


@router.get("/submissions", response_model=list[ExcelSubmissionListItem])
def list_excel_submissions(
    db: Session = Depends(get_db),
) -> list[ExcelSubmissionListItem]:
    """Return past graded Excel submissions ordered newest first."""
    submissions = db.scalars(
        select(ExcelSubmission)
        .where(ExcelSubmission.status == ExcelSubmissionStatus.GRADED)
        .order_by(ExcelSubmission.graded_at.desc(), ExcelSubmission.id.desc())
        .limit(30)
    ).all()

    results: list[ExcelSubmissionListItem] = []
    for sub in submissions:
        fb = sub.feedback_json or {}
        summary = ExcelGradeSummary(**fb["summary"]) if "summary" in fb else None
        cells = (
            [ExcelCellGrade(**c) for c in fb["cells"]] if "cells" in fb else None
        )
        results.append(
            ExcelSubmissionListItem(
                id=sub.id,
                session_id=sub.session_id,
                filename=sub.filename,
                status=sub.status,
                score=sub.score,
                passed=sub.passed,
                created_at=sub.created_at,
                graded_at=sub.graded_at,
                summary=summary,
                global_warning=fb.get("global_warning"),
                cells=cells,
            )
        )
    return results
