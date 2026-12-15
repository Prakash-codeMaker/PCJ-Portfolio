# ImpactBrief

**A practical monthly reporting workspace for a fictional community reading programme.**

ImpactBrief is a prototype for NGO programme teams who need to bring centre registers and field updates together, check what needs attention, prepare a reviewable monthly update, and agree who will follow up.

## Run locally

No build step, account, API key or paid service is required.

1. Download this folder.
2. Open `index.html` in a modern browser, or serve the folder with any static HTTP server.
3. Use the fictional sample workspace, import the sample CSV, and try the workflows below.

The prototype uses browser storage only. Changes stay in the current browser profile. Export a JSON backup before clearing browser data.

## Main workflow

The interface is designed around a familiar monthly check-in: review centre figures, read field notes, agree follow-ups, and prepare a short update. It favours plain-language labels and visible source details over abstract analytics terminology.

1. **Capture** centre-level session and reach records manually or by CSV.
2. **Validate** fields and surface malformed rows, duplicates and data-quality risks.
3. **Interpret** transparent, deterministic checks and keyword-assisted field-note themes.
4. **Cross-check** each observation against a centre-period register row when the centre name matches.
5. **Communicate** a local report with theme groupings, source IDs, calculation definitions and limitations.
6. **Follow through** by creating an action from a finding with an owner, due date and source reference.

## Evidence and calculation rules

- Delivery rate = total sessions held divided by total sessions planned.
- Mean attendance = simple mean of the reported centre-level percentages. It is not participant-weighted because participant-level attendance denominators are not supplied.
- Reach is a sum of centre-reported entries. It is not deduplicated and must not be described as unique participants.
- No learning gain, causal impact or attribution claim is calculated without matched, comparable outcome data.
- Field-note themes are assigned with a small, explicit keyword/category dictionary. Notes are filtered by the selected reporting month, grouped once under their strongest matching theme, and shown with their original note ID.
- A field note is linked to centre-period register rows only when the centre name matches exactly. A missing match is shown as missing context, not silently inferred.
- Every configured signal and field-note theme is a prompt for human review, not an AI prediction or an independently verified finding.

## AI use and limits

AI assistance was used to help frame the user problem, design the information architecture, implement and review the prototype, and iterate on the interface. The application itself does **not** call a live AI model. Its signal logic and note-theme grouping are deterministic so that NGO staff can inspect why each flag appears, open the original evidence, correct the underlying record, and remain accountable for published claims. The theme grouping can miss context, place a note in an imperfect category or fail on unfamiliar language. It does not establish severity, prevalence or impact. This is an intentional privacy, cost and explainability decision for this no-paid-services assignment.

## Privacy and security boundaries

- All included data is fictional.
- Data is processed in the browser and stored in local browser storage; there is no server-side database or multi-user sync.
- Do not enter names, phone numbers, addresses, health information or identifiable participant case details.
- Basic pattern checks are not a complete privacy filter.
- This prototype is not a production system. Production use would require a privacy assessment, access controls, encryption, retention/deletion policies, audit history, secure backups, user research and operational support.

## Quality checks

Run the unit tests with Node.js 22 or later:

```bash
node --test tests/*.test.cjs
```

The tests cover CSV parsing, field validation, aggregation, explainable signals, field-note grouping, source linking, report rendering, follow-up creation and backup validation. The GitHub Actions workflow runs them on changes to this project.

## Prototype status

This is a self-contained demonstration, not a deployed NGO MIS. It demonstrates the reporting workflow and deliberately makes its evidence and technology limitations visible.
