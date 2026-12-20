import os
import json
import math
import shutil
import logging
import tempfile
import threading
from contextlib import asynccontextmanager
from collections.abc import AsyncIterator, Iterator

import pandas as pd
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import StreamingResponse

try:
    import resource  # Linux/macOS only; used just for the memory log
except ImportError:  # e.g. Windows during local dev
    resource = None

logger = logging.getLogger("uvicorn.error")


def peak_rss_mb():
    """Peak memory of this process in MB, or None where it can't be measured (e.g. Windows)."""
    getrusage = getattr(resource, "getrusage", None)
    rusage_self = getattr(resource, "RUSAGE_SELF", None)
    if getrusage is None or rusage_self is None:
        return None
    return getrusage(rusage_self).ru_maxrss / 1024  # KB -> MB on Linux (Render)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    logger.info("Telemetry API initialized and ready to accept requests.")
    yield
    logger.info("Telemetry API shutting down.")


app = FastAPI(lifespan=lifespan)

MAX_UPLOAD_SIZE_BYTES = 50 * 1024 * 1024
MAX_PREAMBLE_LINES = 200          # how far to look for the "Time" header
MAX_LINE_BYTES = 64 * 1024        # cap per-line read while scanning the preamble
COPY_CHUNK_BYTES = 1024 * 1024
JSON_CHUNK_ROWS = 5000
MAX_ROWS = None                   # e.g. 60_000 to downsample if memory is still tight

ALLOWED_CSV_CONTENT_TYPES = {
    "text/csv",
    "application/csv",
    "application/vnd.ms-excel",
    "text/plain",
}

PRIORITY_1_FIELDS = {
    "time",
    "Lap Time",
    "Lap Distance",
    "Lap Number",
    "Ground Speed",
    "Throttle Pos",
    "Brake Pos",
    "Steering Angle",
    "Gear",
    "Engine RPM",
    "Brake Torque FL",
    "Brake Torque FR",
    "Brake Torque RL",
    "Brake Torque RR",
    "Wheel Angular Speed FL",
    "Wheel Angular Speed FR",
    "Wheel Angular Speed RL",
    "Wheel Angular Speed RR",
    "Car Coord X",
    "Car Coord Y",
    "Car Coord Z",
    "Car Heading",
}

# Only one parse/stream at a time: the free tier has 512 MB of RAM.
_parse_slot = threading.BoundedSemaphore(1)


# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------
def get_allowed_origins():
    configured_origins = [
        origin.strip()
        for origin in os.getenv("FRONTEND_ORIGINS", os.getenv("FRONTEND_URL", "")).split(",")
        if origin.strip()
    ]

    fallback_origins = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://0.0.0.0:3000",
    ]

    if configured_origins:
        return configured_origins

    logger.warning("No frontend origins configured. Falling back to local development origins.")
    return fallback_origins


allowed_origins = get_allowed_origins()

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|0\.0\.0\.0|26\.186\.17\.216)(:\d+)?$",
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Simple routes
# ---------------------------------------------------------------------------
@app.get("/")
def root():
    return {"message": "Welcome to the dashboard"}


@app.get("/health")
def health():
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Upload handling
# ---------------------------------------------------------------------------
def validate_upload_file(file: UploadFile):
    filename = file.filename or ""
    content_type = (file.content_type or "").split(";", 1)[0].strip().lower()

    if not filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Unsupported file type. Please upload a CSV file.")

    if content_type and content_type not in ALLOWED_CSV_CONTENT_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported file content type. Please upload a CSV file.")


def save_upload_to_temp(file: UploadFile) -> str:
    """
    Stream the upload to a temp file on disk in 1 MB pieces, enforcing the size
    limit as we go. The upload never exists in RAM as one big bytes/str object.
    """
    total = 0
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".csv")
    try:
        with tmp:
            while True:
                chunk = file.file.read(COPY_CHUNK_BYTES)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_UPLOAD_SIZE_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail="Uploaded file is too large. Maximum size is 50 MB.",
                    )
                tmp.write(chunk)
    except BaseException:
        try:
            os.unlink(tmp.name)
        except OSError:
            pass
        raise
    return tmp.name


def locate_telemetry(path: str):
    """
    Scan the start of the file line by line.
    Returns (metadata, index of the line holding the 'Time' header).
    """
    metadata = {}

    with open(path, "rb") as f:
        for line_number in range(MAX_PREAMBLE_LINES):
            raw = f.readline(MAX_LINE_BYTES)
            if not raw:
                break

            line = raw.decode("utf-8", errors="replace").rstrip("\r\n")

            if line.strip().lower().startswith("time"):
                return metadata, line_number

            if line_number < 10 and "," in line:
                key, value = line.strip().split(",", 1)
                metadata[key.strip()] = value.strip()

    raise ValueError("Telemetry header ('Time') not found in the file.")


def load_telemetry_data(path: str, header_line: int) -> pd.DataFrame:
    """Parse only the telemetry section and only the columns we need."""
    def _read(engine: str) -> pd.DataFrame:
        return pd.read_csv(
            path,
            sep=",",
            engine=engine,  # type: ignore[arg-type]
            encoding="utf-8",
            skiprows=header_line,
            on_bad_lines="skip",
            usecols=lambda column: str(column).strip() in PRIORITY_1_FIELDS
            or str(column).strip().lower() == "time",
        )

    try:
        try:
            df = _read("c")  # fast and memory-light
        except UnicodeDecodeError:
            raise
        except Exception as c_exc:
            # The C parser is stricter; retry with the tolerant (slower) parser
            logger.warning("C parser failed (%s: %s). Retrying with python engine.", type(c_exc).__name__, c_exc)
            df = _read("python")
    except UnicodeDecodeError:
        raise
    except Exception as exc:
        logger.exception("CSV parser rejected uploaded telemetry file.")
        raise ValueError(f"CSV file could not be parsed: {type(exc).__name__}: {exc}") from exc

    # Clean column names
    df.columns = [c.strip() for c in df.columns]
    for i, c in enumerate(df.columns):
        if c.lower() == "time":
            df.rename(columns={df.columns[i]: "time"}, inplace=True)
            break

    # Remove completely empty columns
    df.dropna(axis=1, how="all", inplace=True)

    if df.empty or len(df.columns) == 0:
        raise ValueError("CSV file does not contain telemetry rows.")

    missing_fields = PRIORITY_1_FIELDS.difference(df.columns)
    if missing_fields:
        missing_list = ", ".join(sorted(missing_fields))
        raise ValueError(f"CSV file is missing required Priority 1 telemetry columns: {missing_list}.")

    return df


