from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any, Callable

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.schemas import HistoricalExperience  # noqa: E402
from tests.fakes import FakeHindsightService, FakeLLMService  # noqa: E402


@pytest.fixture(scope="session")
def seed_experiences() -> list[HistoricalExperience]:
    raw = json.loads((BACKEND_DIR / "data" / "seed_incidents.json").read_text(encoding="utf-8"))
    return [HistoricalExperience.model_validate(item) for item in raw]


@pytest.fixture
def redis_experiences(seed_experiences: list[HistoricalExperience]) -> list[HistoricalExperience]:
    ids = {"syn-redis-eviction-001", "syn-redis-eviction-002", "syn-redis-eviction-003"}
    return [item for item in seed_experiences if item.incident_id in ids]


@pytest.fixture
def app_factory(
    tmp_path: Path,
) -> Callable[..., tuple[Any, Any, Any]]:
    counter = {"value": 0}

    def factory(
        *,
        experiences: list[HistoricalExperience] | None = None,
        hindsight: Any | None = None,
        llm: Any | None = None,
        settings_overrides: dict[str, Any] | None = None,
    ) -> tuple[Any, Any, Any]:
        counter["value"] += 1
        base: dict[str, Any] = {
            "app_env": "test",
            "allow_mocks": True,
            "database_path": str(tmp_path / f"test-{counter['value']}.db"),
            "hindsight_bank_id": "test-bank",
        }
        if settings_overrides:
            base.update(settings_overrides)
        settings = Settings(**base)
        hindsight_service = (
            hindsight if hindsight is not None else FakeHindsightService(experiences or [])
        )
        llm_service = llm if llm is not None else FakeLLMService()
        app = create_app(
            settings=settings,
            hindsight_service=hindsight_service,
            llm_service=llm_service,
        )
        return app, hindsight_service, llm_service

    return factory
