from __future__ import annotations

from app.services.sanitize import REDACTED, redact_structure, redact_text


def test_redact_text_removes_common_secret_patterns() -> None:
    text = (
        "password=super-secret-password token: abc123456 "
        "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature "
        "postgres://admin:db-password@db.internal:5432/app "
        "key gsk_abcdefghijklmnopqrstuvwxyz123456 user alice@example.com"
    )
    redacted = redact_text(text)
    for secret in (
        "super-secret-password",
        "abc123456",
        "eyJhbGciOiJIUzI1NiJ9",
        "db-password",
        "gsk_abcdefghijklmnopqrstuvwxyz123456",
        "alice@example.com",
    ):
        assert secret not in redacted
    assert "[REDACTED]" in redacted
    assert "[REDACTED_EMAIL]" in redacted


def test_redact_structure_handles_nested_sensitive_keys() -> None:
    payload = {
        "service": "payments-api",
        "password": "plain-password",
        "nested": {"api_key": "abc123", "note": "contact bob@example.com"},
        "items": ["token=abc123", {"auth_token": "secret-token-value"}],
        "infrastructure_config": {"database_password": "db-password-value"},
    }
    result = redact_structure(payload)
    assert result["service"] == "payments-api"
    assert result["password"] == REDACTED
    assert result["nested"]["api_key"] == REDACTED
    assert result["nested"]["note"] == "contact [REDACTED_EMAIL]"
    assert result["items"][0] == "token=[REDACTED]"
    assert result["items"][1]["auth_token"] == REDACTED
    assert result["infrastructure_config"]["database_password"] == REDACTED
    assert "plain-password" not in str(result)
    assert "db-password-value" not in str(result)


def test_private_key_and_jwt_are_redacted() -> None:
    value = (
        "-----BEGIN RSA PRIVATE KEY-----\nMIMICPRIVATEKEYDATA\n-----END RSA PRIVATE KEY-----\n"
        "jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.abcdefghijklmnop"
    )
    result = redact_text(value)
    assert "MIMICPRIVATEKEYDATA" not in result
    assert "abcdefghijklmnop" not in result
