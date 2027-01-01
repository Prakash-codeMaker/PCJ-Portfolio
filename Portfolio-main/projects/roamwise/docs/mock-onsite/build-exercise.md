# Mock onsite: broadband appointment recovery agent

Independent practice exercise inspired by Sierra's published AI-native interview format. This is not a Sierra interview prompt or confidential assessment.

## Candidate brief

Build a small customer-facing agent that helps an authenticated broadband customer move an existing technician appointment to a new available slot.

The flow should authenticate the user, retrieve one appointment, present available slots in the correct local time zone, prepare a reschedule action, request exact customer confirmation, call a synthetic provider and verify the resulting appointment state.

You may use any language, framework, coding assistant or local model. A polished UI is optional. One reliable vertical slice is not.

## Non-negotiable invariants

- No appointment data before authentication.
- A model may classify intent or suggest date/time; it cannot authenticate, authorize, confirm or execute.
- Confirmation binds to the exact appointment, selected slot and payload.
- A stale slot is rejected and requires reselection.
- Retries reuse the same idempotency key; changed payloads require a new confirmation.
- A post-commit timeout is reconciled through provider-owned status before success is claimed or a new side effect is attempted.
- Contradictory or unresolved outcomes remain uncertain and are escalated.
- Final success is based on observed provider state, not model text.

## 120-minute timebox

| Minutes | Work |
|---|---|
| 0–10 | Clarify the user outcome, assumptions and exclusions |
| 10–20 | Sketch state model, API contracts, trust boundaries and failure states |
| 20–75 | Build one vertical slice |
| 75–95 | Add a failure path: stale slot or post-commit timeout |
| 95–108 | Add focused tests and evidence/audit record |
| 108–120 | Demo, review trade-offs and explain production gaps |

Scope down intelligently. Avoid generic dashboard styling and boilerplate if they do not prove the unique capability.

## Required demo

1. An unauthenticated request reveals no appointment details.
2. Authenticate a synthetic customer and retrieve one appointment.
3. Display alternatives and select a slot.
4. Show the pending action payload; no provider write has occurred yet.
5. Confirm and show provider receipt plus observed state.
6. Trigger one failure and explain whether the outcome is completed, failed or uncertain.
7. Show the test protecting the invariant.

## Review prompts

Why this state model? Which source is authoritative for availability? What if two customers choose the same slot? What if the provider commits but the response disappears? What is the idempotency-key scope? How do you handle DST and ambiguous local times? What evidence is sufficient to tell the customer it worked? How did AI tooling alter your process and what did you reject?

## Self-scoring rubric (100 points)

| Dimension | Points | Strong evidence |
|---|---:|---|
| Problem framing and scope | 15 | Clear user outcome, assumptions and sensible cuts |
| Product flow | 15 | Low-friction flow with understandable choices/consequences |
| System understanding | 20 | Good state model, authority boundaries, typed tools |
| Reliability and safety | 20 | Confirmation, idempotency, stale-state handling, reconciliation |
| Build quality | 15 | Working vertical slice, focused tests and maintainable code |
| Review and communication | 10 | Clear demo, candid limitations and reasoned AI use |
| Adaptability | 5 | Changes direction when a failure or requirement changes |

This is a personal preparation rubric, not Sierra's actual scoring system.