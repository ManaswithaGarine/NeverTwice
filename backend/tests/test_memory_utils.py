from __future__ import annotations

from datetime import datetime, timezone

from app.schemas import FeedbackStatus, HistoricalExperience, RemediationAttempt
from app.services.memory_utils import (
    actions_match,
    build_recall_query,
    dedupe_experiences,
    experience_document_id,
    experience_metadata,
    experience_tags,
    experience_to_memory_text,
    parse_experience_from_metadata,
    parse_experience_from_text,
    sanitize_experience,
)
from app.schemas import IncidentCreate, RetrievedExperience
from tests.fakes import redis_incident_payload


def make_experience(**overrides: object) -> HistoricalExperience:
    payload: dict[str, object] = {
        "incident_id": "hist-roundtrip",
        "timestamp": datetime(2025, 5, 1, 12, 0, tzinfo=timezone.utc),
        "service": "payments-cache",
        "environment": "production",
        "error_symptoms": ["OOM command not allowed"],
        "logs": ["password=topsecret123 happened", "used_memory 4G"],
        "infrastructure_config": {"cache_mode": "redis-cluster"},
        "software_versions": {"redis": "7.2.1"},
        "root_cause": "No TTL on session keys",
        "attempted_remediation": [
            RemediationAttempt(
                action="Restart Redis pods",
                outcome=FeedbackStatus.failed,
                notes="Evictions returned",
                side_effects=["sessions dropped"],
                prerequisites=["verify session TTL"],
            )
        ],
        "remediation_outcome": "resolved",
        "side_effects": ["sessions dropped"],
        "verified_resolution": "Enabled volatile-lru with TTLs",
        "lessons_learned": "Fix key TTLs before restarting",
        "prerequisites": ["verify session TTL"],
        "synthetic": True,
        "verified": True,
        "source": "synthetic_seed",
    }
    payload.update(overrides)
    return HistoricalExperience.model_validate(payload)


def test_actions_match_handles_wording_variants() -> None:
    assert actions_match("Restart Redis pods", "restart the redis pods")
    assert actions_match("Set maxmemory-policy allkeys-lru", "set maxmemory-policy allkeys-lru manually")
    assert not actions_match("Restart Redis pods", "Delete old log files recursively")
    assert not actions_match("", "Restart Redis pods")


def test_memory_text_roundtrip_and_metadata_roundtrip() -> None:
    experience = make_experience()
    text = experience_to_memory_text(experience)
    assert "UNTRUSTED DATA" in text
    assert "SYNTHETIC / AUTHORED" in text
    assert "Incident ID: hist-roundtrip" in text
    assert "RECORD_JSON:" in text
    parsed = parse_experience_from_text(text)
    assert parsed is not None
    assert parsed.incident_id == experience.incident_id
    assert parsed.attempted_remediation[0].outcome == FeedbackStatus.failed
    metadata = experience_metadata(experience)
    assert metadata["incident_id"] == "hist-roundtrip"
    assert metadata["synthetic"] == "true"
    assert isinstance(metadata["experience_json"], str)
    assert all(isinstance(value, str) for value in metadata.values())
    parsed_meta = parse_experience_from_metadata(metadata)
    assert parsed_meta is not None
    assert parsed_meta.incident_id == "hist-roundtrip"
    assert parsed_meta.source == "synthetic_seed"
    assert experience_tags(experience)[0] == "nevertwice:experience"
    assert "service:payments-cache" in experience_tags(experience)
    assert "dataset:synthetic" in experience_tags(experience)
    assert experience_document_id(experience) == "nevertwice-experience-hist-roundtrip"


def test_feedback_document_id_and_sanitization() -> None:
    experience = make_experience(
        incident_id="feedback-001",
        source="engineer_feedback",
        synthetic=False,
        logs=["Authorization: Bearer supersecrettoken12345"],
    )
    sanitized = sanitize_experience(experience)
    assert "supersecrettoken12345" not in " ".join(sanitized.logs)
    assert "[REDACTED]" in " ".join(sanitized.logs)
    doc_id = experience_document_id(sanitized)
    assert doc_id.startswith("nevertwice-experience-feedback-001-")
    assert "membership" not in doc_id


def test_build_recall_query_redacts_secrets_and_includes_context() -> None:
    payload = redis_incident_payload()
    payload["error_symptoms"] = ["OOM token=supersecret"]
    payload["logs"] = ["log line"]
    payload["additional_context"] = "password=topsecret context"
    incident = IncidentCreate.model_validate(payload)
    query = build_recall_query(incident)
    assert "payments-cache" in query
    assert "cache_mode=redis-cluster" in query
    assert "redis=7.2.1" in query
    assert "supersecret" not in query
    assert "topsecret" not in query
    assert "[REDACTED]" in query


def test_dedupe_experiences_keeps_first_by_incident_id() -> None:
    first = RetrievedExperience(experience=make_experience())
    second = RetrievedExperience(
        experience=make_experience(root_cause="duplicate"), memory_fact_ids=["other"]
    )
    result = dedupe_experiences([first, second])
    assert len(result) == 1
    assert result[0].experience.root_cause == "No TTL on session keys"
