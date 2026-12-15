# ImpactBrief

**An evidence-first monthly reporting workspace for a fictional community reading programme.**

ImpactBrief is a prototype for NGO programme teams who need to bring centre registers and field updates together, check evidence quality, prepare a reviewable monthly update and agree follow-up actions.

## Run locally

No build step, account, API key or paid service is required.

1. Download this folder.
2. Open `index.html` in a modern browser, or serve the folder with a static HTTP server.
3. Keep an internet connection available for the pinned SheetJS browser library used for Excel files. CSV import continues to work without it.
4. Use the fictional sample workspace and follow the December evidence-linkage demo below.

The prototype uses browser storage only. Changes stay in the current browser profile. Export a JSON backup before clearing browser data.

## The key demonstration

0. Open **Trust & methodology** and click **Reset fictional demo** to clear any earlier browser run and return to the seeded November workspace.
1. Open **Centre records** and download **Sample Excel workbook**.
2. Import the workbook and select **Monthly Register**. The header row is row 2.
3. Check/correct the suggested column mappings and preview the two fictional rows before confirming.
4. Change the top reporting-period filter to **December 2026**.
5. Open **Review points**. Two field notes now link to the imported Aundh and Pashan register rows by exact centre name and reporting period. A third note for Yerwada remains unmatched because there is no matching register record.
6. Inspect the evidence guidance, create an action from the unmatched note and open **Reports** to see the source-linkage summary.

The two imported rows represent 22 planned sessions, 20 sessions held, 69 centre-reported reach entries, and a simple mean attendance of 83%. The figures and all centre names are fictional. The deliberately unmatched note is not added to any register total.

## Main workflow

1. **Capture** centre-level session and reach records manually, by CSV or from Excel.
2. **Select and map** a worksheet, choose its header row and confirm or correct suggested column mappings.
3. **Validate** fields and surface malformed rows, duplicate centre-period rows and blank rows before committing anything.
4. **Interpret** deterministic checks and keyword-assisted field-note themes.
5. **Cross-check** each observation against a centre-period register row using exact centre name and reporting period.
6. **Communicate** a local brief with source IDs, calculation definitions, evidence-linkage counts, unmatched note IDs and next verification steps.
7. **Follow through** by creating an action from an observation with an owner, due date and source reference.

## Spreadsheet import

- Supports `.csv`, `.xlsx`, `.xls`, `.xlsm` and `.xlsb` files, up to 5 MB each.
- Excel workbooks are parsed in the browser with the pinned SheetJS Community Edition 0.20.3 browser script (Apache-2.0). The workbook is not uploaded to an application server. The SheetJS script is loaded from the official CDN, so an internet connection is needed for Excel import; CSV import remains available if that library cannot load.
- For a workbook, choose one worksheet at a time, choose the header row, inspect suggested column mappings and correct them before preview. To import another worksheet, select the workbook again and choose that sheet.
- Required mapped fields are centre, planned sessions, held sessions, reach entries and attendance. Period can be mapped or supplied with a default; a source reference can be mapped or generated from the filename, worksheet and row.
- Month formats are normalized; percentage strings such as `86%` and decimal ratios such as `0.8` are interpreted as 86% and 80%.
- Formula cells use saved/cached values. Recalculate formulas in Excel before import if the source workbook has changed. The prototype does not execute macros or recalculate formulas.
- The preview shows accepted rows, invalid rows, duplicate centre-period rows and blank rows. Nothing is saved until the user confirms the import.

## Evidence and calculation rules

- Delivery rate = total sessions held divided by total sessions planned.
- Mean attendance = simple mean of centre-level percentages. It is not participant-weighted because participant-level attendance denominators are not supplied.
- Reach is a sum of centre-reported entries. It is not deduplicated and must not be described as unique participants.
- Field notes are grouped with an explicit keyword/category dictionary. This is an organizing aid, not an LLM judgement, verified finding, prevalence estimate or impact assessment.
- A note links to a register row only when exact centre name and selected reporting period match. Unmatched notes remain visible and are not folded into totals.
- For each note, the interface states what the available evidence supports and what should be checked next. These are transparent rule-based prompts, not generated facts.
- No learning gain, causal impact or attribution claim is calculated without matched, comparable outcome data.

## AI use and limits

AI assistance helped frame the problem, design the information architecture, implement and review the prototype, and iterate on the interface. The application itself does **not** call a live AI model. The app uses deterministic checks, keyword/category grouping and template-based evidence prompts so programme staff can inspect how a flag or prompt was produced. This is an intentional no-paid-API, privacy-conscious baseline for the assignment.

### Optional AI drafting handoff

The Reports page includes **Prepare AI draft prompt**. It creates a local text file for an optional manual handoff to an AI assistant. The file contains the selected reporting period, register figures and source IDs, note IDs, linked register references, unmatched note IDs, evidence boundaries and a constrained drafting brief. The app does not upload the file, call a model or send data automatically. Only use fictional or appropriately de-identified content in an external AI tool, and review every statement against the original sources.

A future integrated AI drafting layer should:
- accept only selected, de-identified evidence records;
- attach source IDs to every draft statement;
- distinguish observation, register fact, inference and missing evidence;
- refuse to write unsupported outcomes or impact claims;
- state uncertainty and ask for missing data rather than fill gaps; and
- require a human reviewer before export.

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

Tests cover CSV parsing, flexible spreadsheet mapping, date and percentage normalization, import validation and duplicate detection, aggregation, explainable signals, field-note grouping, source linking, report rendering, follow-up creation and backup validation. A targeted December fixture verifies two matched notes and one unmatched note.

## Prototype status

This is a functional, fictional-data demonstration, not a deployed NGO MIS, independent verification service or live AI application.
