# Virtual Factory Simulator – Multi-Sector Mini-ERP (Phases 1, 2 & 3)

A web-based **Virtual Factory Simulator & Mini-ERP** designed to give Industrial Engineering students hands-on experience with production planning, Material Requirements Planning (MRP), capacity constraints, **dynamic Excel formula grading**, **5-day crisis management**, and **OEE/OTD/Cost Factory Scorecard evaluation** across multiple industrial sectors.

## Architecture

- **`/backend`**: Python 3.11+, FastAPI, SQLAlchemy 2.0 ORM, SQLite, Pydantic v2, Uvicorn, OpenPyXL.
  - Sector-agnostic relational core (`items`, `bom_items`, `machines`, `molds`, `sales_orders`, `purchase_orders`, `work_orders`, `stock_movements`, `excel_submissions`, `simulation_state`, `crisis_events`).
  - **Multi-Sector Registry (`/backend/sectors/`)**: Playable **Plastik Enjeksiyon** (`plastic_injection`) and **Gıda Dolum & Paketleme** (`food_bottling`) sectors running on the exact same schema.
  - **Phase 2 Excel Engine (`/api/excel`)**: Dynamic 5-sheet protected `.xlsx` generator (`backend/services/excel_generator.py`) and dual-layer anti-hardcoding formula grader (`backend/services/excel_grader.py`).
  - **Phase 3 Crisis & Scorecard Engine (`/api/simulation`)**: 5-day progression, mid-week crises (`MACHINE_BREAKDOWN`, `URGENT_ORDER`, `SUPPLIER_DELAY`), and **Fabrika Karnesi** (`OTD %`, `OEE = Availability × Performance × Quality`, TL cost breakdown, and Combined Final Score = 40% Excel + 60% ERP).
- **`/frontend`**: React (Vite), Tailwind CSS (Crisp White Industrial Design System), Lucide-React, Axios.
  - 7 ERP modules: **Vaka Özeti**, **Stok & Depo**, **Ürün Ağacı & Kalıplar**, **Üretim & İş Emirleri**, **Satın Alma**, **Excel Planlama**, and **Fabrika Karnesi**.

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

### 3. Running Automated Tests (Phases 1, 2 & 3)
```powershell
cd backend
.\.venv\Scripts\pytest.exe -v tests/test_e2e.py test_excel_engine.py test_phase3_simulation.py
```
