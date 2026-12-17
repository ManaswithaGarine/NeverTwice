from __future__ import annotations

from typing import Any

from app.schemas import (
    FeedbackStatus,
    HistoricalExperience,
    IncidentCreate,
    RemediationAttempt,
    RiskCategory,
    RiskLevel,
)
from app.services.risk_engine import assess_risk


def make_incident(**overrides: Any) -> IncidentCreate:
    payload: dict[str, Any] = {
        "title": "Redis OOM on payments-cache",
        "service": "payments-cache",
        "environment": "production",
        "error_symptoms": [
            "OOM command not allowed when used memory > 'maxmemory'",
            "Redis writes failing during peak checkout traffic",
        ],
        "logs": [
            "ERR OOM command not allowed when used memory > maxmemory",
            "used_memory_human: 3.72G maxmemory_human: 4.00G",
        ],
        "infrastructure_config": {
            "cache_mode": "redis-cluster",
            "cluster_mode": "clustered",
            "deployment_type": "self-managed",
        },
        "software_versions": {"redis": "7.2.1"},
        "additional_context": "Session keys use prefix sess: and lack TTLs.",
    }
    payload.update(overrides)
    return IncidentCreate.model_validate(payload)


def make_experience(
    incident_id: str,
    attempts: list[RemediationAttempt],
    **overrides: Any,
) -> HistoricalExperience:
    payload: dict[str, Any] = {
        "incident_id": incident_id,
        "service": "payments-cache",
        "environment": "production",
        "error_symptoms": ["OOM command not allowed when used memory > maxmemory"],
        "logs": ["used_memory close to maxmemory"],
        "infrastructure_config": {
            "cache_mode": "redis-cluster",
            "cluster_mode": "clustered",
            "deployment_type": "self-managed",
        },
        "software_versions": {"redis": "7.2.1"},
        "root_cause": "Session keys had no TTL and filled Redis.",
        "attempted_remediation": attempts,
        "remediation_outcome": "resolved",
        "side_effects": [],
        "verified_resolution": "Set volatile-lru and TTLs.",
        "lessons_learned": "Check key TTLs before remediation.",
        "prerequisites": [],
        "synthetic": True,
        "verified": True,
        "source": "synthetic_seed",
    }
    payload.update(overrides)
    return HistoricalExperience.model_validate(payload)


def categories(assessment: Any) -> set[RiskCategory]:
    return {finding.category for finding in assessment.findings}


def test_repeated_failed_action_when_proposed_is_critical() -> None:
    attempts = [
        RemediationAttempt(action="Restart Redis pods", outcome=FeedbackStatus.failed, notes="OOM returned")
    ]
    experiences = [
        make_experience("hist-1", attempts),
        make_experience("hist-2", attempts),
    ]
    assessment = assess_risk(
        make_incident(), experiences, proposed_actions=["Restart Redis pods"]
    )
    finding = next(
        f for f in assessment.findings if f.category == RiskCategory.repeated_failed_remediation
    )
    assert finding.level == RiskLevel.CRITICAL
    assert finding.details["failure_count"] == 2
    assert finding.details["proposed_match"] is True
    assert finding.related_incident_ids == ["hist-1", "hist-2"]
    dangerous = next(a for a in assessment.dangerous_actions if "Restart Redis pods" in a.action)
    assert dangerous.is_proposed is True
    assert dangerous.risk_level == RiskLevel.CRITICAL
    assert assessment.level == RiskLevel.CRITICAL


def test_conflicting_outcomes_for_same_action_are_flagged_with_context_differences() -> None:
    successful = make_experience(
        "hist-success",
        [RemediationAttempt(action="Set maxmemory-policy allkeys-lru", outcome=FeedbackStatus.successful)],
        environment="production",
        infrastructure_config={
            "cache_mode": "standalone",
            "cluster_mode": "standalone",
            "deployment_type": "self-managed",
        },
        software_versions={"redis": "7.0.15"},
    )
    failed = make_experience(
        "hist-failed",
        [
            RemediationAttempt(
                action="Set maxmemory-policy allkeys-lru",
                outcome=FeedbackStatus.failed,
                side_effects=["active sessions evicted"],
            )
        ],
    )
    assessment = assess_risk(
        make_incident(),
        [successful, failed],
        proposed_actions=["Set maxmemory-policy allkeys-lru"],
    )
    conflict = next(
        f for f in assessment.findings if f.category == RiskCategory.conflicting_outcomes
    )
    assert conflict.details["success_incident_ids"] == ["hist-success"]
    assert conflict.details["failed_incident_ids"] == ["hist-failed"]
    assert conflict.related_incident_ids == ["hist-failed", "hist-success"]
    differences = " ".join(conflict.details["context_differences"])
    assert "cache_mode" in differences
    assert "redis" in differences
    assert conflict.details["proposed_match"] is True
    dangerous = next(
        a for a in assessment.dangerous_actions if "allkeys-lru" in a.action
    )
    assert dangerous.is_proposed is True
    assert dangerous.risk_level == RiskLevel.CRITICAL


