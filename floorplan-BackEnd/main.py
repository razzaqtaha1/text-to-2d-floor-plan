import logging
import os
import tempfile
import atexit
from datetime import datetime, timedelta, timezone

from dotenv import load_dotenv
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware
import vertexai
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from supabase import create_client, Client

from app.api_routes import register_api_routes
from app.cookies import (
    generate_csrf_token,
    get_csrf_cookie_settings,
)
from app.job_workers import configure_jobs

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
log = logging.getLogger("floorplan_api")

load_dotenv()

SUPABASE_URL          = os.getenv("SUPABASE_URL")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY")
FRONTEND_URL          = os.getenv("FRONTEND_URL")
ALLOWED_ORIGINS       = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
ALLOWED_HOSTS         = os.getenv(
    "ALLOWED_HOSTS",
    "localhost,127.0.0.1,floorplan-backend-bf6f06c6b4d9.herokuapp.com",
)

GCP_PROJECT_ID = os.getenv("GCP_PROJECT_ID")
GCP_LOCATION   = os.getenv("GCP_LOCATION", "us-central1")

_missing = [name for name, val in {
    "SUPABASE_URL":          SUPABASE_URL,
    "SUPABASE_SERVICE_KEY":  SUPABASE_SERVICE_KEY,
    "GCP_PROJECT_ID":        GCP_PROJECT_ID,
}.items() if not val]

if _missing:
    raise RuntimeError(f"Missing required environment variables: {', '.join(_missing)}")

# ── GCP Service Account credential bootstrap ──────────────────────────────────
# On Heroku we cannot commit a JSON key file, so we store the entire JSON as
# a single env-var string and materialise it into a temp file at startup.
_gcp_creds_json = os.getenv("GCP_CREDENTIALS_JSON", "").strip()
_gcp_tmp_path = None  # Track for cleanup
if _gcp_creds_json:
    try:
        _tmp = tempfile.NamedTemporaryFile(
            mode="w", suffix=".json", prefix="gcp_sa_", delete=False,
        )
        _tmp.write(_gcp_creds_json)
        _tmp.flush()
        _tmp.close()
        _gcp_tmp_path = _tmp.name
        os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = _gcp_tmp_path
        log.info("GCP credentials written to temp file: %s", _gcp_tmp_path)
    except Exception as exc:
        raise RuntimeError(
            f"Failed to write GCP credentials to temp file: {exc}"
        ) from exc
else:
    log.warning(
        "GCP_CREDENTIALS_JSON is empty – relying on ambient credentials "
        "(GOOGLE_APPLICATION_CREDENTIALS or metadata server)."
    )

def _cleanup_gcp_creds():
    """Delete the temporary GCP credential file on shutdown."""
    if _gcp_tmp_path and os.path.exists(_gcp_tmp_path):
        try:
            os.remove(_gcp_tmp_path)
            log.info("Deleted GCP temp credential file: %s", _gcp_tmp_path)
        except OSError:
            pass

atexit.register(_cleanup_gcp_creds)

try:
    vertexai.init(project=GCP_PROJECT_ID, location=GCP_LOCATION)
    log.info("Vertex AI initialised  project=%s  location=%s", GCP_PROJECT_ID, GCP_LOCATION)
except Exception as exc:
    raise RuntimeError(f"Vertex AI initialisation failed: {exc}") from exc

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
configure_jobs(supabase)

limiter = Limiter(key_func=get_remote_address)
_is_production = os.getenv("ENVIRONMENT", "production").lower() == "production"

app = FastAPI(
    title="Text-to-2d-floorplan",
    docs_url=None if _is_production else "/docs",
    redoc_url=None if _is_production else "/redoc",
    openapi_url=None if _is_production else "/openapi.json",
    servers=[
        {"url": "https://floorplan-backend-bf6f06c6b4d9.herokuapp.com", "description": "Production environment"}
    ]
)

