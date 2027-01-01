# Mock debugging interview: cross-cutting action-verification PR

Independent practice exercise, not a Sierra internal interview artifact.

## Scenario

A colleague has opened a draft PR to add appointment rescheduling to an existing agent. It touches the planner, action store, provider adapter, API handler and UI. The happy path works, but the implementation may contain subtle safety and reliability regressions.

## Candidate workflow (60–75 minutes)

1. Run the project and tests before changing anything.
2. Trace one successful request through planner, policy, action preparation, confirmation, provider and response.
3. Identify the trust boundaries and state transitions affected by the PR.
4. Write down the three highest-severity defects and the evidence for each.
5. Fix the highest-risk defect first; add a regression test before broad refactoring.
6. Review your own diff and explain residual risks.

## Reviewer prompts

- Which bug has the highest expected harm, and why?
- What evidence proves the fix?
- What is the minimal safe patch?
- What state should be persisted before and after provider calls?
- Which errors are retryable, terminal or ambiguous?
- What should the user see if provider status cannot be reconciled?
- How do you preserve tenant isolation and prevent cross-account replay?

## Private answer-key checklist

An interviewer can seed the exercise with:
- Confirmation token not bound to appointment, slot and payload hash.
- Retry creates a new idempotency key after timeout.
- Handler trusts HTTP 200 without checking receipt and observed state.
- Model-suggested appointment ID not checked against authenticated customer.
- Naive local-time parsing creates timezone/DST ambiguity.
- Duplicate confirmation increments success metrics twice.
- Raw provider response text leaks into logs or user-visible output.

## Scoring

25 points: trace and trust boundaries. 25: prioritisation. 25: minimal safe fix plus regression test. 15: correct failure/uncertainty semantics. 10: residual-risk communication and responsible AI use.

Score engineering judgment, not the number of AI-generated lines.