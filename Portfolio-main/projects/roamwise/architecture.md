# Architecture and trust boundaries

## Action lifecycle

```text
Browser conversation
  -> optional LLM intent proposal
  -> text grounding and schema validation
  -> application-owned authentication and policy
  -> typed action preparation
  -> explicit customer confirmation
  -> provider adapter with stable idempotency key
  -> provider-owned operation ledger / status lookup
  -> effect verifier
  -> evidence event and customer-visible outcome
```

## Authority boundaries

**The model can suggest.** The optional planner classifies intent and suggests a destination from an allowlist. It cannot invoke tools, approve a purchase or change account state.

**The application owns permissions.** Authentication, session scope, eligibility, action scope, confirmation and escalation are enforced by deterministic application code.

**The provider owns execution evidence.** The independent reference provider has its own process and SQLite ledger, bearer-authenticated HTTP endpoints, idempotency records and status lookup.

**The verifier owns the success claim.** It compares the requested operation and request hash with the provider receipt and observed state. A contradictory receipt or unresolved ambiguous result cannot be reported as completed.

## Ambiguous provider responses

A provider may commit an operation and then lose the HTTP response. RoamWise retries with the same idempotency key and queries provider-owned status to reconcile the original operation. When reconciliation cannot establish the result, the action remains `uncertain` and requires manual review. This design does not prove exactly-once delivery across arbitrary commercial networks.

## Data and privacy

Demo accounts, transactions, carrier actions and provider receipts are synthetic. The optional planner redacts common account identifiers, phone numbers and email addresses before sending text to the configured endpoint. The local database stores salted scrypt hashes for demo PINs and expires sessions.

## Operational limits

Metrics are process-local. The reference provider and app run as independent processes with separate SQLite files. No commercial carrier, CRM, payment system, observability vendor or production deployment is connected. The live model path has not been validated against a real provider; tests use a local mock endpoint.