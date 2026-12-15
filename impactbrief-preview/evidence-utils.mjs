const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const FULL_MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export function normalizeReportingPeriod(value) {
  const text = String(value ?? "").trim();
  let match = text.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (match) {
    const index = MONTHS.findIndex((month, i) =>
      month.toLowerCase() === match[1].slice(0, 3).toLowerCase() ||
      FULL_MONTHS[i].toLowerCase() === match[1].toLowerCase()
    );
    if (index >= 0) return MONTHS[index] + " " + match[2];
  }
  match = text.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/);
  if (match) {
    const month = Number(match[2]);
    if (month >= 1 && month <= 12) return MONTHS[month - 1] + " " + match[1];
  }
  match = text.match(/^(\d{1,2})\/(\d{4})$/);
  if (match) {
    const month = Number(match[1]);
    if (month >= 1 && month <= 12) return MONTHS[month - 1] + " " + match[2];
  }
  return text;
}

export function periodFromDate(value) {
  const text = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return "";
  const date = new Date(text + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) return "";
  return MONTHS[date.getUTCMonth()] + " " + date.getUTCFullYear();
}

export function findSensitivePatterns(value) {
  const text = String(value ?? "");
  const risks = [];
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) risks.push("email address");
  if (/(?:\+?91[\s-]?)?[6-9]\d{9}\b/.test(text)) risks.push("possible Indian mobile number");
  if (/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/.test(text)) risks.push("12-digit identity-like number");
  return [...new Set(risks)];
}

function isFiniteInRange(value, minimum, maximum) {
  return typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum;
}

export function prepareEvidenceSnapshot(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("The evidence request must be an object.");
  const period = String(input.period ?? "").trim();
  if (!period || period.length > 30) throw new Error("Choose a valid reporting period.");
  if (!Array.isArray(input.records) || !Array.isArray(input.notes)) throw new Error("The evidence lists are missing.");
  if (input.records.length > 150) throw new Error("This AI review is limited to 150 register rows. Filter to one reporting period or review a smaller batch.");
  if (input.notes.length > 60) throw new Error("This AI review is limited to 60 field notes. Review a smaller batch.");
  const allPeriods = period === "All periods";
  const selectedPeriod = allPeriods ? "All periods" : normalizeReportingPeriod(period);

  const recordIds = new Set();
  const records = [];
  for (const raw of input.records) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("A register row is malformed.");
    const id = String(raw.id ?? "").trim();
    const centre = String(raw.centre ?? "").trim();
    const rowPeriod = normalizeReportingPeriod(raw.period);
    const source = String(raw.source ?? "").trim();
    if (!/^REG-[A-Za-z0-9-]{1,56}$/.test(id) || recordIds.has(id)) throw new Error("A register row has a missing, duplicate or invalid source ID.");
    if (!centre || centre.length > 120 || !rowPeriod || rowPeriod.length > 40 || !source || source.length > 100) throw new Error("A register row is missing its centre, period or source reference.");
    if (!isFiniteInRange(raw.planned, 0, 10000000) ||
        !isFiniteInRange(raw.held, 0, 10000000) || raw.held > raw.planned ||
        !isFiniteInRange(raw.reach, 0, 100000000) ||
        !isFiniteInRange(raw.attendance, 0, 100)) {
      throw new Error("A register row contains invalid values. Check planned, held, reach and attendance fields before AI review.");
    }
    recordIds.add(id);
    if (allPeriods || rowPeriod === selectedPeriod) {
      records.push({ id, centre, period: rowPeriod, planned: raw.planned, held: raw.held, reach: raw.reach, attendance: raw.attendance, source });
    }
  }

  const noteIds = new Set();
  const notes = [];
  for (const raw of input.notes) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("A field note is malformed.");
    const id = String(raw.id ?? "").trim();
    const centre = String(raw.centre ?? "").trim();
    const date = String(raw.date ?? "").trim();
    const category = String(raw.category ?? "").trim();
    const text = String(raw.text ?? "").trim();
    if (!/^NOTE-[A-Za-z0-9-]{1,56}$/.test(id) || noteIds.has(id)) throw new Error("A field note has a missing, duplicate or invalid source ID.");
    if (!centre || centre.length > 120 || !date || !periodFromDate(date) || !category || category.length > 80 || !text || text.length > 3000) {
      throw new Error("A field note is missing a valid centre, date, category or observation.");
    }
    noteIds.add(id);
    if (allPeriods || periodFromDate(date) === selectedPeriod) {
      notes.push({ id, centre, date, period: periodFromDate(date), category, text });
    }
  }

  if (!records.length && !notes.length) throw new Error("There are no records or field notes in this reporting period to review.");
  const selectedSourceIds = new Set([...records.map(row => row.id), ...notes.map(note => note.id)]);
  if (selectedSourceIds.size !== records.length + notes.length) throw new Error("Source IDs must be unique across this review.");

  const linkedByNote = new Map();
  const unmatchedNoteIds = [];
  for (const note of notes) {
    const related = records.filter(record =>
      record.centre.trim().toLocaleLowerCase() === note.centre.trim().toLocaleLowerCase() &&
      record.period === note.period
    );
    linkedByNote.set(note.id, related);
    if (!related.length) unmatchedNoteIds.push(note.id);
  }

  const planned = records.reduce((sum, row) => sum + row.planned, 0);
  const held = records.reduce((sum, row) => sum + row.held, 0);
  const reach = records.reduce((sum, row) => sum + row.reach, 0);
  const meanAttendance = records.length
    ? records.reduce((sum, row) => sum + row.attendance, 0) / records.length
    : 0;
  const duplicateGroups = new Set();
  const seenPairs = new Set();
  for (const row of records) {
    const key = row.centre.trim().toLocaleLowerCase() + "|" + row.period;
    if (seenPairs.has(key)) duplicateGroups.add(key);
    seenPairs.add(key);
  }

  const notesForModel = notes.map(note => ({
    ...note,
    linkedRegisterRows: (linkedByNote.get(note.id) || []).map(record => ({
      id: record.id,
      source: record.source,
      period: record.period,
      planned: record.planned,
      held: record.held,
      reach: record.reach,
      attendance: record.attendance
    }))
  }));
  return {
    period: selectedPeriod,
    records,
    notes: notesForModel,
    sourceIds: selectedSourceIds,
    recordIds: new Set(records.map(row => row.id)),
    noteIds: new Set(notes.map(note => note.id)),
    metrics: {
      period: selectedPeriod,
      registerRows: records.length,
      fieldNotes: notes.length,
      sessionsPlanned: planned,
      sessionsHeld: held,
      deliveryRatePercent: planned > 0 ? Number(((held / planned) * 100).toFixed(1)) : 0,
      reachEntries: reach,
      meanAttendancePercent: Number(meanAttendance.toFixed(1)),
      registerLinkedNotes: notes.length - unmatchedNoteIds.length,
      unmatchedNotes: unmatchedNoteIds.length,
      unmatchedNoteIds,
      duplicateCentrePeriodGroups: duplicateGroups.size
    }
  };
}

