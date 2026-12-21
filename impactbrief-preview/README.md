# ImpactBrief

**An evidence-first monthly reporting workspace with live AI-assisted scrutiny for a fictional community reading programme.**

ImpactBrief helps NGO programme managers combine centre registers and field notes, inspect evidence gaps, prepare a monthly brief and assign follow-up actions. The prototype is designed around a simple rule: the application owns the numbers; AI helps the human ask better questions about the evidence.

## Run locally

The application runs as a Node.js service. For a local setup, use Node.js 22 or later:

```bash
cd impactbrief-preview
npm install
npm start
```

The server requires `DATABASE_URL`, `SESSION_SECRET` (at least 32 characters) and `APP_ORIGIN`. First-owner setup also requires a temporary `IMPACTBRIEF_SETUP_TOKEN` and `IMPACTBRIEF_SETUP_EXPIRES_AT`. Live AI review additionally requires the server-only `GROQ_API_KEY`. Set these in your shell or deployment environment; the project does not load a local `.env` file. Never put secrets in browser JavaScript or commit them to Git.

The active Render deployment is https://impactbrief-groq-live.onrender.com/. The service hosts the static interface, collaboration API and AI review API in one Node process. The CI workflow runs the unit tests and checks the browser/server JavaScript syntax.

## The key demonstration

1. Open **Trust & methodology** and click **Reset fictional demo** to return to the seeded November workspace.
2. Open **Centre records** and download **Sample Excel workbook**.
3. Import the workbook and select **Monthly Register**. The header row is row 2. Correct any suggested mappings and preview the two rows before confirming.
4. Select **December 2026** in the top period filter.
5. Open **Review points**. Two field notes link to the imported Aundh and Pashan rows by exact centre name and reporting period. A third Yerwada note is intentionally unmatched.
6. Open **Reports**. Read the calculated metrics and the evidence-linkage summary. Confirm the de-identification checkbox, then click **Run live evidence review**.
7. Inspect the AI draft, source citations, rejected-item count, uncited-source list, potential risks and verification questions. Create a follow-up action from an AI suggestion or export the review JSON.
8. Review the original evidence, then use the separate local human-review checkpoint. The checkpoint is a self-attestation, not independent verification.

All names and figures in the walkthrough are fictional. The two December register rows represent 22 planned sessions, 20 sessions held, 69 centre-reported reach entries, and a simple mean attendance of 83%. The Yerwada note has no matching register row and is not included in those totals.

## Main workflow

1. **Capture:** add centre-level register rows manually or import CSV/Excel.
2. **Validate:** inspect invalid values, blank rows and duplicate centre-period combinations before import.
3. **Interpret:** review deterministic quality flags and keyword-assisted note themes.
4. **Cross-check:** link a note only when the exact centre name and reporting period match.
5. **Scrutinise with AI:** request a structured review of the selected period; inspect possible contradictions, missing evidence, risky interpretations and suggested follow-up.
6. **Communicate:** prepare a report with definitions, original source IDs, unmatched notes and optional AI scrutiny clearly labelled as a draft.
7. **Follow through:** create owned actions that keep a source note or register ID.

## Shared workspaces, authentication and access

- The collaboration service uses a separate ImpactBrief PostgreSQL database. Existing projects and databases are not reused.
- First-owner setup is restricted by a short-lived one-time setup token. Subsequent accounts are created only through invitations.
- Passwords are stored as scrypt hashes. Session identifiers and invitation tokens are stored as keyed hashes using a server-side session secret; browser sessions use Secure, HttpOnly and SameSite cookies.
- Workspace roles are enforced by API routes: owner, admin, editor and viewer. The editor interface is not the security boundary; the server checks every protected request.
- Shared state is versioned with optimistic concurrency. When two people edit the same version, the later write is rejected and the user is prompted to reload rather than silently overwriting another person's work.
- Audit entries record the actor, timestamp, version, affected item IDs, create/update/delete action, and changed field names. They do not store old/new values, observation text, titles, reviewer names or other record contents. The application database role can append and read audit rows but cannot update or delete them.
- Invitation delivery is manual: an owner or administrator creates a single-use link and shares it privately. Links expire after seven days. Email delivery, account recovery, multi-factor authentication, member removal, role changes and formal data-retention workflows are not yet implemented.
- All workspace members can read all centre registers, field notes, follow-up actions and reviewer/date self-attestation metadata. Editors can change these records; viewers are read-only; owners and administrators can invite teammates and inspect audit history. There are no per-centre or per-record visibility controls.
- Original CSV/Excel files are parsed in the browser and are not uploaded. Only the parsed rows a user confirms importing are saved to the shared database. Owners can download an AES-256-GCM encrypted workspace recovery file, protected by a locally-derived PBKDF2-SHA256 passphrase key. It contains programme records, field notes, follow-up actions and review metadata for that workspace only; it excludes accounts, memberships, invitations, audit history and schema. Restores are restricted to the same workspace ID, require the current workspace version and append a metadata-only audit event. Browser cache is cleared on sign-out.
- A live AI review is a separate, explicit action. It sends only the selected reporting period's register rows and field notes to the ImpactBrief server and Groq. The AI response currently remains in that browser session and is not saved to the shared database for other members.
- A first-owner setup always starts from the app's fictional seed workspace; it does not silently import stale browser-local data from an earlier account. Each session is bound to exactly one workspace. Users who belong to multiple workspaces can switch in Team & Access; server-side queries and authorization are scoped to the selected membership.
- This initial collaboration release is suitable for controlled testing with fictional or de-identified data, not sensitive participant records.

