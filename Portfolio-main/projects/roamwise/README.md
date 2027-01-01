# RoamWise v0.3.0

**Independent applied-agent engineering proof of work by Prakash Chand Jain.**

RoamWise explores how a customer-facing agent can move from a request to a permissioned business action without allowing an LLM to become the authority for permissions or success claims.

The synthetic telecom-support reference app covers roaming activation, connectivity troubleshooting and billing-dispute intake. It separates model intent suggestions, application policy, explicit customer confirmation, provider execution and effect verification.

## Verification record

- 72/72 unit, integration and safety tests passed.
- 10/10 baseline synthetic journeys passed.
- 7/7 same-database resilience cases passed.
- 5/5 independent synthetic HTTP-provider reconciliation checks passed.
- In the lost-response-after-commit scenario, the gateway reconciled the original provider operation and the synthetic provider ledger contained one operation.

These are checks of the reference implementation, not real-world reliability estimates, an SLA or evidence of production readiness.

## Trust boundary

The optional structured-output planner proposes intent and an allowlisted destination only. Application code owns authentication, account scope, eligibility, confirmation, execution and verification. The synthetic provider owns its own idempotency ledger. The verifier checks the request hash, idempotency binding, receipt and observed post-state before reporting completion. Unresolved or contradictory outcomes remain `uncertain`.

## Public contents

- `index.html` — responsive case-study page with a small interactive action-lifecycle walkthrough (illustrative simulation, not connected to the Python backend).
- `architecture.md` — action flow, trust boundaries, ambiguous-result handling and limitations.
- `technical-walkthrough-transcript.md` — narrated technical walkthrough script.
- `evaluations/summary.json` — compact verification record and evidence boundaries.
- `src/roamwise/` — selected reference modules for the planner, verifier, metrics and package metadata.

**Important:** this case-study folder is a focused portfolio view, not a standalone runnable checkout. The complete runnable v0.3.0 source package is attached separately in the application-preparation materials.

## Evidence boundaries

- All subscriber records, transactions, carrier operations, provider receipts and evaluation fixtures are synthetic.
- No live carrier, CRM, payment gateway, billing platform or roaming network is connected.
- The optional LLM planner was exercised against a local mock OpenAI-compatible endpoint, not a live model provider.
- The independent provider is a synthetic reference service, not a commercial carrier API.
- Tests do not establish exactly-once delivery over arbitrary external networks.
- Browser dictation is not a validated multilingual speech system.
- No independent security review, production deployment or external evaluation has been completed.

## Relation to Sierra

This is an independent work sample informed by public themes in applied agent engineering: customer outcomes, tool integration, evaluation, failure recovery and inspectable agent behaviour. It is not affiliated with Sierra, Singtel or any carrier and does not reproduce proprietary systems.


## Interview practice

- `docs/mock-onsite/build-exercise.md` — two-hour applied-agent build exercise.
- `docs/mock-onsite/debug-review-exercise.md` — cross-cutting PR review and debugging exercise.
- `docs/mock-onsite/why-sierra-answer.md` — candidate answer framing with factual guardrails.

These are independent practice materials based on Sierra's publicly described interview approach, not internal Sierra prompts or rubrics.
