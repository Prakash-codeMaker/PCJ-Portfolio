# Two-minute demo walkthrough

**Before recording:** Open **Trust & methodology** and click **Reset fictional demo** so the browser starts from the fictional November workspace. Keep the sample Excel workbook ready to download.

**0:00-0:15 — Problem and workspace**  
"Impact reporting joins spreadsheet numbers with field observations. ImpactBrief keeps these together and makes the source trail visible. All data here is fictional."

**0:15-0:40 — Import the register**  
"Open Centre records, download the sample workbook and import the Monthly Register sheet. The headers are on row two. I check the suggested mappings, inspect the validation preview and confirm the two rows. The workbook is parsed in the browser; it is not uploaded."

**0:40-0:55 — Show the evidence gap**  
"Select December 2026. Two field notes now match the Aundh and Pashan register rows by exact centre and period. The Yerwada note has no matching row, so it remains a visible gap and is not included in the figures."

**0:55-1:30 — Run live AI scrutiny**  
"Open Reports. The programme totals are calculated by the application, not the model. I confirm that the data is fictional or de-identified, then run the live review. GPT-OSS 20B via Groq returns a structured draft, cited statements, possible contradictions, questions for the centre and follow-up actions. ImpactBrief checks that the citation IDs exist and reports any uncited sources or rejected items."

**1:30-1:48 — Turn a finding into follow-up**  
"I inspect the suggested action, create it in the action register and keep its source note reference. Nothing is automatically approved or written back into programme data."

**1:48-2:00 — Trust and limits**  
"AI output is only a draft. The source-ID check does not prove that a citation supports a sentence. Reach is not unique people, attendance is not participant-weighted and no learning gain is claimed. A human checks the original source before sharing."

**Recording fallback:** If the live review endpoint reports that GROQ_API_KEY is not configured or Groq’s free rate limit has been reached, do not pretend the AI ran. Show the deterministic checks. Live inference requires a Groq Free Plan API key stored only as the Vercel project’s Production environment variable named GROQ_API_KEY.
