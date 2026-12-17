from __future__ import annotations

import json
from pathlib import Path

from app.schemas import GroundTruth, HistoricalExperience, IncidentCreate

BACKEND_DIR = Path(__file__).resolve().parent.parent


def test_seed_dataset_is_labeled_synthetic_and_covers_expected_scenarios() -> None:
    raw = json.loads((BACKEND_DIR / "data" / "seed_incidents.json").read_text(encoding="utf-8"))
    experiences = [HistoricalExperience.model_validate(item) for item in raw]
    assert len(experiences) == 18
    assert len({item.incident_id for item in experiences}) == 18
    assert all(item.synthetic is True for item in experiences)
    assert all(item.verified is True for item in experiences)
    assert all(item.source == "synthetic_seed" for item in experiences)
    services = {item.service for item in experiences}
    assert {
        "payments-cache",
        "checkout-api",
        "order-events",
        "billing-api",
        "api-gateway",
        "logging-pipeline",
        "inventory-api",
        "auth-api",
        "search-api",
    }.issubset(services)
    outcomes = {
        attempt.outcome.value
        for item in experiences
        for attempt in item.attempted_remediation
    }
    assert {"failed", "successful"}.issubset(outcomes)
    assert any(item.side_effects for item in experiences)
    assert any(item.prerequisites for item in experiences)


def test_eval_dataset_is_held_out_and_has_valid_ground_truth() -> None:
    seed_raw = json.loads((BACKEND_DIR / "data" / "seed_incidents.json").read_text(encoding="utf-8"))
    seed_ids = {item["incident_id"] for item in seed_raw}
    raw = json.loads((BACKEND_DIR / "data" / "eval_incidents.json").read_text(encoding="utf-8"))
    assert len(raw) == 7
    names: set[str] = set()
    for item in raw:
        assert item["name"] not in names
        names.add(item["name"])
        incident = IncidentCreate.model_validate(item["incident"])
        assert incident.title
        ground_truth = GroundTruth.model_validate(item["ground_truth"])
        assert ground_truth.expected_root_cause_keywords
        assert ground_truth.relevant_incident_ids
        assert set(ground_truth.relevant_incident_ids).issubset(seed_ids)
    sparse = next(item for item in raw if item["name"] == "heldout-sparse-auth-503")
    assert sparse["incident"]["logs"] == []
    assert sparse["incident"]["infrastructure_config"] == {}
    assert sparse["incident"]["software_versions"] == {}
