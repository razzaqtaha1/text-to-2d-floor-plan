import logging
from typing import Any, Dict
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from config import get_settings
from fastapi import Request

log = logging.getLogger("floorplan_api.auth")
security = HTTPBearer(auto_error=False)

settings = get_settings()

SUPABASE_AUTH_BASE = settings.supabase_url.rstrip("/")
JWKS_URL = f"{SUPABASE_AUTH_BASE}/auth/v1/.well-known/jwks.json"
EXPECTED_ISSUER = f"{SUPABASE_AUTH_BASE}/auth/v1"

# Cache JWKS keys for 1 hour
jwks_client = PyJWKClient(
    JWKS_URL,
    cache_keys=True,
    lifespan=3600,
)

def _decode_jwt(token: str) -> Dict[str, Any]:
    try:
        signing_key = jwks_client.get_signing_key_from_jwt(token)
        
        unverified = jwt.decode(token, options={"verify_signature": False})
        iss = unverified.get("iss")
        if not iss:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token missing issuer claim.",
            )
        
        if iss != EXPECTED_ISSUER:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token issuer.",
            )
        
        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256", "ES256"],
            audience="authenticated",
            issuer=iss,
        )
        return payload
    except jwt.PyJWKClientError as exc:
        log.error("JWKS fetch/parse error: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not verify identity. Please log in again.",
        ) from exc
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
        ) from exc
    except jwt.InvalidAlgorithmError as exc:
        log.warning("JWT algorithm mismatch: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token. Please log in again.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        log.warning("JWT validation failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token. Please log in again.",
        ) from exc
    except Exception as exc:
        log.error("Unexpected auth error: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication failed. Please log in again.",
        ) from exc

def get_current_user_id(request: Request) -> str:
    token = None
    
    # 1. Try to get token from Authorization header (Bearer token)
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ")[1]
        
    # 2. Fall back to cookie
    if not token:
        token = request.cookies.get("token")
        
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing session cookie. Please log in again.",
        )
    
    payload = _decode_jwt(token)
    user_id = payload.get("sub")
    
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User ID not found in token.",
        )
    return user_id
