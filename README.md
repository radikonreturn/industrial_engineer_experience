# Virtual Factory Simulator – Plastic Injection Mini-ERP (Phase 1 & Phase 2)

A web-based **Virtual Factory Simulator & Mini-ERP** designed to give Industrial Engineering students hands-on experience with production planning, Material Requirements Planning (MRP), mold-press tonnage constraints, weekly machine capacity management, and **real Excel formula-based planning & automated grading**.

## Architecture

- **`/backend`**: Python 3.11+, FastAPI, SQLAlchemy 2.0 ORM, SQLite, Pydantic v2, Uvicorn, OpenPyXL.
  - Sector-agnostic relational schema (`items`, `bom_items`, `machines`, `molds`, `sales_orders`, `purchase_orders`, `work_orders`, `stock_movements`, `excel_submissions`) with JSON `specs` columns for future sectors.
  - Idempotent `reset_and_seed_db()` (`backend/seed.py` & `backend/app/seed.py`) loading the 1-week Plastic Injection Molding pilot dataset.
  - Strict backend engineering validations with actionable Turkish error messages (`HTTP 400`).
  - **Phase 2 Excel Engine**: Dynamic 5-sheet protected `.xlsx` generator (`backend/services/excel_generator.py`) and dual-layer anti-hardcoding formula grader (`backend/services/excel_grader.py`) exposed under `/api/excel`.
- **`/frontend`**: React (Vite), Tailwind CSS, Lucide-React, Axios.
  - Industrial SaaS ERP layout with 6 modules: **Vaka Özeti**, **Stok & Depo**, **Ürün Ağacı & Kalıplar**, **Üretim & İş Emirleri**, **Satın Alma**, and **Excel Planlama**.

## Quick Start

Run both backend and frontend together from the project root:
```powershell
.\start.ps1
```

Or run them separately:

### 1. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api` requests to `http://127.0.0.1:8000`.

### 3. Running Automated Tests (Phase 1 + Phase 2)
```powershell
cd backend
.\.venv\Scripts\pytest.exe -v tests/test_e2e.py test_excel_engine.py
```
