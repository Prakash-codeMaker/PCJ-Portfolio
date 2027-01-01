# RoamWise v0.3.0 — technical walkthrough transcript

This transcript accompanies an illustrative slide-based technical explainer. It is not a screen recording of a live carrier system.

1. **Opening:** RoamWise is an independent applied-agent engineering project. It asks how we know a customer-facing agent actually completed the action it claims to have completed. All people, plans, transactions and provider responses are synthetic.
2. **Problem:** A provider can commit an action and lose its response. A retry can create a duplicate. A receipt can contradict the observed state. Each failure needs an explicit safe outcome.
3. **Trust boundary:** The planner suggests intent, but cannot grant permission. Application-owned policy checks authentication, plan eligibility and action scope. The provider boundary owns idempotency and reconciliation. A separate verifier decides whether the effect is supported by evidence.
4. **Customer journey:** The agent authenticates the customer and checks destination eligibility. It prepares a typed action, but sends no provider request until the customer explicitly confirms.
5. **Reconciliation:** If the provider commits but the response is lost, the gateway retries using the same idempotency key. It queries provider operation status and recovers the original receipt. The synthetic provider records one operation rather than a duplicate.
6. **Verification:** The verifier checks request hash, idempotency binding, receipt and observed post-state. If these disagree, the action is not reported as complete. Ambiguous or contradictory outcomes remain uncertain and require manual reconciliation.
7. **Evaluation:** The rerun record is 72 passing unit, integration and safety tests, 10/10 baseline journeys, 7/7 same-database resilience cases and 5/5 independent-provider checks. These are synthetic tests, not estimates of production reliability.
8. **Limitations:** RoamWise does not connect to a real carrier, use real customer data or claim live model quality. It is an engineering proof of work designed to make trust boundaries, failures and evidence inspectable.