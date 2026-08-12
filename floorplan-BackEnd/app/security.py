import logging
import os
import time

import httpx
from fastapi import HTTPException

log = logging.getLogger("floorplan_api.security")


FAILED_LOGIN_ATTEMPTS = {}
BRUTE_FORCE_LOCKOUT = 15
BRUTE_FORCE_THRESHOLD = 3
BRUTE_FORCE_WINDOW = 300

def check_brute_force(ip: str) -> None:
    now = time.time()
    if ip not in FAILED_LOGIN_ATTEMPTS:
        FAILED_LOGIN_ATTEMPTS[ip] = {"count": 0, "first_attempt": now, "locked_until": 0}

    record = FAILED_LOGIN_ATTEMPTS[ip]

    if record["locked_until"] > now:
        raise HTTPException(status_code=429, detail="Too many failed attempts. Please wait before trying again.")

    if now - record["first_attempt"] > BRUTE_FORCE_WINDOW:
        record["count"] = 0
        record["first_attempt"] = now

    if record["count"] >= BRUTE_FORCE_THRESHOLD:
        lock_duration = BRUTE_FORCE_LOCKOUT * (2 ** (record["count"] - BRUTE_FORCE_THRESHOLD))
        record["locked_until"] = now + lock_duration
        raise HTTPException(status_code=429, detail=f"Too many failed attempts. Please wait {lock_duration} seconds.")

def record_failed_login(ip: str) -> None:
    if ip not in FAILED_LOGIN_ATTEMPTS:
        FAILED_LOGIN_ATTEMPTS[ip] = {"count": 0, "first_attempt": time.time(), "locked_until": 0}
    FAILED_LOGIN_ATTEMPTS[ip]["count"] += 1

def record_successful_login(ip: str) -> None:
    if ip in FAILED_LOGIN_ATTEMPTS:
        del FAILED_LOGIN_ATTEMPTS[ip]

def verify_turnstile(token: str) -> bool:
    turnstile_secret_key = os.getenv("TURNSTILE_SECRET_KEY", "")
    if not turnstile_secret_key:
        log.error("Turnstile secret key not configured - blocking request")
        return False

    if not token:
        return False

    try:
        response = httpx.post(
            "https://challenges.cloudflare.com/turnstile/v0/siteverify",
            data={
                "secret": turnstile_secret_key,
                "response": token,
            },
            timeout=10,
        )
        result = response.json()
        return result.get("success", False)
    except Exception as e:
        log.error("Turnstile error: %s", e)
        return False
