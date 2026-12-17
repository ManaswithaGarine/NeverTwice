from __future__ import annotations

import math
import os
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = str(BACKEND_DIR / "data" / "nevertwice.db")
DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
)


def _bool(value: str | None, default: bool = False) -> bool:
    if value is None or not value.strip():
        return default
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise ValueError("ALLOW_MOCKS must be a boolean value.")


def _float(value: str | None, default: float, name: str) -> float:
    if value is None or not value.strip():
        return default
    try:
        parsed = float(value)
    except ValueError as exc:
        raise ValueError(f"{name} must be a number.") from exc
    if not math.isfinite(parsed):
        raise ValueError(f"{name} must be finite.")
    return parsed


def _int(value: str | None, default: int, name: str) -> int:
    if value is None or not value.strip():
        return default
    try:
        return int(value)
    except ValueError as exc:
        raise ValueError(f"{name} must be an integer.") from exc


@dataclass(frozen=True)
class Settings:
    app_name: str = "NeverTwice"
    app_version: str = "0.1.0"
    app_env: str = "development"
    groq_api_key: str | None = None
    groq_key_source: str = "constructed"
    groq_model: str = "openai/gpt-oss-120b"
    groq_timeout_seconds: float = 30.0
    groq_max_retries: int = 2
    hindsight_api_url: str = "https://api.hindsight.ai"
    hindsight_api_key: str | None = None
    hindsight_key_source: str = "constructed"
    hindsight_bank_id: str = "nevertwice-incidents"
    hindsight_timeout_seconds: float = 30.0
    hindsight_max_attempts: int = 3
    database_path: str = DEFAULT_DB_PATH
    cors_origins: tuple[str, ...] = field(default_factory=lambda: DEFAULT_CORS_ORIGINS)
    allow_mocks: bool = False

    def __post_init__(self) -> None:
        if not self.groq_model.strip():
            raise ValueError("GROQ_MODEL must not be empty.")
        if not math.isfinite(self.groq_timeout_seconds) or self.groq_timeout_seconds <= 0:
            raise ValueError("GROQ_TIMEOUT_SECONDS must be greater than zero.")
        if self.groq_max_retries < 0:
            raise ValueError("GROQ_MAX_RETRIES must not be negative.")
        if not self.hindsight_api_url.strip():
            raise ValueError("HINDSIGHT_API_URL must not be empty.")
        parsed_url = urlsplit(self.hindsight_api_url)
        if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
            raise ValueError("HINDSIGHT_API_URL must be an absolute HTTP or HTTPS URL.")
        if not self.hindsight_bank_id.strip():
            raise ValueError("HINDSIGHT_BANK_ID must not be empty.")
        if not math.isfinite(self.hindsight_timeout_seconds) or self.hindsight_timeout_seconds <= 0:
            raise ValueError("HINDSIGHT_TIMEOUT_SECONDS must be greater than zero.")
        if self.hindsight_max_attempts < 1:
            raise ValueError("HINDSIGHT_MAX_ATTEMPTS must be at least one.")

    @property
    def is_test(self) -> bool:
        return self.app_env.strip().lower() in {"test", "testing"}

    @property
    def mocks_allowed(self) -> bool:
        return self.is_test and self.allow_mocks

    @property
    def groq_configured(self) -> bool:
        return bool(self.groq_api_key and self.groq_api_key.strip())

    @property
    def hindsight_configured(self) -> bool:
        return bool(
            self.hindsight_api_url.strip()
            and self.hindsight_api_key
            and self.hindsight_api_key.strip()
        )

    @classmethod
    def from_env(cls, load_env_file: bool = True) -> "Settings":
        file_values: dict[str, str | None] = {}
        if load_env_file:
            env_path = BACKEND_DIR / ".env"
            if env_path.exists():
                file_values = dict(dotenv_values(env_path))

        def read(name: str, default: str = "") -> tuple[str, str]:
            process_value = os.environ.get(name)
            if process_value is not None and process_value.strip():
                return process_value, "process environment"
            file_value = file_values.get(name)
            if file_value is not None and file_value.strip():
                return file_value, "backend/.env"
            if process_value is not None:
                return process_value, "process environment"
            return default, "default"

        def optional(name: str) -> tuple[str | None, str]:
            value, source = read(name)
            normalized = value.strip() or None
            return normalized, source if normalized else "not configured"

        origins_raw, _ = read("CORS_ORIGINS")
        origins = (
            tuple(o.strip() for o in origins_raw.split(",") if o.strip())
            or DEFAULT_CORS_ORIGINS
        )
        groq_api_key, groq_key_source = optional("GROQ_API_KEY")
        hindsight_api_key, hindsight_key_source = optional("HINDSIGHT_API_KEY")
        groq_model, _ = read("GROQ_MODEL", "openai/gpt-oss-120b")
        hindsight_url, _ = read("HINDSIGHT_API_URL", "https://api.hindsight.ai")
        database_path, _ = read("DATABASE_PATH", DEFAULT_DB_PATH)
        if database_path == ":memory:":
            resolved_database_path = database_path
        else:
            database_file = Path(database_path).expanduser()
            if not database_file.is_absolute():
                database_file = BACKEND_DIR / database_file
            resolved_database_path = str(database_file.resolve())
        return cls(
            app_name=read("APP_NAME", "NeverTwice")[0].strip(),
            app_version=read("APP_VERSION", "0.1.0")[0].strip(),
            app_env=read("APP_ENV", "development")[0].strip(),
            groq_api_key=groq_api_key,
            groq_key_source=groq_key_source,
            groq_model=groq_model.strip(),
            groq_timeout_seconds=_float(
                read("GROQ_TIMEOUT_SECONDS")[0], 30.0, "GROQ_TIMEOUT_SECONDS"
            ),
            groq_max_retries=_int(read("GROQ_MAX_RETRIES")[0], 2, "GROQ_MAX_RETRIES"),
            hindsight_api_url=hindsight_url.strip().rstrip("/"),
            hindsight_api_key=hindsight_api_key,
            hindsight_key_source=hindsight_key_source,
            hindsight_bank_id=read("HINDSIGHT_BANK_ID", "nevertwice-incidents")[0].strip(),
            hindsight_timeout_seconds=_float(
                read("HINDSIGHT_TIMEOUT_SECONDS")[0], 30.0, "HINDSIGHT_TIMEOUT_SECONDS"
            ),
            hindsight_max_attempts=_int(
                read("HINDSIGHT_MAX_ATTEMPTS")[0], 3, "HINDSIGHT_MAX_ATTEMPTS"
            ),
            database_path=resolved_database_path,
            cors_origins=origins,
            allow_mocks=_bool(read("ALLOW_MOCKS")[0], False),
        )