def test_infrastructure_environment_and_version_mismatch() -> None:
    historical = make_experience(
        "hist-old",
        [RemediationAttempt(action="Set maxmemory-policy allkeys-lru", outcome=FeedbackStatus.successful)],
        environment="production",
        infrastructure_config={
            "cache_mode": "standalone",
            "cluster_mode": "standalone",
            "deployment_type": "self-managed",
        },
        software_versions={"redis": "6.2.14"},
    )
    incident = make_incident(
        environment="staging",
        infrastructure_config={
            "cache_mode": "redis-cluster",
            "cluster_mode": "clustered",
            "deployment_type": "self-managed",
        },
        software_versions={"redis": "7.2.1"},
    )
    assessment = assess_risk(
        incident, [historical], proposed_actions=["Set maxmemory-policy allkeys-lru"]
    )
    infra = next(f for f in assessment.findings if f.category == RiskCategory.infrastructure_mismatch)
    version = next(f for f in assessment.findings if f.category == RiskCategory.version_mismatch)
    assert infra.level == RiskLevel.HIGH
    assert "environment" in infra.description
    assert "cache_mode" in infra.description
    assert version.level == RiskLevel.HIGH
    assert version.details["major_version_mismatch"] is True
    assert infra.related_incident_ids == ["hist-old"]
    assert version.related_incident_ids == ["hist-old"]


def test_observed_side_effects_and_missing_prerequisites_are_dangerous() -> None:
    deleted = RemediationAttempt(
        action="Delete old log files recursively",
        outcome=FeedbackStatus.failed,
        notes="Audit logs were deleted.",
        side_effects=["deleted audit logs required for compliance", "data loss"],
    )
    rotate = RemediationAttempt(
        action="Configure logrotate compression",
        outcome=FeedbackStatus.successful,
        prerequisites=["object storage bucket retention policy configured"],
    )
    historical = make_experience(
        "hist-logs",
        [deleted, rotate],
        service="logging-pipeline",
        infrastructure_config={"deployment_type": "vm", "storage_type": "local-ssd"},
        software_versions={"logstash": "8.11.0"},
        prerequisites=["object storage bucket retention policy configured"],
    )
    incident = make_incident(
        title="logging-pipeline disk full",
        service="logging-pipeline",
        error_symptoms=[
            "No space left on device on /var/log",
            "Log shipper stopped and audit events dropped",
        ],
        logs=["write error: no space left on device", "/dev/sdb1 100% used"],
        infrastructure_config={"deployment_type": "vm", "storage_type": "local-ssd"},
        software_versions={"logstash": "8.11.0"},
        additional_context="Audit retention is required for compliance.",
    )
    assessment = assess_risk(
        incident,
        [historical],
        proposed_actions=[
            "Delete old log files recursively",
            "Configure logrotate compression",
        ],
    )
    assert RiskCategory.observed_side_effect in categories(assessment)
    assert RiskCategory.missing_prerequisite in categories(assessment)
    side_effect = next(
        f for f in assessment.findings if f.category == RiskCategory.observed_side_effect
    )
    assert side_effect.level == RiskLevel.HIGH
    missing = next(
        f for f in assessment.findings if f.category == RiskCategory.missing_prerequisite
    )
    assert missing.level == RiskLevel.HIGH
    assert "object storage bucket retention policy configured" in missing.description
    dangerous_delete = next(
        a for a in assessment.dangerous_actions if "Delete old log files" in a.action
    )
    assert dangerous_delete.is_proposed is True
    assert dangerous_delete.risk_level == RiskLevel.CRITICAL
    dangerous_rotate = next(
        a for a in assessment.dangerous_actions if "logrotate" in a.action
    )
    assert dangerous_rotate.is_proposed is True


def test_insufficient_evidence_with_high_impact_action_is_high_risk() -> None:
    incident = IncidentCreate(
        title="Intermittent 503 on auth-api",
        service="auth-api",
        environment="production",
        error_symptoms=["Intermittent 503"],
        logs=[],
        infrastructure_config={},
        software_versions={},
    )
    assessment = assess_risk(
        incident, [], proposed_actions=["Restart production database"]
    )
    assert RiskCategory.insufficient_evidence in categories(assessment)
    finding = next(
        f for f in assessment.findings if f.category == RiskCategory.insufficient_evidence
    )
    assert finding.level == RiskLevel.HIGH
    assert "Relevant logs were not provided." in assessment.missing_evidence
    assert "Infrastructure configuration is missing." in assessment.missing_evidence
    assert "Software versions are missing." in assessment.missing_evidence
    assert any("No relevant historical experiences" in item for item in assessment.missing_evidence)
    assert assessment.level == RiskLevel.HIGH


def test_complete_evidence_without_hazards_is_low_risk() -> None:
    historical = make_experience(
        "hist-safe",
        [
            RemediationAttempt(
                action="Set maxmemory-policy volatile-lru",
                outcome=FeedbackStatus.successful,
                prerequisites=[],
            )
        ],
        root_cause="Noeviction policy with TTL enforcement missing.",
    )
    assessment = assess_risk(
        make_incident(), [historical], proposed_actions=["Set maxmemory-policy volatile-lru"]
    )
    assert assessment.findings == []
    assert assessment.dangerous_actions == []
    assert assessment.level == RiskLevel.LOW
    assert assessment.score == 0
    assert assessment.missing_evidence == []
