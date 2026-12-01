"""Top-level seed entry point re-exporting reset_and_seed_db for convenience."""

from app.database import Base, SessionLocal, engine
from app.seed import SCENARIO_LABEL, reset_and_seed_db, seed_if_empty

__all__ = ["SCENARIO_LABEL", "reset_and_seed_db", "seed_if_empty"]

if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        reset_and_seed_db(session)
    print("Veritabanı sıfırlandı ve Plastik Enjeksiyon pilot verileri yüklendi.")
