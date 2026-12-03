# Loads all source data from media/ into the database by running the loaders in script/database/ in order.
# Each loader only fills an empty table, so this is safe to run on every start.
# Pass --reload to truncate village/emission/methodology tables and reload fresh from media/data/raw/.
# Usage (from fast_backend/): python -m script.load_database [--reload]
import argparse
import os
import subprocess
import sys

from sqlalchemy import text

base_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "database")


def run_scripts_in_sequence(script_list):
    """Runs the Python scripts in order, stopping at the first failure (later tables depend on earlier ones)."""
    for script in script_list:
        path = os.path.join(base_dir, script)
        if not os.path.exists(path):
            print(f"Error: Script {script} not found")
            sys.exit(1)

        print(f"Executing: {script}", flush=True)
        result = subprocess.run([sys.executable, path], capture_output=True, text=True)
        if result.stdout:
            print(result.stdout.strip(), flush=True)
        if result.stderr:
            print(result.stderr.strip(), flush=True)
        if result.returncode != 0:
            print(f"Script {script} failed with return code {result.returncode}")
            sys.exit(result.returncode)


def reset_data_tables():
    """Clears old village, emission, emission factor, and methodology tables before reloading new data."""
    sys.path.insert(0, base_dir)
    from db_connection import engine  # noqa: E402

    tables = (
        "village_emissions, livestock_population, transport_activity, waste_management, "
        "lpg_monthly_2026, energy_consumption, water_resources, land_use, demographics, "
        "villages, emission_factors, dataset_methodologies"
    )
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE TABLE {tables} RESTART IDENTITY CASCADE"))
    print("Cleared existing village, emission, factor, and methodology tables.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--reload", action="store_true", help="Truncate existing village/emission tables before loading")
    args = parser.parse_args()

    if args.reload:
        reset_data_tables()

    scripts_to_run = [
        # Reference data
        "masters/emission_factors.py",
        "references/methodologies.py",
        # Census 2011 location masters (media/locations)
        "locations/states.py",
        "locations/districts.py",
        "locations/subdistricts.py",
        "locations/villages.py",
        # Login accounts (media/user/users.csv)
        "users/users.py",
        # Normalized multi-year village inputs (media/data/raw/*.csv built from media/data/ORIGI/)
        "survey/villages.py",
        "survey/demographics.py",
        "survey/land_use.py",
        "survey/water_resources.py",
        "survey/energy_consumption.py",
        "survey/lpg_monthly.py",
        "survey/waste_management.py",
        "survey/transport_activity.py",
        "survey/livestock_population.py",
        # Website-approved supervisor/admin uploads saved in media/user/uploaded_villages.json
        "survey/uploaded_villages.py",
        # Derived GHG emissions across all years
        "emissions/village_emissions.py",
        # Boundary polygons (PostGIS)
        "boundaries/district_boundary.py",
        "boundaries/block_boundaries.py",
        "boundaries/village_boundaries.py",
        # All-India census villages (a few minutes the first time)
        "boundaries/india_layers.py",
        # Research papers of the References page (media/Research_paper)
        "references/research_papers.py",
        # Admin/user blog posts backed up in media/blog/
        "blog/blog_posts.py",
    ]

    run_scripts_in_sequence(scripts_to_run)
