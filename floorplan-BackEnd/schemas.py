import re
from typing import Any, List, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

# ── Shared constants (keep in sync with main.py sanitize_prompt) ───────────────
MAX_PROMPT_LEN = 500
MAX_NAME_LEN   = 80


# ── AI & Floorplan ────────────────────────────────────────────────────────────

class FloorplanRequest(BaseModel):
    # max_length raised to match main.py's sanitize_prompt cap (was 200, now 500)
    promptText: str = Field(..., min_length=1, max_length=MAX_PROMPT_LEN)
    plotSize: int   = Field(..., ge=1)
    layoutData: Optional[List[Any]] = None


class ModalImageRequest(BaseModel):
    # Added a length cap — was unbounded before
    promptText: str = Field(..., min_length=1, max_length=MAX_PROMPT_LEN)


# ── Authentication ─────────────────────────────────────────────────────────────

class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    captchaToken: Optional[str] = ""

class SignUpRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)
    captchaToken: Optional[str] = ""

    # Normalise fields before validation runs
    @model_validator(mode="before")
    @classmethod
    def normalise(cls, values: dict) -> dict:
        if isinstance(values.get("email"), str):
            values["email"] = values["email"].strip().lower()
        if isinstance(values.get("full_name"), str):
            values["full_name"] = values["full_name"].strip()
        if isinstance(values.get("address"), str):
            values["address"] = values["address"].strip()
        return values

    @field_validator("email")
    @classmethod
    def valid_email(cls, v: str) -> str:
        # Basic RFC-style check; EmailStr from pydantic-email-validator is better
        # but this keeps the dependency footprint small.
        if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", v):
            raise ValueError("Please provide a valid email address.")
        return v

    @field_validator("password")
    @classmethod
    def strong_password(cls, v: str) -> str:
        errors = []
        if not re.search(r"[A-Z]", v):
            errors.append("an uppercase letter")
        if not re.search(r"[a-z]", v):
            errors.append("a lowercase letter")
        if not re.search(r"\d", v):
            errors.append("a number")
        if not re.search(r"[^A-Za-z0-9]", v):
            errors.append("a special character")
        if errors:
            raise ValueError(f"Password must contain: {', '.join(errors)}.")
        return v

    @model_validator(mode="after")
    def passwords_match(self) -> "SignUpRequest":
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self