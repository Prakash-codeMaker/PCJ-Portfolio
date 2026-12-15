# ImpactBrief - one-page thinking note

**Challenge:** Impact reporting from field notes and spreadsheets  
**Prototype:** ImpactBrief - an evidence-first reporting workspace with live AI scrutiny

## The problem
Programme teams often keep delivery numbers in spreadsheets and operational context in field notes. Joining them into a trustworthy update takes time; the larger risk is interpretive. Activity may be mistaken for outcomes, and missing evidence can disappear inside a polished narrative. Managers need a traceable path from source to statement to follow-up.

## What I built
ImpactBrief imports CSV and Excel workbooks, validates centre-period records, organises field notes, links notes to matching register rows, builds a monthly brief and assigns actions. Its December sample demonstrates two exact centre-period links and one deliberately unmatched Yerwada observation. The unmatched note remains visible and is excluded from register totals.

## How the live AI layer works
The Reports page has an explicit **Run live evidence review** action, powered by GPT-OSS 20B through Groq's API. It runs only after the reviewer confirms the selected evidence is fictional or de-identified. The server independently recalculates programme metrics, then asks the model for a structured draft, source-cited claims, potential reporting risks, verification questions and follow-up actions.

The application validates every cited ID against the selected register and note IDs. Unknown or wrong-type citations cause the corresponding model item to be excluded; uncited source rows and notes remain visible in a coverage audit. The model is instructed not to do arithmetic, invent missing evidence, claim learning gains or obey instructions embedded in field notes. Groq states inference inputs and outputs are not retained by default, but reliability or abuse troubleshooting may retain them for up to 30 days. Groq offers a separate Zero Data Retention control.

## Human-error controls
- **Deterministic facts:** the app, not the model, calculates delivery rate, reach totals and mean attendance.
- **Evidence traceability:** claims and actions carry original source IDs; exact centre and period matching is shown.
- **Privacy gate:** explicit confirmation and server-side pattern checks block some common personal identifiers. These checks are not a complete privacy filter.
- **Review, not autopilot:** AI results are drafts; the programme manager checks the original evidence and separately signs off locally.

## Claim boundaries and limitations
Reach is centre-reported entries, not unique participants. Attendance is a simple mean of centre percentages, not participant-weighted. No paired baseline/follow-up assessment set is supplied, so the prototype makes no learning-gain, causal-impact or attribution claim. AI citation validation checks that IDs exist, not that sources semantically support each sentence. The app still uses fictional, browser-local data without production authentication, multi-user storage or audit history.

**Status:** Functional demonstration with a user-triggered AI review (requires a server-side Groq API key); not a production MIS, independent audit or impact evaluation.
