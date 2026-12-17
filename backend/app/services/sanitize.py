from __future__ import annotations

import re
from typing import Any

REDACTED = "[REDACTED]"
REDACTED_EMAIL = "[REDACTED_EMAIL]"

_SENSITIVE_KEY_NAMES = {
    "password",
    "passwd",
    "pwd",
    "secret",
    "token",
    "api_key",
    "apikey",
    "access_key",
    "secret_key",
    "client_secret",
    "private_key",
    "authorization",
    "auth",
    "credential",
    "credentials",
}

_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    # Private key blocks
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----", re.S), "[REDACTED_PRIVATE_KEY]"),
    # Authorization headers
    (re.compile(r"(?i)(authorization\s*[:=]\s*bearer\s+)[A-Za-z0-9._~+/=-]+"), r"\1[REDACTED]"),
    (re.compile(r"(?i)\b(bearer\s+)[A-Za-z0-9._~+/=-]{8,}"), r"\1[REDACTED]"),
    # key=value / key: value secrets
    (
        re.compile(
            r"(?i)\b(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?key|"
            r"client[_-]?secret|private[_-]?key|db_password|database_password)"
            r"(\s*[:=]\s*)([\"']?)([^\s\"',;]+)\3"
        ),
        r"\1\2[REDACTED]",
    ),
    # JSON style secrets
    (
        re.compile(
            r"(?i)(\"(?:password|passwd|secret|token|api[_-]?key|apiKey|access[_-]?key|"
            r"client[_-]?secret|private[_-]?key|authorization)\"\s*:\s*\")([^\"]+)(\")"
        ),
        r"\1[REDACTED]\3",
    ),
    # Credentials embedded in connection strings / URLs
    (re.compile(r"://([^/\s:@]+):([^/\s@]+)@"), r"://[REDACTED]@"),
    # Well-known token prefixes
    (re.compile(r"\bgsk_[A-Za-z0-9]{10,}\b"), "[REDACTED]"),
    (re.compile(r"\bsk-[A-Za-z0-9_-]{10,}\b"), "[REDACTED]"),
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b"), "[REDACTED]"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[REDACTED]"),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b"), "[REDACTED_JWT]"),
    # Email addresses
    (re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), REDACTED_EMAIL),
]


def redact_text(value: str) -> str:
    if not value:
        return value
    redacted = value
    for pattern, replacement in _PATTERNS:
        redacted = pattern.sub(replacement, redacted)
    return redacted


def _is_sensitive_key(key: str) -> bool:
    normalized = key.strip().lower().replace("-", "_")
    return normalized in _SENSITIVE_KEY_NAMES or any(
        normalized.endswith(f"_{name}") or normalized.startswith(f"{name}_")
        for name in _SENSITIVE_KEY_NAMES
        if name not in {"auth"}
    )


def redact_structure(value: Any) -> Any:
    if isinstance(value, str):
        return redact_text(value)
    if isinstance(value, list):
        return [redact_structure(item) for item in value]
    if isinstance(value, tuple):
        return [redact_structure(item) for item in value]
    if isinstance(value, dict):
        result: dict[Any, Any] = {}
        for key, item in value.items():
            if isinstance(key, str) and _is_sensitive_key(key):
                result[key] = REDACTED
            else:
                result[key] = redact_structure(item)
        return result
    return value
