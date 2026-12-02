"""Database engine, session management, and declarative base configuration."""

from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "factory_erp.db"
DATABASE_URL = f"sqlite:///{DB_PATH.as_posix()}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    future=True,
)


@event.listens_for(engine, "connect")
def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
    """Enable foreign key enforcement on every SQLite connection."""
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
    class_=Session,
)


class Base(DeclarativeBase):
    """Base declarative class for all ORM models."""


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency providing a scoped SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_schema_migrations() -> None:
    """Apply idempotent SQLite column migrations for existing Phase 1-4 databases."""
    migrations = {
        "items": [
            ("pending_qc_stock", "FLOAT DEFAULT 0.0 NOT NULL"),
            ("quarantine_stock", "FLOAT DEFAULT 0.0 NOT NULL"),
        ],
        "sales_orders": [
            ("fulfilled_day", "INTEGER"),
        ],
        "machines": [
            ("machine_type", "VARCHAR(30) DEFAULT 'INJECTION_PRESS' NOT NULL"),
            ("base_capacity_hours", "FLOAT DEFAULT 160.0 NOT NULL"),
            ("overtime_enabled", "BOOLEAN DEFAULT 0 NOT NULL"),
            ("last_resin", "VARCHAR(50)"),
            ("last_color", "VARCHAR(50)"),
            ("manufacturer", "VARCHAR(120)"),
            ("model_no", "VARCHAR(100)"),
            ("installation_date", "VARCHAR(30)"),
            ("criticality", "VARCHAR(20) DEFAULT 'MEDIUM' NOT NULL"),
            ("operating_hours_total", "FLOAT DEFAULT 4000.0 NOT NULL"),
        ],
        "purchase_orders": [
            ("supplier_id", "INTEGER"),
            ("delivery_day", "INTEGER"),
            ("total_cost", "FLOAT"),
        ],
        "work_orders": [
            ("purging_setup_min", "FLOAT DEFAULT 0.0 NOT NULL"),
            ("purging_note", "VARCHAR(255)"),
            ("good_qty", "INTEGER DEFAULT 0 NOT NULL"),
            ("scrap_qty", "INTEGER DEFAULT 0 NOT NULL"),
            ("rework_qty", "INTEGER DEFAULT 0 NOT NULL"),
            ("is_rework", "BOOLEAN DEFAULT 0 NOT NULL"),
            ("qc_status", "VARCHAR(30) DEFAULT 'NONE' NOT NULL"),
        ],
        "simulation_state": [
            ("total_days", "INTEGER DEFAULT 10 NOT NULL"),
        ],
    }
    with engine.begin() as conn:
        for table_name, col_defs in migrations.items():
            existing = {
                row[1]
                for row in conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
            }
            if not existing:
                continue
            for col_name, col_sql in col_defs:
                if col_name not in existing:
                    conn.execute(
                        text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_sql}")
                    )
