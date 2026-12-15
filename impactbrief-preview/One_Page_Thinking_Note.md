# ImpactBrief — one-page thinking note

**Option 1 challenge:** Impact reporting from spreadsheets and field notes  
**Prototype:** [ImpactBrief](https://impactbrief-groq-live.onrender.com/) — an evidence-first reporting workspace with live AI scrutiny

## How I understood the problem
NGO teams often keep delivery figures in spreadsheets and context in field notes or messages. Combining them for a monthly update takes time, but the greater risk is interpretive: activity can be mistaken for outcomes, reach entries can be mistaken for unique people, and missing evidence can disappear inside a polished report. Programme managers need to see what is known, where it came from, what is uncertain and what to do next.

## What I built and how I approached it
ImpactBrief lets a non-technical programme manager import a CSV or Excel register, preview and validate rows, add field observations, review checks, prepare a monthly brief and assign follow-up actions. The fictional December walkthrough shows two notes matched to register rows by exact centre and reporting period, plus one deliberately unmatched note. The unmatched note stays visible as an evidence gap and is excluded from register totals.

## Key decisions and assumptions
I focused on one recurring workflow—monthly reporting—rather than a full NGO management system. I assumed centre-level registers and field observations were available, but participant-level attendance denominators and comparable baseline/follow-up assessments were not. The application therefore calculates official metrics deterministically. Reach is labelled as centre-reported entries, not unique people; attendance is a simple mean of centre percentages, not participant-weighted. No learning gain, causal impact or attribution is claimed without suitable evidence.

## How I used AI
I used AI assistance during development to explore the reporting workflow, iterate on the interface and implementation, troubleshoot the import and review flow, and think through fictional edge cases. I treated AI outputs as suggestions to inspect and test, not as proof of correctness. In the product, GPT-OSS 20B through Groq is called only after a user starts a review and confirms the selected data is fictional or properly de-identified. It drafts source-linked claims, possible contradictions, risks and verification questions. The application calculates metrics separately and checks citation IDs against the selected sources. An existing citation ID does not prove that a source supports a claim, so a person must inspect the original evidence before sharing.

## What I would improve with more time
I would test the workflow with NGO programme staff, improve accessibility and import guidance, strengthen privacy and security controls, and add role-based access, audit history and retention controls before real-world use. I would also evaluate AI suggestions against a reviewed set of fictional examples.

**Status:** Functional prototype, not a production MIS, independent audit or impact evaluation.
