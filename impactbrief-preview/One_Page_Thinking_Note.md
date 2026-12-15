# ImpactBrief — one-page thinking note

**Challenge:** Impact reporting from field notes and spreadsheets  
**Prototype:** ImpactBrief, an evidence-first monthly reporting workspace

## Problem
NGO programme teams often hold delivery figures in spreadsheets while operational context sits in field notes. Turning those fragments into a report is slow, and a report can overstate what the data proves. A count of sessions or reach entries describes implementation; it does not, by itself, establish a change in participants' lives. The need is a trustworthy path from source records to a reviewable narrative and a concrete next action.

## What I built
ImpactBrief brings together a fictional programme register, field journal, data-quality checks, field-evidence synthesis, report studio and action tracker. A manager can add centre records, import CSV or Excel workbooks, select a worksheet and header row, map columns, preview validated records, record observations, review keyword-grouped field-note themes, inspect matching centre-period register rows, generate a report and turn an observation into a task with an owner, due date and source reference.

## Important design decisions
- **Evidence before claims:** delivery rate is held sessions divided by planned sessions; centre attendance is labelled as a simple mean; reach is centre-reported entries, not unique participants.
- **Source-linked context:** each field observation retains its note ID and is shown beside a matching centre record when the centre name and reporting period match. The report states how many notes and centres are represented and how many notes have an exact register match.
- **Practical spreadsheet ingestion:** supports CSV and Excel workbook formats (.xlsx, .xls, .xlsm and .xlsb), with worksheet selection, header-row choice, editable column mapping and a validation preview. A downloadable fictional workbook demonstrates a Read Me tab and a register with a non-first-row header. Files are parsed locally and limited to 5 MB.
- **Honest synthesis:** note themes use transparent keyword and category matching. They are an organising aid—not an LLM judgement, a verified finding, or proof of prevalence or impact.
- **No invented outcomes:** there is no matched baseline/follow-up assessment dataset, so the prototype does not calculate learning gain or claim causal impact.
- **Human accountability and low cost:** the prototype uses fictional data, local browser storage and no paid APIs. Staff can inspect the source notes and must review the report before sharing.

## How AI was used
AI assistance helped frame the problem, shape the workflow, implement and refine the interface and logic, and review edge cases. Excel parsing uses the open-source SheetJS Community Edition browser library. The application does **not** call a live AI model or send programme data to an LLM. For this no-paid-services demonstration, I chose inspectable, deterministic grouping and rules over an opaque or costly API dependency.

## What comes next
The next steps are to test the workflow with programme managers and field workers; broaden tests against real-world workbook variations and unfamiliar column layouts; refine the indicator dictionary with partner NGOs; and, only after privacy and security design, consider an evidence-constrained AI drafting layer with citations, uncertainty labels and human approval. Production use would require role-based access, encryption, audit history, retention controls and secure multi-user storage.

**Status:** A functional, fictional-data prototype. It demonstrates a reviewable reporting workflow; it is not a production MIS, independent verification service or deployed AI model.
