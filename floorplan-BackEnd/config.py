import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic import BaseModel, Field, ValidationError

# Load .env from the same directory as this file
env_path = Path(__file__).parent / ".env"
load_dotenv(dotenv_path=env_path)


class Settings(BaseModel):
    supabase_url:         str = Field(..., alias="SUPABASE_URL")
    supabase_service_key: str = Field(..., alias="SUPABASE_SERVICE_KEY")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    raw_values = {
        "SUPABASE_URL":         os.getenv("SUPABASE_URL"),
        "SUPABASE_SERVICE_KEY": os.getenv("SUPABASE_SERVICE_KEY"),
    }
    try:
        return Settings(**raw_values)
    except ValidationError as exc:
        raise RuntimeError(
            f"Invalid environment configuration. Check your .env file: {exc}"
        ) from exc