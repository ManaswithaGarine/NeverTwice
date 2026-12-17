from __future__ import annotations

from typing import Any


class AppError(Exception):
    """Structured application error with a safe, client-facing message."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: Any = None,
        retryable: bool = False,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details
        self.retryable = retryable


class NotFoundError(AppError):
    def __init__(self, message: str, details: Any = None) -> None:
        super().__init__(404, "NOT_FOUND", message, details=details)


class HindsightError(AppError):
    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 502,
        details: Any = None,
        retryable: bool = True,
    ) -> None:
        super().__init__(status_code, code, message, details=details, retryable=retryable)


class LLMError(AppError):
    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 502,
        details: Any = None,
        retryable: bool = True,
    ) -> None:
        super().__init__(status_code, code, message, details=details, retryable=retryable)
