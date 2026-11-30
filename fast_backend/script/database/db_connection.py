import os
import sys

from sqlalchemy import create_engine, text

# fast_backend/ (this file is fast_backend/script/database/db_connection.py): makes the backend package (app.*)
# importable when a loader is run directly.
BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, BACKEND_DIR)

# Database connection details (from the environment, same variables as docker-compose / .fastdb.env)
DB_USER = os.getenv("POSTGRES_USER", "varanasi")
DB_PASSWORD = os.getenv("POSTGRES_PASSWORD", "varanasi")
DB_HOST = os.getenv("POSTGRES_HOST", "localhost")
DB_PORT = os.getenv("POSTGRES_PORT", "5432")
DB_NAME = os.getenv("POSTGRES_DB", "varanasi")

# Normalized source CSVs built from media/data/ORIGI/ into media/data/raw/.
MEDIA_DIR = os.path.join(BACKEND_DIR, "media")
RAW_DATA_DIR = os.path.join(MEDIA_DIR, "data", "raw")
VILLAGE_FILE = os.path.join(RAW_DATA_DIR, "villages.csv")
DEMOGRAPHICS_FILE = os.path.join(RAW_DATA_DIR, "demographics.csv")
LAND_USE_FILE = os.path.join(RAW_DATA_DIR, "land_use.csv")
WATER_RESOURCES_FILE = os.path.join(RAW_DATA_DIR, "water_resources.csv")
ENERGY_FILE = os.path.join(RAW_DATA_DIR, "energy_consumption.csv")
LPG_MONTHLY_2026_FILE = os.path.join(RAW_DATA_DIR, "lpg_monthly_2026.csv")
WASTE_FILE = os.path.join(RAW_DATA_DIR, "waste_management.csv")
TRANSPORT_FILE = os.path.join(RAW_DATA_DIR, "transport_activity.csv")
LIVESTOCK_FILE = os.path.join(RAW_DATA_DIR, "livestock_population.csv")
METHODOLOGIES_FILE = os.path.join(RAW_DATA_DIR, "dataset_methodologies.csv")

# Create the database engine
engine = create_engine(f"postgresql+psycopg2://{DB_USER}:{DB_PASSWORD}@{DB_HOST}:{DB_PORT}/{DB_NAME}")


def table_has_rows(table_name):
    """Loaders only fill empty tables, so re-running them is safe."""
    with engine.connect() as connection:
        return connection.execute(text(f"SELECT EXISTS (SELECT 1 FROM {table_name})")).scalar()
