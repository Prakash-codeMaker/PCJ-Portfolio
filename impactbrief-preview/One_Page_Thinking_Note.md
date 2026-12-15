# ImpactBrief — one-page thinking note

**Option 1 challenge:** Impact reporting from spreadsheets and field notes  
**Prototype:** [ImpactBrief](https://impactbrief-groq-live.onrender.com/) — an evidence-first reporting workspace with live AI scrutiny

## How I understood the problem

NGO programme teams often keep delivery figures in spreadsheets and context in field notes or messages. Combining them for a monthly update takes time, but the deeper risk is interpretive: activity can be presented as an outcome, duplicate reach entries can be mistaken for unique people, and missing evidence can disappear inside a polished report. A programme manager needs to see what is known, where it came from, what is uncertain and what should happen next.

## What I built and how I approached it

ImpactBrief lets a non-technical programme manager import a CSV or Excel register, preview and validate rows, add field observations, review transparent checks, prepare a monthly brief and assign follow-up actions. The fictional December walkthrough contains two notes that match register rows by exact centre and reporting period, plus one deliberately unmatched note. The unmatched note remains visible as an evidence gap and is not counted in the register totals.

## Key decisions and assumptions

I focused on one recurring workflow—monthly programme reporting—rather than trying to build a full NGO management system. I assumed centre-level registers and field observations were available, but participant-level denominators and comparable baseline/follow-up assessments were not. Therefore, calculations stay deterministic: the application calculates delivery figures; reach is labelled as centre-reported entries, not unique people; attendance is a simple mean of centre percentages, not participant-weighted. No learning gain, causal impact or attribution is claimed without suitable evidence.

## How I used AI

I used AI assistance during development to think through the user workflow, iterate on the interface and implementation, troubleshoot the import and review flow, and develop fictional edge cases for checking evidence handling. I used those outputs as suggestions to inspect and test—not as proof that the system was correct. In the product itself, GPT-OSS 20B through Groq is called only after the user explicitly starts a review and confirms the selected data is fictional or properly de-identified. The model drafts source-linked claims, possible contradictions, risks and verification questions. The application calculates the official metrics separately and checks citation IDs against the selected sources. An existing ID does not prove that the source semantically supports a claim, so a person must inspect the original evidence before sharing a report.

## What I would improve with more time

I would test the workflow with NGO programme staff, improve accessibility and import error guidance, strengthen privacy and security controls, and add role-based access, durable audit history and retention controls before any real-world deployment. I would also evaluate AI suggestions against a carefully reviewed set of fictional examples. The prototype is a functional demonstration, not a production MIS, independent audit or impact evaluation.
