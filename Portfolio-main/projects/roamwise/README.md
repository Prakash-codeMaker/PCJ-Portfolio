# RoamWise v0.3.0

**Independent applied-agent engineering proof of work by Prakash Chand Jain.**

RoamWise explores how a customer-facing agent can move from a request to a permissioned business action without allowing an LLM to become the authority for permissions or success claims.

The synthetic telecom-support app covers roaming activation, connectivity troubleshooting and billing-dispute intake. It separates model intent suggestions, application policy, explicit customer confirmation, provider execution and effect verification.

## Current verification record

- 72/72 unit, integration and safety tests passed.
- 10/10 baseline synthetic journeys passed.
- 7/7 same-database resilience cases passed.
- 5/5 independent synthetic HTTP-provider reconciliation checks passed.
- The lost-response-after-commit case recovered the original provider operation; the synthetic provider ledger contained one operation.

These are checks of this reference implementation, not real-world reliability estimates, an SLA or evidence of production readiness.

## Trust boundary

The optional structured-output planner proposes intent and an allowlisted destination only. Application code owns authentication, account scope, eligibility, confirmation, execution and verification. The synthetic provider owns its own idempotency ledger. The verifier checks the request hash, idempotency binding, receipt and observed post-state before reporting completion. Unresolved or contradictory outcomes remain `uncertain`.

## Run locally

Requirements: Python 3.10+; no third-party Python packages required.

```bash
cd roamwise
PYTHONPATH=src python -m roamwise.server
```

Open `http://127.0.0.1:8000`.

Run tests and evaluations:

```bash
PYTHONPATH=src python -m unittest discover -s tests -v
PYTHONPATH=src python evaluations/run_eval.py
PYTHONPATH=src python evaluations/run_resilience_eval.py
PYTHONPATH=src python evaluations/run_independent_provider_eval.py
```

## Evidence boundaries

- All subscriber records, transactions, carrier operations, provider receipts and evaluation fixtures are synthetic.
- No live carrier, CRM, payment gateway, billing platform or roaming network is connected.
- The optional LLM planner was exercised against a local mock OpenAI-compatible endpoint, not a live model provider.
- The independent provider is a synthetic reference service, not a commercial carrier API.
- Tests do not establish exactly-once delivery over arbitrary external networks.
- Browser dictation is not a validated multilingual speech system.
- No independent security review, production deployment or external evaluation has been completed.

## Project map

- `src/roamwise/agent.py` — customer journeys, routing and policy gates.
- `src/roamwise/planner.py` — optional structured intent planner.
- `src/roamwise/providers.py` — provider adapters, retries and reconciliation.
- `src/roamwise/provider_service.py` — independent synthetic provider process.
- `src/roamwise/verifier.py` — evidence-based effect verification.
- `src/roamwise/storage.py` — sessions, idempotency records and evidence events.
- `web/` — browser interface and synthetic conversation simulator.
- `tests/` and `evaluations/` — reproducible checks and scenario runners.

## Relation to Sierra

This is an independent work sample informed by public themes in applied agent engineering: customer outcomes, tool integration, evaluation, failure recovery and inspectable agent behaviour. It is not affiliated with Sierra, Singtel or any carrier and does not reproduce proprietary systems.