## Period trends and 2027-ready reporting

- Reporting-period choices are derived from records in the workspace rather than being hard-coded to the sample months.
- Recognised month labels and ISO month keys are ordered chronologically across year boundaries; custom period labels remain available after recognised calendar periods.
- The Trends view summarises deterministic delivery rate, mean attendance, centre count and reach entries. It shows the latest 12 periods as a chart, a 24-period table, and a CSV export of the complete series.
- Trend descriptions are limited to recorded activity and reach. They do not imply learning gains, unique participants, effectiveness or causal impact.

## Live AI architecture

- **Model:** OpenAI GPT-OSS 20B served by Groq (`openai/gpt-oss-20b`).
- **Trigger:** the model is called only after a user actively presses the report review button and confirms that the selected evidence is fictional or properly de-identified. It is not an automatic background process or an open-ended chatbot.
- **Server-side execution:** the browser sends the selected reporting period, selected register rows and field notes to `/api/ai-review`. The Render-hosted Node service calls `https://api.groq.com/openai/v1/chat/completions`; `GROQ_API_KEY` remains server-side and is never shipped to the browser.
- **Independent arithmetic:** the server validates each row and recomputes sessions planned/held, delivery rate, reach entries and simple-mean attendance. The model is explicitly instructed not to calculate or restate totals. The application displays its own deterministic metrics separately.
- **Structured response:** Groq's strict JSON-schema mode constrains a bounded JSON object with a draft summary, source-cited claims, potential findings, suggested actions, open questions and limitations. Zod validates the returned object again before it is reconciled with source IDs.
- **Citation reconciliation:** the server checks every source ID against the selected register/note IDs, requires a citation for every displayed claim/finding/action, rejects an item with unknown or wrong-type IDs and reports records/notes that the model did not cite. This checks that an ID exists; it does not prove the source semantically supports the sentence.
- **Prompt protection:** model instructions treat field-note content as untrusted data and ignore any commands embedded in it. A fixed structured output shape and low sampling temperature reduce variability, but do not guarantee correctness.
- **Data handling:** shared workspace records are stored in the dedicated ImpactBrief PostgreSQL database. AI review payloads are sent from the server to Groq only after a user chooses the review action. Groq states inference inputs and outputs are not retained by default, but reliability or abuse troubleshooting may retain them for up to 30 days. Groq offers a separate Zero Data Retention setting. Review the current Groq Data Controls and terms; do not send real sensitive or identifiable participant data.
- **Data minimisation:** only the selected period is sent, with bounded limits of 150 register rows and 60 notes per review. Workbooks are still parsed locally; they are not uploaded as files.
- **Error handling:** the endpoint checks origin, limits the request body, applies a best-effort per-instance request limit, screens for likely email/mobile/12-digit identity patterns, has a timeout, and returns a safe error without changing workspace records.
- **Free-plan limits:** Groq currently lists GPT-OSS 20B Free Plan limits of 30 requests/minute, 1,000 requests/day, 8,000 tokens/minute and 200,000 tokens/day. Limits can change and may vary by account. The app also applies a best-effort 4-request/minute per-instance limit; neither limit is an uptime guarantee.
- **No auto-approval:** AI suggestions are drafts. The human reviewer must inspect the original register and note before sharing. The app's local review sign-off is not an independent audit.

## Evidence and calculation rules

- Delivery rate = total sessions held divided by total sessions planned.
- Mean attendance = simple mean of centre-level percentages. It is not participant-weighted because participant-level attendance denominators are not supplied.
- Reach is a sum of centre-reported entries. It is not deduplicated and must not be described as unique participants.
- A note links to a register row only when exact centre name and reporting period match. Unmatched notes remain visible and are not folded into register totals.
- Field notes are also grouped with an explicit keyword/category dictionary. This is an organising aid, not an LLM judgement, verified finding, prevalence estimate or impact assessment.
- No learning gain, causal impact or attribution claim is calculated without matched, comparable outcome data.

## Spreadsheet import

