# ImpactBrief - one-page thinking note

**Challenge:** Impact reporting from field notes and spreadsheets  
**Prototype:** ImpactBrief - an evidence-first monthly reporting workspace

## The problem
Programme teams often keep delivery figures in spreadsheets and operational context in field notes. Combining them into a trustworthy monthly update takes time. The bigger risk is interpretive: activity and reach can be reported as if they prove outcomes, or an unmatched observation can quietly become a claim. Managers need a traceable path from source record to cautious statement and owned follow-up.

## What I built
ImpactBrief gives a programme manager one local workspace to import centre registers, capture field observations, review data-quality checks, inspect note-to-register matches, prepare a monthly brief and assign follow-up actions. CSV and Excel (.xlsx, .xls, .xlsm, .xlsb) ingestion includes worksheet selection, non-first-row header selection, editable column mapping, date/percentage normalization and a validation preview before import.

## The end-to-end evidence demonstration
The fictional December workbook contains two centre records: Aundh Community Reading Hub (11 of 12 sessions, 38 reach entries, 86% attendance) and Pashan Reading Group (9 of 10 sessions, 31 reach entries, 80% attendance). After importing the Monthly Register sheet and selecting December 2026, two seeded field observations link to those records by exact centre name and reporting period. A third observation for Yerwada Community Library deliberately has no matching register row. The workspace shows the two linked source references and keeps the unmatched note visible rather than inventing a match.

## Design choices and claim boundaries
- **Evidence before narrative:** each observation is shown with its note ID, date, category, linked register ID/source (if any), what the available records support, and the next verification step.
- **Missing is not zero:** an unmatched note is excluded from register totals and shown as a gap to resolve.
- **Definitions stay visible:** delivery rate is total sessions held divided by total planned; attendance is a simple mean of centre percentages; reach is summed centre-reported entries, not unique participants.
- **No outcome inflation:** there is no matched baseline/follow-up assessment dataset. The prototype does not claim learning gain, causal impact or attribution.
- **Human review:** report sign-off is a local self-attestation, not independent verification.

## AI use - honest by design
AI assistance supported problem framing, interface design, implementation and edge-case review. The application does **not** call a live AI model. It can export a local evidence-only prompt for an optional manual AI handoff, including selected-period source IDs, linked and unmatched notes, and explicit instructions against unsupported claims. Nothing is sent automatically. Field-note themes and interpretation prompts inside the app use explicit rules and keyword/category matching; they are not generative AI, truth verification or prevalence estimates. This is a transparent no-paid-API baseline. Any external AI use must use fictional or appropriately de-identified evidence and still requires human verification.

## Limits and next validation
The prototype uses fictional data and browser-local storage. It has no secure multi-user database, role-based access, encryption, audit log or production privacy controls. Automated tests cover the core transformations and import logic, but a real browser import and usability walkthrough with NGO programme staff remain validation gates. Before production, test real workbook variations with de-identified data, co-design the indicator dictionary, complete a privacy/security review and add access and audit controls.

**Status:** Functional demonstration prototype; not a production MIS, independent verification service or deployed AI model.
