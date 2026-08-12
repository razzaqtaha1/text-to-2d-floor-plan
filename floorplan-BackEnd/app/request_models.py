import re
import uuid
from typing import List, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

MAX_PROMPT_LEN = 500
MAX_NAME_LEN   = 80
MAX_REVIEW_LEN = 1000
MAX_BULK_IDS   = 50
MAX_ROOMS      = 80
MAX_POLYGON_POINTS = 50
MAX_COORD_VALUE = 10000

class ForgotPasswordRequest(BaseModel):
    email: EmailStr

class UpdatePasswordRequest(BaseModel):
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        errors = []
        if len(v) < 8:
            errors.append("at least 8 characters")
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

class FloorplanRoom(BaseModel):
    room_name: str = Field(..., min_length=1, max_length=60)
    polygon: List[List[float]] = Field(..., min_length=3, max_length=MAX_POLYGON_POINTS)

    @field_validator("room_name")
    @classmethod
    def safe_room_name(cls, v: str) -> str:
        cleaned = re.sub(r"[^A-Za-z0-9 _-]", "", v).strip()
        if not cleaned:
            raise ValueError("Room name is invalid.")
        return cleaned

    @field_validator("polygon")
    @classmethod
    def safe_polygon(cls, v: List[List[float]]) -> List[List[float]]:
        clean_points = []
        for point in v:
            if not isinstance(point, list) or len(point) != 2:
                raise ValueError("Each polygon point must contain exactly two coordinates.")
            x, y = point
            if not isinstance(x, (int, float)) or not isinstance(y, (int, float)):
                raise ValueError("Polygon coordinates must be numbers.")
            if abs(x) > MAX_COORD_VALUE or abs(y) > MAX_COORD_VALUE:
                raise ValueError("Polygon coordinates are out of range.")
            clean_points.append([round(float(x), 2), round(float(y), 2)])
        return clean_points

class ManualSaveRequest(BaseModel):
    id: Optional[str] = None
    name: str
    layout_data: List[FloorplanRoom] = Field(..., min_length=1, max_length=MAX_ROOMS)

    @field_validator("id")
    @classmethod
    def valid_optional_uuid(cls, v: Optional[str]) -> Optional[str]:
        if not v:
            return None
        try:
            return str(uuid.UUID(v))
        except ValueError as exc:
            raise ValueError("Invalid floorplan id.") from exc

    @field_validator("name")
    @classmethod
    def name_length(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) > MAX_NAME_LEN:
            raise ValueError(f"Name must be under {MAX_NAME_LEN} characters.")
        if not cleaned:
            raise ValueError("Name is required.")
        return cleaned

class ReviewRequest(BaseModel):
    rating: int
    text: str

    @field_validator("rating")
    @classmethod
    def rating_range(cls, v: int) -> int:
        if not (1 <= v <= 5):
            raise ValueError("Rating must be between 1 and 5.")
        return v

    @field_validator("text")
    @classmethod
    def text_length(cls, v: str) -> str:
        if len(v) > MAX_REVIEW_LEN:
            raise ValueError(f"Review must be under {MAX_REVIEW_LEN} characters.")
        return v.strip()

class BulkDeleteRequest(BaseModel):
    ids: List[str]

    @field_validator("ids")
    @classmethod
    def ids_limit(cls, v: List[str]) -> List[str]:
        if len(v) > MAX_BULK_IDS:
            raise ValueError(f"Cannot delete more than {MAX_BULK_IDS} plans at once.")
        clean_ids = []
        for item in v:
            try:
                clean_ids.append(str(uuid.UUID(item)))
            except (TypeError, ValueError) as exc:
                raise ValueError("Invalid floorplan id.") from exc
        return list(dict.fromkeys(clean_ids))