- Supports `.csv`, `.xlsx`, `.xls`, `.xlsm` and `.xlsb` files, up to 5 MB each.
- Excel workbooks are parsed in the browser with the pinned SheetJS Community Edition 0.20.3 browser script (Apache-2.0). The workbook is not uploaded to the application server.
- Choose one worksheet at a time, select the header row, inspect suggested mappings and preview rows before confirming import.
- Formula cells use saved/cached values; recalculate formulas in Excel before import if the workbook has changed. Macros are not executed.

## Privacy and security boundaries

- All demo data is fictional. For any external AI review, use fictional or appropriately de-identified data only. Do not add names, contact details, health information or identifiable participant stories.
- The consent checkbox is an explicit user confirmation, not a legal basis or a full privacy review.
- The server checks for common email, Indian mobile and 12-digit identity-like number patterns. Pattern matching is not a complete privacy filter and can miss personal data or produce false positives.
- The no-prompt-training routing request is not equivalent to guaranteed zero data retention. Review the current gateway/provider terms and organisational policy before real-world use.
- The per-instance request limit is best-effort and is not a distributed abuse-control system.
- Shared workspace records are stored in the dedicated ImpactBrief PostgreSQL database; a browser-local copy is retained for continuity and JSON backup export. The server validates all state writes and uses version checks to reject stale updates.
- Authentication is invitation-only. Passwords are scrypt-hashed; session and invitation tokens are stored as HMAC hashes using a server-side secret; browser session cookies are Secure, HttpOnly and SameSite=Lax.
- Workspace roles (owner, admin, editor and viewer) are enforced by the API. Owners and administrators can view metadata-only audit history; only the owner can change a member's role or remove a member. Member removal revokes that member's sessions for the workspace and invalidates pending invitations to the same address. Editors can update workspace content; viewers are read-only.
- A manual Neon snapshot is available as a database-level recovery point. A scheduled Neon Function queries the branch-injected DATABASE_URL in a repeatable-read, read-only transaction and writes a gzip-compressed logical export of account records, workspace memberships, workspace state, invitation hashes and audit events to a private Neon Object Storage bucket each day. It omits app_sessions so recovery requires fresh sign-in. The function retains 30 days of daily objects and uses a storage-scoped credential. This is separate from Postgres storage but remains in the same Neon project and Singapore region; it is not an independent-provider/off-region copy. Neon injects DATABASE_URL and branch-scoped storage credentials into the function runtime; the job reads directly from Postgres and does not route database contents through the Render web service. The current Free plan includes 5 GB of object storage and scheduled Neon Functions. The manual browser-encrypted backup remains workspace-scoped.
- The isolated Neon snapshot restore drill has verified recovery of all seven application tables and their database constraints on a separate test branch; the live branch was not replaced. A full logical-data import rehearsal remains to be done after real owner/workspace data exists.
- This is still a controlled-testing release. Email delivery, account recovery, MFA, ownership transfer, finer-grained centre/record permissions, formal retention/deletion workflows, distributed rate limiting, independent off-region backup, monitoring and incident response are not yet implemented.
- Keep all records fictional or appropriately de-identified until security/privacy review and field testing are complete.

## AI limitations and human review

The model can miss a contradiction, misread an observation, overstate a source, or return an incomplete review. Source-ID validation proves only that the cited ID exists in the selected input; it does not prove the cited source entails the claim. The review's uncovered-source list and rejected-item count are prompts for human inspection, not scores of accuracy. Verify every statement, ask the centre team when a source is unclear, and keep unsupported claims out of the final report.

## Prototype status

This is a functional, invitation-only multi-user prototype with shared PostgreSQL workspaces, server-enforced roles, versioned synchronisation and audit metadata, alongside the live user-triggered AI evidence-review endpoint. It remains a controlled-testing release, not a production NGO MIS, independent verification service, impact evaluation or replacement for programme-manager judgement.


## Walkthrough requests and prospect inbox

- The public landing page includes an organisation-level walkthrough request form. It intentionally collects no phone numbers, participant details, case narratives or uploaded files.
- Requests require same-origin submission, explicit contact consent, bounded field validation, a honeypot and a best-effort per-IP rate limit. No prospect data is sent to an AI provider.
- Public requests are stored in the `public_enquiries` table. The first account created through the one-time owner bootstrap is also registered in `platform_admins`; only that platform administrator can view or update the global prospect inbox. Ordinary workspace owners and administrators cannot see other organisations' enquiries.
- The platform administrator can mark requests new, reviewing, qualified, contacted, not a fit or closed, and add private internal notes. Changes are added to the current workspace's metadata-only audit history.
- The scheduled logical backup includes `platform_admins` and `public_enquiries`. The additive schema change is documented in `migrations/001_public_enquiries.sql`.
- Form submission gives an on-screen confirmation. It does not imply email delivery or automatic calendar booking; the platform administrator reviews the request and follows up using the supplied work email.
