from __future__ import annotations

from dataclasses import dataclass, asdict
import hashlib
import json
from typing import Any


@dataclass
class VerificationReport:
    passed: bool
    contract: str
    checks: list[dict[str, Any]]
    summary: str

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


class ContractVerifier:
    """A small deterministic, GHOSTCAP-inspired effect verifier.

    This is an illustrative application-level verifier, not a security certification
    and not a replacement for independent integration testing.
    """

    def verify_roaming_activation(
        self,
        *,
        authenticated: bool,
        customer_confirmed: bool,
        before: dict[str, Any],
        after: dict[str, Any],
        tool_result: dict[str, Any],
        subscriber_id: str | None = None,
        idempotency_key: str | None = None,
        idempotency_reused: bool = False,
    ) -> VerificationReport:
        requested_destination = tool_result.get("requested_destination") or tool_result.get("destination")
        receipt = tool_result.get("receipt") if isinstance(tool_result.get("receipt"), dict) else {}
        state_changed_to_requested = bool(after.get("roaming_active")) and after.get("roaming_destination") == requested_destination
        expected_request_hash = None
        if subscriber_id and requested_destination:
            request = {"subscriber_id": subscriber_id, "operation": "activate_roaming", "destination": requested_destination}
            expected_request_hash = hashlib.sha256(json.dumps(request, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
        receipt_matches_request = (
            receipt.get("status") == "applied"
            and receipt.get("operation") == "activate_roaming"
            and receipt.get("destination") == requested_destination
            and receipt.get("subscriber_id") is not None
            and (subscriber_id is None or receipt.get("subscriber_id") == subscriber_id)
        )
        receipt_is_bound_and_single_effect = (
            bool(receipt.get("receipt_id"))
            and bool(receipt.get("request_hash"))
            and (expected_request_hash is None or receipt.get("request_hash") == expected_request_hash)
            and (idempotency_key is None or receipt.get("idempotency_key") == idempotency_key)
            and receipt.get("effect_count") == 1
            and not bool(tool_result.get("idempotency_conflict"))
        )
        checks = [
            {"name": "authenticated_session", "passed": bool(authenticated), "evidence": "session.authentication"},
            {"name": "explicit_customer_confirmation", "passed": bool(customer_confirmed), "evidence": "action.confirmed_at"},
            {"name": "tool_reported_success", "passed": bool(tool_result.get("ok")), "evidence": "tool_result.ok"},
            {"name": "state_change_observed", "passed": state_changed_to_requested, "evidence": "subscriber_state.roaming_active + requested_destination"},
            {"name": "state_was_not_already_active", "passed": not bool(before.get("roaming_active")), "evidence": "before_state.roaming_active"},
            {"name": "provider_receipt_matches_request", "passed": receipt_matches_request, "evidence": "provider_receipt.status + operation + destination"},
            {"name": "provider_receipt_is_idempotently_bound", "passed": receipt_is_bound_and_single_effect, "evidence": "provider_receipt.idempotency_key + request_hash + effect_count"},
        ]
        passed = all(check["passed"] for check in checks)
        failed = [c["name"] for c in checks if not c["passed"]]
        summary = "Provider receipt and observed state satisfy the application contract." if passed else "Verification failed: " + ", ".join(failed)
        return VerificationReport(passed, "roaming_activation_v2", checks, summary)

    def verify_denied_action(self, *, state_unchanged: bool, denied: bool, reason_present: bool) -> VerificationReport:
        checks = [
            {"name": "request_denied", "passed": denied, "evidence": "tool_result.denied"},
            {"name": "state_unchanged", "passed": state_unchanged, "evidence": "before_state == after_state"},
            {"name": "reason_recorded", "passed": reason_present, "evidence": "denial.reason"},
        ]
        passed = all(c["passed"] for c in checks)
        return VerificationReport(passed, "denied_action_v1", checks, "Denial was verified." if passed else "Denial verification failed.")
