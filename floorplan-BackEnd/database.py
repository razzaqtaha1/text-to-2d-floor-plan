import logging
import re
from typing import Any, Dict

from supabase import Client, create_client
from supabase._sync.client import SyncClient

from config import get_settings

log = logging.getLogger("floorplan_api.database")


_original_init = SyncClient.__init__

def _patched_init(self, supabase_url, supabase_key, options=None):
    """Wrapper that accepts both legacy JWT and new sb_* key formats."""
    _real_key = None
    if supabase_key and not re.match(
        r"^[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*$",
        supabase_key,
    ):
        _real_key = supabase_key
        supabase_key = "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.dummy"
    _original_init(self, supabase_url, supabase_key, options)
    if _real_key:
        self.supabase_key = _real_key
        # Replace ALL header variants so postgrest/gotrue don't duplicate
        for key in list(self.options.headers.keys()):
            if key.lower() == "apikey":
                self.options.headers[key] = _real_key
        self.options.headers["Authorization"] = f"Bearer {_real_key}"

SyncClient.__init__ = _patched_init
# ───────────────────────────────────────────────────────────────────────────

settings = get_settings()
supabase: Client = create_client(settings.supabase_url, settings.supabase_service_key)


# ── Authentication ─────────────────────────────────────────────────────────────

def signup_user_via_supabase(email: str, password: str, full_name: str):
    """Creates a user in Supabase auth.users and returns the session."""
    response = supabase.auth.sign_up({
        "email": email.strip().lower(),
        "password": password,
        "options": {
            "data": {"full_name": full_name.strip()}
        },
    })
    return response


def login_user_via_supabase(email: str, password: str, captcha_token: str = ""):
    """Verifies credentials and returns a JWT session."""
    options = {}
    if captcha_token:
        options["captcha_token"] = captcha_token
    response = supabase.auth.sign_in_with_password({
        "email": email.strip().lower(),
        "password": password,
        "options": options,
    })
    return response


# ── Data Storage ───────────────────────────────────────────────────────────────

def save_generated_plan(user_id: str, name: str, layout_data: list) -> Dict[str, Any]:
    """Saves a generated floorplan to the database. Returns the saved row or {}."""
    payload = {
        "user_id": user_id,
        "name": name,
        "layout_data": layout_data,
    }
    try:
        response = supabase.table("floorplans").insert(payload).execute()
        return response.data[0] if response.data else {}
    except Exception as e:
        # Log internally — never surface DB errors to callers
        log.error("save_generated_plan failed user=%s: %s", user_id, e)
        return {}