@app.on_event("startup")
async def startup_event():
    try:
        stale_threshold = datetime.now(timezone.utc) - timedelta(minutes=10)

        pending_jobs = supabase.table("generation_jobs").select("*").eq("status", "pending").execute()
        for job in pending_jobs.data:
            created_str = job.get("created_at", "")
            if created_str:
                try:
                    created = datetime.fromisoformat(created_str.replace("Z", "+00:00"))
                    if created.tzinfo is None:
                        created = created.replace(tzinfo=timezone.utc)
                    if created < stale_threshold:
                        supabase.table("generation_jobs").update({"status": "failed", "error": "Job timed out"}).eq("id", job["id"]).execute()
                except Exception:
                    pass

        digitize_jobs = supabase.table("digitize_jobs").select("*").eq("status", "pending").execute()
        for job in digitize_jobs.data:
            created_str = job.get("created_at", "")
            if created_str:
                try:
                    created = datetime.fromisoformat(created_str.replace("Z", "+00:00"))
                    if created.tzinfo is None:
                        created = created.replace(tzinfo=timezone.utc)
                    if created < stale_threshold:
                        supabase.table("digitize_jobs").update({"status": "failed", "error": "Job timed out"}).eq("id", job["id"]).execute()
                except:
                    pass
    except Exception as e:
        log.error("Failed to restart stalled jobs: %s", e)

@app.get("/")
async def health_check():
    return {"status": "awake", "message": "Floorplan AI Engine is live and secure."}

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

origins = [origin.strip() for origin in ALLOWED_ORIGINS.split(",") if origin.strip()]
allowed_hosts = [host.strip() for host in ALLOWED_HOSTS.split(",") if host.strip()]
app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-CSRF-Token", "X-App-Client"],
)

@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)

    host = request.headers.get("host", "")
    is_local = host.startswith("localhost") or host.startswith("127.0.0.1")

    if not is_local and request.headers.get("x-forwarded-proto") != "https":
        if request.url.path not in ["/", "/api/auth/google", "/api/auth/callback"]:
            return JSONResponse(
                status_code=301,
                headers={"Location": f"https://{host}{request.url.path}"},
            )

    if not is_local:
        response.headers["Strict-Transport-Security"] = (
            "max-age=31536000; includeSubDomains; preload"
        )

    if is_local:
        csp = (
            "default-src 'self'; "
            "script-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; "
            "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; "
            "font-src 'self' https://cdnjs.cloudflare.com; "
            "img-src 'self' data: blob: https://*.supabase.co https://fastapi.tiangolo.com; "
            "connect-src 'self' https://*.supabase.co https://generativelanguage.googleapis.com; "
            "object-src 'none'; "
            "base-uri 'self'; "
            "frame-ancestors 'none';"
        )
    else:
        csp = (
            f"default-src 'self'; "
            "script-src 'self' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; "
            "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; "
            "font-src 'self' https://cdnjs.cloudflare.com; "
            f"img-src 'self' data: blob: https://*.supabase.co https://fastapi.tiangolo.com; "
            f"connect-src 'self' https://*.supabase.co https://generativelanguage.googleapis.com; "
            "object-src 'none'; "
            "base-uri 'self'; "
            "frame-ancestors 'none'; "
            "form-action 'self'; "
            "upgrade-insecure-requests;"
        )

    response.headers["Content-Security-Policy"] = csp
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), geolocation=()"
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0, no-transform"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"

    return response

@app.get("/api/csrf-token")
@limiter.limit("60/minute")
async def get_csrf_token(request: Request, response: Response):
    existing_token = request.cookies.get("csrf_token")
    if existing_token:
        cookie_settings = get_csrf_cookie_settings(request)
        response.set_cookie(value=existing_token, **cookie_settings)
        return {"csrf_token": existing_token}
        
    token = generate_csrf_token()
    cookie_settings = get_csrf_cookie_settings(request)
    response.set_cookie(value=token, **cookie_settings)
    return {"csrf_token": token}

register_api_routes(
    app=app,
    limiter=limiter,
    supabase=supabase,
    frontend_url=FRONTEND_URL,
    supabase_url=SUPABASE_URL,
)
