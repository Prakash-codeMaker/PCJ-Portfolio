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
3. **Interpret** transparent, deterministic checks with a visible explanation and source.
4. **Communicate** a local report that distinguishes activities, reach and outcome evidence.
5. **Follow through** by assigning actions to an owner and due date.

## Evidence and calculation rules

- Delivery rate = total sessions held divided by total sessions planned.
- Mean attendance = simple mean of the reported centre-level percentages. It is not participant-weighted because participant-level attendance denominators are not supplied.
- Reach is a sum of centre-reported entries. It is not deduplicated and must not be described as unique participants.
- No learning gain, causal impact or attribution claim is calculated without matched, comparable outcome data.
- Every configured signal is a rule-based prompt for human review, not an AI prediction or an independently verified finding.

## AI use and limits

AI assistance was used to help frame the user problem, design the information architecture, implement and review the prototype, and iterate on the interface. The application itself does **not** call a live AI model. Its signal logic is deterministic so that NGO staff can inspect why each flag appears, correct the underlying record, and remain accountable for published claims. This is an intentional privacy, cost and explainability decision for this no-paid-services assignment.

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

The tests cover CSV parsing, field validation, aggregation, explainable signals and backup validation. The GitHub Actions workflow runs them on changes to this project.

## Prototype status

This is a self-contained demonstration, not a deployed NGO MIS. It demonstrates the reporting workflow and deliberately makes its evidence and technology limitations visible.
