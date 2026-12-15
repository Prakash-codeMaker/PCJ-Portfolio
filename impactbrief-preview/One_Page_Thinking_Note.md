# ImpactBrief — one-page thinking note

**Chosen challenge:** Impact reporting from field notes and spreadsheets  
**Prototype:** ImpactBrief, an evidence-first reporting workspace

## Problem understanding

NGO programme teams often have delivery figures in spreadsheets and operational context in field notes. Turning those fragments into a report can be time-consuming, and it is easy to overstate what the data proves. A count of sessions or reach entries describes implementation; it does not, by itself, demonstrate a change in participants' lives. The practical need is therefore not just a dashboard. It is a trustworthy path from source records to a reviewable narrative and a concrete next action.

## What I built

ImpactBrief brings together a fictional programme register, field journal, transparent data-quality signals, report studio and action tracker. A manager can add or edit centre records, import a CSV with a preview, capture an observation, see why a rule-based signal was raised, generate a locally stored report, and turn a finding into an action with an owner and due date. The report includes a source register, limitations and a human review checkpoint.

## Important design decisions

- **Evidence before claims:** delivery rate is calculated from totals; centre attendance is clearly described as a simple mean; reach is labelled as centre-reported entries, not unique participants.
- **No invented outcomes:** the demonstration has no matched baseline/follow-up assessment dataset, so it does not calculate learning gain or claim causal impact.
- **Explainability over a black box:** signals are deterministic rules and display their reason and source. They are prompts for staff to verify, not predictions or verified findings.
- **Field-first and low-cost:** the prototype runs without accounts, paid APIs or a server. It uses fictional data and keeps changes in the current browser.
- **Human accountability:** the generated brief is reviewable, and staff must confirm its figures and limitations before sharing.

## How AI was used

I used AI assistance to help understand the reporting problem, shape the workflow, build and refine the interface, implement data-handling logic, and review edge cases. The prototype does not send NGO data to an LLM or make live AI calls. I chose transparent rules for this demonstration because they are inspectable, low-cost and safer for sensitive programme information.

## What I would improve next

With more time and NGO partner input, I would validate the workflow with programme managers and field workers; add a documented indicator dictionary and configurable reporting periods; support properly matched and consented outcome datasets; add role-based access, encryption, audit history and secure multi-user storage; and test the prototype with real, de-identified reporting templates. Any outcome comparison would include sample size, missingness and methodology, and would remain subject to human review.

**Status:** A functional, fictional-data prototype. It demonstrates a reporting workflow; it is not a production MIS, an independent data-verification service or an AI model deployed for NGO decisions.
