from __future__ import annotations

import re
from typing import Any, Iterable

from app.schemas import (
    DangerousAction,
    EvidenceSource,
    FeedbackRecord,
    FeedbackStatus,
    HistoricalExperience,
    IncidentCreate,
    IncidentRecord,
    RemediationAttempt,
    RetrievedExperience,
    RiskAssessment,
    RiskCategory,
    RiskFinding,
    RiskLevel,
    max_risk,
)

_CRITICAL_INFRA_KEYS = {
    "database_engine",
    "database_type",
    "cache_mode",
    "deployment_type",
    "cloud_provider",
    "orchestration",
    "cluster_mode",
    "storage_type",
    "architecture",
}

_SEVERE_SIDE_EFFECT_KEYWORDS = {
    "data loss",
    "data-loss",
    "corruption",
    "corrupt",
    "outage",
    "downtime",
    "dropped",
    "drop",
    "delete",
    "deleted",
    "purge",
    "purged",
    "flush",
    "flushed",
    "crash",
    "crashed",
    "crashloop",
    "unavailable",
    "evicted",
    "terminated",
}

_HIGH_IMPACT_ACTION_KEYWORDS = {
    "restart",
    "rollback",
    "roll back",
    "scale",
    "failover",
    "delete",
    "flush",
    "purge",
    "drop",
    "migrate",
    "deploy",
    "kill",
    "terminate",
    "increase",
    "decrease",
    "disable",
    "enable",
    "drain",
    "evict",
    "truncate",
}

_PREREQUISITE_STOPWORDS = {
    "a", "an", "the", "and", "or", "to", "of", "in", "on", "at", "for", "with",
    "by", "from", "is", "are", "was", "were", "be", "been", "this", "that", "it",
    "must", "should", "have", "has", "had", "before", "after", "when", "while",
    "enable", "enabled", "ensure", "ensured", "verify", "verified", "configure",
    "configured", "available", "present", "required", "require", "prerequisite",
    "prerequisites", "fix", "fixes", "apply", "applying", "change", "current",
    "environment", "existing", "check", "set", "setting", "properly", "first",
}
_PREREQUISITE_STOPWORDS |= {
    "a", "an", "the", "and", "or", "to", "of", "in", "on", "at", "for", "with",
    "by", "from", "is", "are", "was", "were", "be", "been", "this", "that", "it",
}

_RISK_POINTS = {
    RiskLevel.LOW: 5,
    RiskLevel.MEDIUM: 15,
    RiskLevel.HIGH: 30,
    RiskLevel.CRITICAL: 50,
}

_RISK_MIN_SCORE = {
    RiskLevel.LOW: 0,
    RiskLevel.MEDIUM: 25,
    RiskLevel.HIGH: 50,
    RiskLevel.CRITICAL: 75,
}


def _norm_value(value: str) -> str:
    return re.sub(r"\s+", " ", str(value).strip().lower())


def _major_version(value: str) -> str | None:
    match = re.search(r"(\d+)(?:\.(\d+))?", str(value))
    if not match:
        return None
    return match.group(1)


def _is_relevant_action(action: str, candidates: Iterable[str]) -> bool:
    from app.services.memory_utils import actions_match

    return any(actions_match(action, candidate) for candidate in candidates if candidate)


def _action_key(action: str) -> str:
    from app.services.memory_utils import tokenize

    return " ".join(tokenize(action))


