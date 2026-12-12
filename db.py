import os
from pathlib import Path

from dotenv import load_dotenv

# Read the .env beside this file, even if the program starts elsewhere.
load_dotenv(Path(__file__).with_name(".env"), interpolate=False)

if os.name == "nt":
    postgres_bin = os.environ["POSTGRES_BIN"]
    os.environ["PATH"] = postgres_bin + os.pathsep + os.environ.get("PATH", "")
    # Keep this handle open so Windows can load PostgreSQL's DLLs.
    _dll_directory = os.add_dll_directory(postgres_bin)

# Import after loading PSYCOPG_IMPL and configuring the DLL directory.
import psycopg


def get_connection():
    return psycopg.connect(
        host=os.environ["PGHOST"],
        port=os.environ["PGPORT"],
        dbname=os.environ["PGDATABASE"],
        user=os.environ["PGUSER"],
        password=os.environ["PGPASSWORD"],
        connect_timeout=5,
    )


if __name__ == "__main__":
    with get_connection() as connection:
        database, user = connection.execute(
            "SELECT current_database(), current_user"
        ).fetchone()
        print(f"Connected to {database} as {user}")