function filterCitations(item, allowedIds, requiredType) {
  const given = Array.isArray(item?.sourceIds) ? item.sourceIds.map(value => String(value)) : [];
  const unknown = given.filter(id => !allowedIds.has(id));
  const mismatched = requiredType
    ? given.filter(id => requiredType === "register" ? !id.startsWith("REG-") : !id.startsWith("NOTE-"))
    : [];
  const valid = [...new Set(given)].filter(id => allowedIds.has(id) && !mismatched.includes(id));
  return { valid, invalidCount: unknown.length + mismatched.length };
}

export function reconcileAIReview(review, snapshot) {
  let invalidCitationCount = 0;
  let rejectedItemCount = 0;
  const keep = (item, requiredType = null) => {
    const citations = filterCitations(item, snapshot.sourceIds, requiredType);
    invalidCitationCount += citations.invalidCount;
    if (!citations.valid.length || citations.invalidCount) {
      rejectedItemCount += 1;
      return null;
    }
    return { ...item, sourceIds: citations.valid };
  };

  const draftSummary = keep(review.draftSummary);
  const claims = (review.claims || []).map(item => keep(item,
    item.kind === "register_fact" ? "register" :
    item.kind === "field_observation" ? "note" : null
  )).filter(Boolean);
  const findings = (review.findings || []).map(item => keep(item)).filter(Boolean);
  const actions = (review.actions || []).map(item => keep(item)).filter(Boolean);

  const citedIds = new Set();
  for (const item of [draftSummary, ...claims, ...findings, ...actions]) {
    if (item) item.sourceIds.forEach(id => citedIds.add(id));
  }
  const uncitedRegisterIds = [...snapshot.recordIds].filter(id => !citedIds.has(id));
  const uncitedNoteIds = [...snapshot.noteIds].filter(id => !citedIds.has(id));

  return {
    review: {
      draftSummary,
      claims,
      findings,
      actions,
      openQuestions: review.openQuestions || [],
      limitations: review.limitations || []
    },
    audit: {
      totalSourceCount: snapshot.sourceIds.size,
      citedSourceCount: citedIds.size,
      citationCoveragePercent: snapshot.sourceIds.size
        ? Math.round(citedIds.size / snapshot.sourceIds.size * 100)
        : 0,
      invalidCitationCount,
      rejectedItemCount,
      uncitedRegisterIds,
      uncitedNoteIds,
      allDisplayedCitationsResolve: invalidCitationCount === 0
    }
  };
}