def _cluster_actions(records: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    from app.services.memory_utils import actions_match

    clusters: list[list[dict[str, Any]]] = []
    for record in records:
        placed = False
        for cluster in clusters:
            representative = cluster[0]["action"]
            if actions_match(representative, record["action"]):
                cluster.append(record)
                placed = True
                break
        if not placed:
            clusters.append([record])
    return clusters


def _experience_success(experience: HistoricalExperience) -> bool:
    if any(a.outcome == FeedbackStatus.successful for a in experience.attempted_remediation):
        return True
    outcome = experience.remediation_outcome.lower()
    return any(word in outcome for word in ("resolved", "success", "fixed"))


def _experience_actions(experience: HistoricalExperience) -> list[str]:
    actions = [attempt.action for attempt in experience.attempted_remediation]
    if not actions and experience.verified_resolution:
        actions.append(experience.verified_resolution)
    return actions


def _side_effect_is_severe(side_effects: list[str]) -> bool:
    text = " ".join(side_effects).lower()
    return any(keyword in text for keyword in _SEVERE_SIDE_EFFECT_KEYWORDS)


def _prerequisite_evidenced(prerequisite: str, current_text: str) -> bool:
    normalized_prereq = _norm_value(prerequisite)
    if normalized_prereq and normalized_prereq in current_text:
        return True
    tokens = {
        token
        for token in re.findall(r"[a-z0-9_]+", normalized_prereq)
        if len(token) > 1 and token not in _PREREQUISITE_STOPWORDS
    }
    if not tokens:
        return False
    normalized_text = current_text.replace("-", " ").replace("_", " ")
    return all(token.replace("_", " ") in normalized_text for token in tokens)


def _context_differences(
    current: IncidentCreate | IncidentRecord, experience: HistoricalExperience
) -> list[str]:
    differences: list[str] = []
    if (
        current.environment
        and experience.environment
        and experience.environment.lower() != "unknown"
        and current.environment.strip().lower() != experience.environment.strip().lower()
    ):
        differences.append(
            f"environment: current={current.environment} vs historical={experience.environment}"
        )
    current_infra = {k.lower(): _norm_value(v) for k, v in current.infrastructure_config.items()}
    historical_infra = {
        k.lower(): _norm_value(v) for k, v in experience.infrastructure_config.items()
    }
    for key in sorted(set(current_infra) & set(historical_infra)):
        if current_infra[key] != historical_infra[key]:
            differences.append(
                f"infrastructure_config.{key}: current={current_infra[key]} vs historical={historical_infra[key]}"
            )
    current_versions = {k.lower(): _norm_value(v) for k, v in current.software_versions.items()}
    historical_versions = {
        k.lower(): _norm_value(v) for k, v in experience.software_versions.items()
    }
    for key in sorted(set(current_versions) & set(historical_versions)):
        if current_versions[key] != historical_versions[key]:
            differences.append(
                f"software_versions.{key}: current={current_versions[key]} vs historical={historical_versions[key]}"
            )
    return differences


def _normalize_experiences(
    experiences: Iterable[RetrievedExperience | HistoricalExperience],
) -> list[RetrievedExperience]:
    normalized: list[RetrievedExperience] = []
    for item in experiences:
        if isinstance(item, RetrievedExperience):
            normalized.append(item)
        elif isinstance(item, HistoricalExperience):
            normalized.append(RetrievedExperience(experience=item))
        else:
            raise TypeError("experiences must contain HistoricalExperience or RetrievedExperience")
    return normalized


def assess_risk(
    incident: IncidentCreate | IncidentRecord,
    experiences: Iterable[RetrievedExperience | HistoricalExperience] | None = None,
    proposed_actions: list[str] | None = None,
    prior_feedback: list[FeedbackRecord] | None = None,
) -> RiskAssessment:
    normalized_experiences = _normalize_experiences(experiences or [])
    proposed_actions = [a.strip() for a in (proposed_actions or []) if a and a.strip()]
    prior_feedback = prior_feedback or []

    findings: list[RiskFinding] = []
    dangerous_actions: list[DangerousAction] = []
    missing_evidence: list[str] = []

    current_text = _norm_value(
        " ".join(
            [
                incident.title,
                incident.service,
                " ".join(incident.error_symptoms),
                " ".join(incident.logs),
                incident.additional_context or "",
                " ".join(incident.tags),
                " ".join(f"{k} {v}" for k, v in incident.infrastructure_config.items()),
                " ".join(f"{k} {v}" for k, v in incident.software_versions.items()),
            ]
        )
    )

    def add_finding(
        rule_id: str,
        level: RiskLevel,
        category: RiskCategory,
        description: str,
        related_incident_ids: list[str] | None = None,
        evidence_source: EvidenceSource = EvidenceSource.historical_evidence,
        details: dict[str, Any] | None = None,
    ) -> None:
        findings.append(
            RiskFinding(
                rule_id=rule_id,
                level=level,
                category=category,
                description=description,
                related_incident_ids=sorted({i for i in (related_incident_ids or []) if i}),
                evidence_source=evidence_source,
                details=details or {},
            )
        )

    def add_dangerous(
        action: str,
        reason: str,
        level: RiskLevel,
        related_incident_ids: list[str] | None = None,
        evidence_source: EvidenceSource = EvidenceSource.historical_evidence,
        is_proposed: bool = False,
    ) -> None:
        from app.services.memory_utils import actions_match

        for existing in dangerous_actions:
            if actions_match(existing.action, action):
                existing.risk_level = max_risk(existing.risk_level, level)
                existing.is_proposed = existing.is_proposed or is_proposed
                existing.related_incident_ids = sorted(
                    set(existing.related_incident_ids) | set(related_incident_ids or [])
                )
                if reason not in existing.reason:
                    existing.reason = f"{existing.reason} {reason}".strip()
                return
        dangerous_actions.append(
            DangerousAction(
                action=action,
                reason=reason,
                risk_level=level,
                related_incident_ids=sorted({i for i in (related_incident_ids or []) if i}),
                evidence_source=evidence_source,
                is_proposed=is_proposed,
            )
        )

    # Rule 1: repeated failed remediation attempts.
    failed_records: list[dict[str, Any]] = []
    for retrieved in normalized_experiences:
        exp = retrieved.experience
        for attempt in exp.attempted_remediation:
            if attempt.outcome == FeedbackStatus.failed:
                failed_records.append(
                    {
                        "action": attempt.action,
                        "incident_id": exp.incident_id,
                        "side_effects": list(attempt.side_effects),
                        "notes": attempt.notes,
                        "outcome": attempt.outcome,
                    }
                )
    for feedback in prior_feedback:
        if feedback.status == FeedbackStatus.failed:
            failed_records.append(
                {
                    "action": feedback.attempted_action,
                    "incident_id": feedback.incident_id,
                    "side_effects": list(feedback.side_effects),
                    "notes": feedback.actual_outcome,
                    "outcome": feedback.status,
                }
            )
    for cluster in _cluster_actions(failed_records):
        action = cluster[0]["action"]
        incident_ids = sorted({r["incident_id"] for r in cluster if r["incident_id"]})
        proposed_match = _is_relevant_action(action, proposed_actions)
        count = len(cluster)
        if count >= 2 and proposed_match:
            level = RiskLevel.CRITICAL
        elif count >= 2 or proposed_match:
            level = RiskLevel.HIGH
        else:
            level = RiskLevel.MEDIUM
        description = (
            f"Remediation action '{action}' failed in {count} historical record(s)"
            + (f" ({', '.join(incident_ids)})." if incident_ids else ".")
            + (" This action is among the proposed actions and should not be repeated blindly." if proposed_match else "")
        )
        add_finding(
            rule_id="repeated_failed_remediation",
            level=level,
            category=RiskCategory.repeated_failed_remediation,
            description=description,
            related_incident_ids=incident_ids,
            details={
                "action": action,
                "failure_count": count,
                "proposed_match": proposed_match,
                "failed_incident_ids": incident_ids,
            },
        )
        add_dangerous(
            action,
            description,
            level,
            incident_ids,
            EvidenceSource.historical_evidence,
            proposed_match,
        )

    # Rule 2: conflicting historical outcomes for the same action.
    outcome_records: list[dict[str, Any]] = []
    for retrieved in normalized_experiences:
        exp = retrieved.experience
        for attempt in exp.attempted_remediation:
            if attempt.outcome == FeedbackStatus.not_attempted:
                continue
            outcome_records.append(
                {
                    "action": attempt.action,
                    "incident_id": exp.incident_id,
                    "outcome": attempt.outcome,
                    "side_effects": list(attempt.side_effects),
                    "experience": exp,
                }
            )
    for feedback in prior_feedback:
        if feedback.status == FeedbackStatus.not_attempted:
            continue
        outcome_records.append(
            {
                "action": feedback.attempted_action,
                "incident_id": feedback.incident_id,
                "outcome": feedback.status,
                "side_effects": list(feedback.side_effects),
                "experience": None,
            }
        )
    for cluster in _cluster_actions(outcome_records):
        success_ids = sorted(
            {
                r["incident_id"]
                for r in cluster
                if r["outcome"] == FeedbackStatus.successful and r["incident_id"]
            }
        )
        failed_ids = sorted(
            {
                r["incident_id"]
                for r in cluster
                if r["outcome"] in {FeedbackStatus.failed, FeedbackStatus.partially_successful}
                and r["incident_id"]
            }
        )
        if not success_ids or not failed_ids:
            continue
        if set(success_ids) == set(failed_ids) and len(success_ids) == 1:
            # Same incident produced both outcomes; still contradictory evidence but flag differently.
            pass
        elif len(set(success_ids) | set(failed_ids)) < 2:
            continue
        action = cluster[0]["action"]
        proposed_match = _is_relevant_action(action, proposed_actions)
        differences: list[str] = []
        success_experiences = [
            r["experience"]
            for r in cluster
            if r["outcome"] == FeedbackStatus.successful and r["experience"] is not None
        ]
        failed_experiences = [
            r["experience"]
            for r in cluster
            if r["outcome"] in {FeedbackStatus.failed, FeedbackStatus.partially_successful}
            and r["experience"] is not None
        ]
        for success_exp in success_experiences:
            for failed_exp in failed_experiences:
                differences.extend(
                    d for d in _context_differences(incident, success_exp) if d not in differences
                )
                for key in sorted(
                    set(success_exp.infrastructure_config) & set(failed_exp.infrastructure_config)
                ):
                    left = _norm_value(success_exp.infrastructure_config[key])
                    right = _norm_value(failed_exp.infrastructure_config[key])
                    if left != right:
                        note = (
                            f"historical infrastructure_config.{key}: "
                            f"{success_exp.incident_id}={left} vs {failed_exp.incident_id}={right}"
                        )
                        if note not in differences:
                            differences.append(note)
                for key in sorted(
                    set(success_exp.software_versions) & set(failed_exp.software_versions)
                ):
                    left = _norm_value(success_exp.software_versions[key])
                    right = _norm_value(failed_exp.software_versions[key])
                    if left != right:
                        note = (
                            f"historical software_versions.{key}: "
                            f"{success_exp.incident_id}={left} vs {failed_exp.incident_id}={right}"
                        )
                        if note not in differences:
                            differences.append(note)
        level = RiskLevel.HIGH
        description = (
            f"Conflicting historical outcomes for action '{action}': successful in "
            f"{', '.join(success_ids)} but failed or partially failed in {', '.join(failed_ids)}. "
            "Outcome appears environment-dependent; verify the current context matches the successful case."
        )
        add_finding(
            rule_id="conflicting_outcomes",
            level=level,
            category=RiskCategory.conflicting_outcomes,
            description=description,
            related_incident_ids=sorted(set(success_ids) | set(failed_ids)),
            details={
                "action": action,
                "success_incident_ids": success_ids,
                "failed_incident_ids": failed_ids,
                "context_differences": differences,
                "proposed_match": proposed_match,
            },
        )
        add_dangerous(
            action,
            description,
            RiskLevel.CRITICAL if proposed_match else RiskLevel.HIGH,
            sorted(set(success_ids) | set(failed_ids)),
            EvidenceSource.historical_evidence,
            proposed_match,
        )

    # Rule 3: infrastructure and environment mismatches for historically successful fixes.
    for retrieved in normalized_experiences:
        exp = retrieved.experience
        if not _experience_success(exp):
            continue
        action_candidates = _experience_actions(exp)
        proposed_for_exp = [
            p for p in proposed_actions if _is_relevant_action(p, action_candidates)
        ]
        current_infra = {
            k.lower(): _norm_value(v) for k, v in incident.infrastructure_config.items()
        }
        historical_infra = {
            k.lower(): _norm_value(v) for k, v in exp.infrastructure_config.items()
        }
        mismatches: dict[str, dict[str, str]] = {}
        for key in sorted(set(current_infra) & set(historical_infra)):
            if current_infra[key] != historical_infra[key]:
                mismatches[key] = {"current": current_infra[key], "historical": historical_infra[key]}
        env_mismatch = (
            bool(exp.environment)
            and exp.environment.lower() != "unknown"
            and incident.environment.strip().lower() != exp.environment.strip().lower()
        )
        if mismatches or env_mismatch:
            critical_mismatch = any(key in _CRITICAL_INFRA_KEYS for key in mismatches)
            level = RiskLevel.HIGH if (critical_mismatch or env_mismatch) else RiskLevel.MEDIUM
            if proposed_for_exp and level == RiskLevel.HIGH:
                level = RiskLevel.HIGH
            parts = []
            if env_mismatch:
                parts.append(
                    f"environment differs (current={incident.environment}, historical={exp.environment})"
                )
            if mismatches:
                parts.append(
                    "infrastructure differs for "
                    + ", ".join(
                        f"{key} (current={vals['current']}, historical={vals['historical']})"
                        for key, vals in sorted(mismatches.items())
                    )
                )
            description = (
                f"Historical successful fix for {exp.incident_id} may not apply: " + "; ".join(parts) + "."
            )
            add_finding(
                rule_id="infrastructure_mismatch",
                level=level,
                category=RiskCategory.infrastructure_mismatch,
                description=description,
                related_incident_ids=[exp.incident_id],
                details={
                    "incident_id": exp.incident_id,
                    "mismatched_infrastructure": mismatches,
                    "environment_current": incident.environment,
                    "environment_historical": exp.environment,
                    "historical_actions": action_candidates,
                    "proposed_actions_match": bool(proposed_for_exp),
                },
            )
            if proposed_for_exp and level == RiskLevel.HIGH:
                add_dangerous(
                    proposed_for_exp[0],
                    description,
                    RiskLevel.HIGH,
                    [exp.incident_id],
                    EvidenceSource.historical_evidence,
                    True,
                )

        # Version mismatches.
        current_versions = {k.lower(): _norm_value(v) for k, v in incident.software_versions.items()}
        historical_versions = {k.lower(): _norm_value(v) for k, v in exp.software_versions.items()}
        version_mismatches: dict[str, dict[str, str]] = {}
        for key in sorted(set(current_versions) & set(historical_versions)):
            if current_versions[key] != historical_versions[key]:
                version_mismatches[key] = {
                    "current": current_versions[key],
                    "historical": historical_versions[key],
                }
        if version_mismatches:
            major_mismatch = any(
                _major_version(vals["current"]) != _major_version(vals["historical"])
                for vals in version_mismatches.values()
            )
            level = RiskLevel.HIGH if major_mismatch else RiskLevel.MEDIUM
            description = (
                f"Software version mismatch with historical successful fix {exp.incident_id}: "
                + ", ".join(
                    f"{key} (current={vals['current']}, historical={vals['historical']})"
                    for key, vals in sorted(version_mismatches.items())
                )
                + "."
            )
            add_finding(
                rule_id="version_mismatch",
                level=level,
                category=RiskCategory.version_mismatch,
                description=description,
                related_incident_ids=[exp.incident_id],
                details={
                    "incident_id": exp.incident_id,
                    "mismatched_versions": version_mismatches,
                    "major_version_mismatch": major_mismatch,
                    "historical_actions": action_candidates,
                    "proposed_actions_match": bool(proposed_for_exp),
                },
            )
            if proposed_for_exp and major_mismatch:
                add_dangerous(
                    proposed_for_exp[0],
                    description,
                    RiskLevel.HIGH,
                    [exp.incident_id],
                    EvidenceSource.historical_evidence,
                    True,
                )

    # Rule 4: previously observed remediation side effects.
    side_effect_seen: set[tuple[str, str]] = set()
    for retrieved in normalized_experiences:
        exp = retrieved.experience
        for attempt in exp.attempted_remediation:
            if not attempt.side_effects:
                continue
            key = (exp.incident_id, attempt.action)
            if key in side_effect_seen:
                continue
            side_effect_seen.add(key)
            severe = _side_effect_is_severe(attempt.side_effects)
            proposed_match = _is_relevant_action(attempt.action, proposed_actions)
            level = RiskLevel.HIGH if (severe or proposed_match) else RiskLevel.MEDIUM
            if severe and proposed_match:
                level = RiskLevel.HIGH
            description = (
                f"Historical action '{attempt.action}' in {exp.incident_id} caused side effects: "
                + "; ".join(attempt.side_effects)
                + "."
            )
            add_finding(
                rule_id="observed_side_effect",
                level=level,
                category=RiskCategory.observed_side_effect,
                description=description,
                related_incident_ids=[exp.incident_id],
                details={
                    "incident_id": exp.incident_id,
                    "action": attempt.action,
                    "side_effects": attempt.side_effects,
                    "severe": severe,
                    "proposed_match": proposed_match,
                },
            )
            add_dangerous(
                attempt.action,
                description,
                RiskLevel.CRITICAL if (severe and proposed_match) else level,
                [exp.incident_id],
                EvidenceSource.historical_evidence,
                proposed_match,
            )
        if exp.side_effects:
            attempt_actions = [a.action for a in exp.attempted_remediation if a.side_effects]
            fallback_action = (
                exp.verified_resolution
                or (exp.attempted_remediation[0].action if exp.attempted_remediation else "")
            )
            if fallback_action and not any(actions_match_safe(fallback_action, a) for a in attempt_actions):
                severe = _side_effect_is_severe(exp.side_effects)
                proposed_match = _is_relevant_action(fallback_action, proposed_actions)
                description = (
                    f"Side effects observed in {exp.incident_id}: " + "; ".join(exp.side_effects) + "."
                )
                add_finding(
                    rule_id="observed_side_effect",
                    level=RiskLevel.HIGH if (severe or proposed_match) else RiskLevel.MEDIUM,
                    category=RiskCategory.observed_side_effect,
                    description=description,
                    related_incident_ids=[exp.incident_id],
                    details={
                        "incident_id": exp.incident_id,
                        "action": fallback_action,
                        "side_effects": exp.side_effects,
                        "severe": severe,
                        "proposed_match": proposed_match,
                    },
                )
                add_dangerous(
                    fallback_action,
                    description,
                    RiskLevel.CRITICAL if (severe and proposed_match) else (RiskLevel.HIGH if (severe or proposed_match) else RiskLevel.MEDIUM),
                    [exp.incident_id],
                    EvidenceSource.historical_evidence,
                    proposed_match,
                )
    for feedback in prior_feedback:
        if not feedback.side_effects:
            continue
        severe = _side_effect_is_severe(feedback.side_effects)
        proposed_match = _is_relevant_action(feedback.attempted_action, proposed_actions)
        description = (
            f"Side effects observed for '{feedback.attempted_action}' in feedback for {feedback.incident_id}: "
            + "; ".join(feedback.side_effects)
            + "."
        )
        add_finding(
            rule_id="observed_side_effect",
            level=RiskLevel.HIGH if (severe or proposed_match) else RiskLevel.MEDIUM,
            category=RiskCategory.observed_side_effect,
            description=description,
            related_incident_ids=[feedback.incident_id],
            details={
                "action": feedback.attempted_action,
                "side_effects": feedback.side_effects,
                "severe": severe,
                "proposed_match": proposed_match,
            },
        )
        add_dangerous(
            feedback.attempted_action,
            description,
            RiskLevel.HIGH if (severe or proposed_match) else RiskLevel.MEDIUM,
            [feedback.incident_id],
            EvidenceSource.historical_evidence,
            proposed_match,
        )

    # Rule 5: missing prerequisites for historical fixes.
    for retrieved in normalized_experiences:
        exp = retrieved.experience
        successful_actions = [
            attempt.action
            for attempt in exp.attempted_remediation
            if attempt.outcome == FeedbackStatus.successful
        ]
        experience_fix_actions = successful_actions or (
            [exp.verified_resolution] if exp.verified_resolution else _experience_actions(exp)
        )
        prerequisite_records: list[tuple[str, list[str]]] = [
            (prereq, experience_fix_actions) for prereq in exp.prerequisites
        ]
        for attempt in exp.attempted_remediation:
            for prereq in attempt.prerequisites:
                prerequisite_records.append((prereq, [attempt.action]))
        seen_prereqs: set[str] = set()
        for prereq, action_candidates in prerequisite_records:
            normalized_prereq = _norm_value(prereq)
            if not normalized_prereq or normalized_prereq in seen_prereqs:
                continue
            seen_prereqs.add(normalized_prereq)
            if _prerequisite_evidenced(prereq, current_text):
                continue
            matching_proposed = [
                p for p in proposed_actions if _is_relevant_action(p, action_candidates)
            ]
            proposed_match = bool(matching_proposed)
            level = RiskLevel.HIGH if proposed_match else RiskLevel.MEDIUM
            description = (
                f"Prerequisite '{prereq}' for historical fix from {exp.incident_id} is not evidenced "
                "in the current incident context. Verify it before applying the historical fix."
            )
            add_finding(
                rule_id="missing_prerequisite",
                level=level,
                category=RiskCategory.missing_prerequisite,
                description=description,
                related_incident_ids=[exp.incident_id],
                details={
                    "incident_id": exp.incident_id,
                    "prerequisite": prereq,
                    "historical_actions": action_candidates,
                    "proposed_match": proposed_match,
                },
            )
            if matching_proposed:
                add_dangerous(
                    matching_proposed[0],
                    description,
                    RiskLevel.HIGH,
                    [exp.incident_id],
                    EvidenceSource.historical_evidence,
                    True,
                )

    # Rule 6: insufficient evidence for high-impact actions.
    if not incident.logs:
        missing_evidence.append("Relevant logs were not provided.")
    if len(incident.error_symptoms) == 1 and len(incident.error_symptoms[0]) < 40:
        missing_evidence.append(
            "Error symptoms are sparse; provide exact error messages, timestamps, and frequency."
        )
    if not incident.infrastructure_config:
        missing_evidence.append("Infrastructure configuration is missing.")
    if not incident.software_versions:
        missing_evidence.append("Software versions are missing.")
    if not normalized_experiences:
        missing_evidence.append(
            "No relevant historical experiences were retrieved from Hindsight; analysis relies on current evidence only."
        )
    if missing_evidence:
        high_impact_proposed = any(
            any(keyword in action.lower() for keyword in _HIGH_IMPACT_ACTION_KEYWORDS)
            for action in proposed_actions
        )
        if proposed_actions and high_impact_proposed and (
            not incident.logs or not incident.infrastructure_config or not incident.software_versions
        ):
            level = RiskLevel.HIGH
        elif proposed_actions:
            level = RiskLevel.MEDIUM
        elif len(missing_evidence) >= 3:
            level = RiskLevel.MEDIUM
        else:
            level = RiskLevel.LOW
        add_finding(
            rule_id="insufficient_evidence",
            level=level,
            category=RiskCategory.insufficient_evidence,
            description=(
                "Evidence is insufficient for safe high-impact action selection: "
                + " ".join(missing_evidence)
            ),
            related_incident_ids=[],
            evidence_source=EvidenceSource.current_observation,
            details={
                "missing_evidence": list(missing_evidence),
                "proposed_actions": proposed_actions,
            },
        )

    if not findings:
        overall = RiskLevel.LOW
    else:
        overall = RiskLevel.LOW
        for finding in findings:
            overall = max_risk(overall, finding.level)
        for dangerous in dangerous_actions:
            if dangerous.is_proposed:
                overall = max_risk(overall, dangerous.risk_level)
        high_count = sum(1 for finding in findings if finding.level == RiskLevel.HIGH)
        if overall == RiskLevel.HIGH and high_count >= 2:
            overall = RiskLevel.CRITICAL

    score = sum(_RISK_POINTS[f.level] for f in findings)
    score = max(score, _RISK_MIN_SCORE[overall])
    score = min(score, 100)
    if overall == RiskLevel.LOW and not findings:
        score = 0

    return RiskAssessment(
        level=overall,
        score=score,
        findings=findings,
        dangerous_actions=dangerous_actions,
        missing_evidence=missing_evidence,
    )


def actions_match_safe(left: str, right: str) -> bool:
    from app.services.memory_utils import actions_match

    return actions_match(left, right)
