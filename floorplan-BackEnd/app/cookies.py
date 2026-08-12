import secrets

from fastapi import HTTPException, Request

def get_cookie_settings(request: Request):
    host = request.headers.get("host", "")
    # For localhost/127.0.0.1 development
    is_local = "localhost" in host or "127.0.0.1" in host

    if is_local:
        return {
            "key": "token",
            "httponly": True,
            "secure": False,
            "samesite": "lax",
            "max_age": 3600 * 24 * 7,
            "path": "/",
        }
    # For production (HTTPS)
    return {
        "key": "token",
        "httponly": True,
        "secure": True,
        "samesite": "none",
        "max_age": 3600 * 24 * 7,
        "path": "/",
    }

def get_csrf_cookie_settings(request: Request):
    host = request.headers.get("host", "")
    is_local = "localhost" in host or "127.0.0.1" in host

    if is_local:
        return {
            "key": "csrf_token",
            "httponly": False,
            "secure": False,
            "samesite": "lax",
            "max_age": 86400 * 7,
            "path": "/",
        }
    return {
        "key": "csrf_token",
        "httponly": False,
        "secure": True,
        "samesite": "none",
        "max_age": 86400 * 7,
        "path": "/",
    }

def generate_csrf_token() -> str:
    return secrets.token_urlsafe(32)

async def verify_csrf(request: Request):
    csrf_cookie = request.cookies.get("csrf_token")
    csrf_header = request.headers.get("X-CSRF-Token")

    if not csrf_cookie or not csrf_header:
        raise HTTPException(status_code=403, detail="Invalid client request (CSRF check failed).")

    if not secrets.compare_digest(csrf_cookie, csrf_header):
        raise HTTPException(status_code=403, detail="Invalid client request (CSRF check failed).")

    return True