# ---------------------------------------------------------------------------
# Response streaming
# ---------------------------------------------------------------------------
def _json_value(value):
    """Convert pandas/numpy scalars to valid JSON values."""
    value_item = getattr(value, "item", None)
    if callable(value_item):
        value = value_item()
    if isinstance(value, float) and not math.isfinite(value):
        return None
    return value


def stream_telemetry_response(file_name, car_name, track_name, df: pd.DataFrame) -> Iterator[bytes]:
    """Serialize the DataFrame in chunks so the output never exists as one giant string."""
    columns = list(df.columns)
    row_count = len(df)
    duration = _json_value(df["time"].iloc[-1]) if row_count else None

    metadata = {
        "Format": "AC pyTelemetry CSV",
        "Venue": track_name,
        "Vehicle": car_name,
        "Driver": "Ellis",
        "Sample Rate": "50",
        "Duration": duration,
    }
    header = {
        "file": file_name,
        "car": car_name,
        "track": track_name,
        "rows": row_count,
        "columns": columns,
    }

    yield json.dumps(header, separators=(",", ":"))[:-1].encode("utf-8")
    yield b',"data":['

    first = True
    for start in range(0, row_count, JSON_CHUNK_ROWS):
        # pandas writes NaN as null, so the output is valid JSON
        piece = df.iloc[start:start + JSON_CHUNK_ROWS].to_json(orient="records")  # "[{...},{...}]"
        body = piece[1:-1]
        if not body:
            continue
        if not first:
            yield b","
        first = False
        yield body.encode("utf-8")

    yield b"]"
    yield b',"metadata":'
    yield json.dumps(metadata, separators=(",", ":"), allow_nan=False).encode("utf-8")
    yield b"}"


def stream_and_release(file_name, car_name, track_name, df) -> Iterator[bytes]:
    """Hold the single parse slot until the whole response has been sent."""
    try:
        yield from stream_telemetry_response(file_name, car_name, track_name, df)
    finally:
        del df
        _parse_slot.release()


# ---------------------------------------------------------------------------
# Main endpoint
# ---------------------------------------------------------------------------
@app.post("/telemetry")
def get_telemetry(file: UploadFile = File(...)):  # plain `def`: runs in a threadpool, /health stays responsive
    """
    Accepts a telemetry CSV file via upload and returns filtered data.
    """
    validate_upload_file(file)

    if not _parse_slot.acquire(blocking=False):
        raise HTTPException(status_code=503, detail="Server is busy with another upload. Try again shortly.")

    handed_off = False  # True once the streaming generator owns the slot
    tmp_path = None

    try:
        # 1. Spool the upload to disk (not RAM), enforcing the size limit
        tmp_path = save_upload_to_temp(file)

        # 2. Find metadata + header, then parse only the needed columns
        parsed_metadata, header_line = locate_telemetry(tmp_path)
        df = load_telemetry_data(tmp_path, header_line)

        peak_mb = peak_rss_mb()
        if peak_mb is not None:
            logger.info("Peak RSS after parse: %.0f MB", peak_mb)

        # 3. Clean
        df["time"] = pd.to_numeric(df["time"], errors="coerce")
        df.dropna(subset=["time"], inplace=True)

        if df.empty:
            raise HTTPException(status_code=400, detail="CSV file does not contain valid telemetry time values.")

        df.sort_values("time", inplace=True)
        df.reset_index(drop=True, inplace=True)
        df.replace([math.inf, -math.inf], math.nan, inplace=True)

        # Optional downsampling if memory is still too tight
        if MAX_ROWS and len(df) > MAX_ROWS:
            df = df.iloc[:: math.ceil(len(df) / MAX_ROWS)].reset_index(drop=True)

        # 4. Metadata from the uploaded CSV
        car_name = parsed_metadata.get("Car") or parsed_metadata.get("Vehicle") or "Unknown Car"
        track_name = parsed_metadata.get("Track") or parsed_metadata.get("Venue") or "Unknown Track"

        handed_off = True
        return StreamingResponse(
            stream_and_release(file.filename, car_name, track_name, df),
            media_type="application/json",
        )

    except HTTPException:
        raise
    except UnicodeDecodeError:  # must come before ValueError (it's a subclass)
        raise HTTPException(status_code=400, detail="Uploaded CSV file must be UTF-8 encoded.")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Unexpected error while parsing uploaded telemetry file.")
        raise HTTPException(status_code=400, detail="CSV file could not be parsed.")
    finally:
        if tmp_path:
            try:
                os.unlink(tmp_path)  # df is already in memory, the temp file is no longer needed
            except OSError:
                pass
        if not handed_off:
            _parse_slot.release()


# The old /test endpoint is intentionally removed: it read an unlimited upload into RAM.

if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "10000"))
    logger.info("Starting Telemetry API on 0.0.0.0:%d", port)
    uvicorn.run(app, host="0.0.0.0", port=port)