from __future__ import annotations

import pytest

import app.config as config
from app.config import Settings


def test_settings_use_backend_env_file_with_explicit_process_precedence(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    monkeypatch.setattr(config, "BACKEND_DIR", tmp_path)
    (tmp_path / ".env").write_text(
        "GROQ_API_KEY=file-test-key\n"
        "GROQ_MODEL=model-from-file\n"
        "DATABASE_PATH=relative/data.db\n",
        encoding="utf-8",
    )
    monkeypatch.setenv("GROQ_API_KEY", "process-test-key")
    monkeypatch.delenv("GROQ_MODEL", raising=False)
    monkeypatch.delenv("DATABASE_PATH", raising=False)

    settings = Settings.from_env()

    assert settings.groq_api_key == "process-test-key"
    assert settings.groq_key_source == "process environment"
    assert settings.groq_model == "model-from-file"
    assert settings.database_path == str(tmp_path / "relative" / "data.db")


def test_blank_process_secret_falls_back_to_backend_env_file(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    monkeypatch.setattr(config, "BACKEND_DIR", tmp_path)
    (tmp_path / ".env").write_text("GROQ_API_KEY=file-test-key\n", encoding="utf-8")
    monkeypatch.setenv("GROQ_API_KEY", "  ")

    settings = Settings.from_env()

    assert settings.groq_api_key == "file-test-key"
    assert settings.groq_key_source == "backend/.env"


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("GROQ_TIMEOUT_SECONDS", "nan"),
        ("GROQ_MAX_RETRIES", "not-an-integer"),
        ("ALLOW_MOCKS", "sometimes"),
    ],
)
def test_invalid_environment_values_fail_explicitly(
    monkeypatch: pytest.MonkeyPatch, name: str, value: str
) -> None:
    monkeypatch.setenv(name, value)

    with pytest.raises(ValueError):
        Settings.from_env(load_env_file=False)


def test_invalid_provider_timeouts_fail_validation() -> None:
    with pytest.raises(ValueError, match="GROQ_TIMEOUT_SECONDS"):
        Settings(groq_timeout_seconds=0)

    with pytest.raises(ValueError, match="HINDSIGHT_TIMEOUT_SECONDS"):
        Settings(hindsight_timeout_seconds=-1)

    with pytest.raises(ValueError, match="GROQ_TIMEOUT_SECONDS"):
        Settings(groq_timeout_seconds=float("nan"))
