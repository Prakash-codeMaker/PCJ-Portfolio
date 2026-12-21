(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.ImpactBriefCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MAX_RECORDS = 5000;
  const MAX_NOTES = 5000;
  const MAX_TASKS = 5000;
  const ID_PATTERN = /^[A-Z][A-Z0-9]{0,9}-[0-9]{3,8}$/;
  const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
  const NOTE_CATEGORIES = new Set([
    "Programme delivery",
    "Learning observation",
    "Data quality",
    "Safeguarding / concern"
  ]);

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function isValidDate(value) {
    if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
    const date = new Date(value + "T00:00:00Z");
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function parseCSV(input) {
    const text = String(input == null ? "" : input).replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    let closedQuote = false;
    let line = 1;
    let rowStartLine = 1;

    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      const next = text[i + 1];

      if (quoted) {
        if (char === '"' && next === '"') {
          field += '"';
          i += 1;
        } else if (char === '"') {
          quoted = false;
          closedQuote = true;
        } else {
          field += char;
          if (char === "\n") line += 1;
          else if (char === "\r") {
            if (next !== "\n") line += 1;
          }
        }
        continue;
      }

      if (closedQuote) {
        if (char === ",") {
          row.push(field);
          field = "";
          closedQuote = false;
        } else if (char === "\n" || char === "\r") {
          row.push(field);
          if (row.some(cell => String(cell).trim() !== "")) rows.push(row);
          row = [];
          field = "";
          closedQuote = false;
          if (char === "\r" && next === "\n") i += 1;
          line += 1;
          rowStartLine = line;
        } else if (char === " " || char === "\t") {
          // Whitespace after a closing quote is ignored.
        } else {
          throw new Error("Unexpected character after a closing quote on line " + line + ".");
        }
        continue;
      }

      if (char === '"') {
        if (field.trim() !== "") {
          throw new Error("Unexpected quote inside an unquoted field on line " + line + ".");
        }
        field = "";
        quoted = true;
      } else if (char === ",") {
        row.push(field);
        field = "";
      } else if (char === "\n" || char === "\r") {
        row.push(field);
        if (row.some(cell => String(cell).trim() !== "")) rows.push(row);
        row = [];
        field = "";
        if (char === "\r" && next === "\n") i += 1;
        line += 1;
        rowStartLine = line;
      } else {
        field += char;
      }
    }

    if (quoted) {
      throw new Error("Unclosed quoted field beginning near line " + rowStartLine + ".");
    }

    row.push(field);
    if (row.some(cell => String(cell).trim() !== "")) rows.push(row);
    return rows;
  }

  function validateRecord(input, options) {
    const value = isPlainObject(input) ? input : {};
    const settings = options || {};
    const errors = [];
    const centre = String(value.centre == null ? "" : value.centre).trim();
    const period = String(value.period == null ? "" : value.period).trim();
    const source = String(value.source == null ? "" : value.source).trim();

    function numeric(field, integer) {
      const raw = value[field];
      if (raw === "" || raw === null || raw === undefined) return NaN;
      const number = typeof raw === "number" ? raw : Number(String(raw).trim());
      if (!Number.isFinite(number)) return NaN;
      if (integer && !Number.isInteger(number)) return NaN;
      return number;
    }

    const planned = numeric("planned", true);
    const held = numeric("held", true);
    const reach = numeric("reach", true);
    const attendance = numeric("attendance", false);

    if (!centre) errors.push("Centre name is required.");
    else if (centre.length > 120) errors.push("Centre name must be 120 characters or fewer.");

    if (!period) errors.push("Reporting period is required.");
    else if (period.length > 40) errors.push("Reporting period must be 40 characters or fewer.");

    if (!source && !settings.allowMissingSource) errors.push("Source reference is required.");
    else if (source.length > 100) errors.push("Source reference must be 100 characters or fewer.");

    if (!Number.isInteger(planned) || planned < 0) errors.push("Planned sessions must be a non-negative whole number.");
    if (!Number.isInteger(held) || held < 0) errors.push("Sessions held must be a non-negative whole number.");
    if (Number.isInteger(planned) && Number.isInteger(held) && held > planned) {
      errors.push("Sessions held cannot exceed sessions planned.");
    }
    if (!Number.isInteger(reach) || reach < 0) errors.push("Reach entries must be a non-negative whole number.");
    if (!Number.isFinite(attendance) || attendance < 0 || attendance > 100) {
      errors.push("Attendance must be a number between 0 and 100.");
    }

    return {
      ok: errors.length === 0,
      errors,
      record: errors.length ? null : {
        id: typeof value.id === "string" ? value.id : undefined,
        centre,
        period,
        source,
        planned,
        held,
        reach,
        attendance
      }
    };
  }

  function aggregateRecords(records, period) {
    const source = Array.isArray(records) ? records : [];
    const selected = source.filter(record => period === "All periods" || record.period === period);
    const planned = selected.reduce((sum, record) => sum + record.planned, 0);
    const held = selected.reduce((sum, record) => sum + record.held, 0);
    const reach = selected.reduce((sum, record) => sum + record.reach, 0);
    const averageAttendance = selected.length
      ? selected.reduce((sum, record) => sum + record.attendance, 0) / selected.length
      : 0;

    return {
      rs: selected,
      planned,
      held,
      reach,
      avg: averageAttendance,
      delivery: planned > 0 ? (held / planned) * 100 : 0
    };
  }

  const MONTH_NUMBERS = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6,
    jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
    oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
  };
  function reportingPeriodOrdinal(value) {
    const text = String(value == null ? "" : value).trim();
    let match = /^(\d{4})[-/.](\d{1,2})(?:[-/.]\d{1,2})?$/.exec(text);
    if (match) { const year = Number(match[1]), month = Number(match[2]); if (month >= 1 && month <= 12) return year * 12 + month; }
    match = /^([A-Za-z]+)[\s-]+(\d{4})$/.exec(text);
    if (match) { const month = MONTH_NUMBERS[match[1].toLowerCase()]; if (month) return Number(match[2]) * 12 + month; }
    return null;
  }
  function listReportingPeriods(records) {
    const periods = [...new Set((Array.isArray(records) ? records : [])
      .map(record => String(record && record.period != null ? record.period : "").trim()).filter(Boolean))];
    return periods.sort((a, b) => {
      const aKey = reportingPeriodOrdinal(a), bKey = reportingPeriodOrdinal(b);
      if (aKey !== null && bKey !== null) return aKey - bKey || a.localeCompare(b);
      if (aKey !== null) return -1;
      if (bKey !== null) return 1;
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
    });
  }
  function buildPeriodTrend(records) {
    return listReportingPeriods(records).map(period => {
      const aggregate = aggregateRecords(records, period);
      return {
        period,
        centreCount: new Set(aggregate.rs.map(record => String(record.centre || "").trim().toLowerCase()).filter(Boolean)).size,
        planned: aggregate.planned,
        held: aggregate.held,
        reachEntries: aggregate.reach,
        deliveryPercent: Number(aggregate.delivery.toFixed(1)),
        meanAttendancePercent: Number(aggregate.avg.toFixed(1))
      };
    });
  }

  const IMPORT_ALIASES = {
    centre: ["centre", "center", "site", "centrename", "centername", "learningcentre", "learningcenter", "location", "programsite"],
    period: ["period", "month", "reportingperiod", "reportingmonth", "monthyear", "reportmonth"],
    planned: ["sessionsplanned", "planned", "plannedsessions", "targetsessions", "sessionstarget", "plannedsessioncount"],
    held: ["sessionsheld", "held", "sessionsdelivered", "completedsessions", "delivered", "actualsessions"],
    reach: ["reachentries", "reach", "reached", "beneficiaries", "peoplereached", "participantsreached", "participantcount"],
    attendance: ["attendance", "attendancepct", "attendancepercent", "attendancepercentage", "averageattendance", "avgattendance", "attendancerate"],
    source: ["source", "sourcereference", "sourceref", "reference", "filereference", "registerid", "evidencereference"]
  };

  function normalizeImportHeader(value) {
    return String(value == null ? "" : value).trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function suggestImportMapping(headers) {
    const normalized = (Array.isArray(headers) ? headers : []).map(normalizeImportHeader);
    const mapping = {};
    Object.keys(IMPORT_ALIASES).forEach(field => {
      const matches = normalized.reduce((found, header, index) =>
        IMPORT_ALIASES[field].includes(header) ? found.concat(index) : found, []);
      mapping[field] = matches.length === 1 ? matches[0] : -1;
    });
    return mapping;
  }

  function normalizeImportPeriod(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return MONTH_ABBREVIATIONS[value.getUTCMonth()] + " " + value.getUTCFullYear();
    }
    const raw = String(value == null ? "" : value).trim();
    if (!raw) return "";
    const monthNames = {
      january: "Jan", jan: "Jan", february: "Feb", feb: "Feb",
      march: "Mar", mar: "Mar", april: "Apr", apr: "Apr",
      may: "May", june: "Jun", jun: "Jun", july: "Jul", jul: "Jul",
      august: "Aug", aug: "Aug", september: "Sep", sep: "Sep", sept: "Sep",
      october: "Oct", oct: "Oct", november: "Nov", nov: "Nov",
      december: "Dec", dec: "Dec"
    };
    const named = raw.match(/^([A-Za-z]+)[ .,/\-]+(20\d{2})$/);
    if (named && monthNames[named[1].toLowerCase()]) return monthNames[named[1].toLowerCase()] + " " + named[2];
    const yearFirst = raw.match(/^(20\d{2})[-/](0?[1-9]|1[0-2])(?:[-/]\d{1,2})?$/);
    if (yearFirst) return MONTH_ABBREVIATIONS[Number(yearFirst[2]) - 1] + " " + yearFirst[1];
    const monthFirst = raw.match(/^(0?[1-9]|1[0-2])[-/](20\d{2})$/);
    if (monthFirst) return MONTH_ABBREVIATIONS[Number(monthFirst[1]) - 1] + " " + monthFirst[2];
    return raw;
  }

  function normalizeImportNumber(value, field) {
    if (value === null || value === undefined || value === "") return value;
    if (typeof value === "number" && Number.isFinite(value)) {
      return field === "attendance" && value > 0 && value <= 1 ? value * 100 : value;
    }
    let raw = String(value).trim().replace(/,/g, "");
    if (field === "attendance" && raw.endsWith("%")) raw = raw.slice(0, -1).trim();
    const number = Number(raw);
    if (!Number.isFinite(number)) return value;
    return field === "attendance" && number > 0 && number <= 1 ? number * 100 : number;
  }

  function prepareImportRows(rows, mapping, options) {
    const settings = options || {};
    const sourceRows = Array.isArray(rows) ? rows : [];
    const columnMap = isPlainObject(mapping) ? mapping : {};
    const headerIndex = Number.isInteger(settings.headerIndex) && settings.headerIndex >= 0 ? settings.headerIndex : 0;
    const errors = [];
    if (!sourceRows.length || headerIndex >= sourceRows.length) {
      return { ok: false, error: "Choose a valid header row.", accepted: [], issues: [] };
    }
    const headers = sourceRows[headerIndex].map(value => String(value == null ? "" : value).trim());
    const required = ["centre", "planned", "held", "reach", "attendance"];
    const missing = required.filter(field => !Number.isInteger(Number(columnMap[field])) || Number(columnMap[field]) < 0 || Number(columnMap[field]) >= headers.length);
    if (missing.length) {
      return { ok: false, error: "Map these required fields to spreadsheet columns: " + missing.join(", ") + ".", accepted: [], issues: [] };
    }
    const fallbackPeriod = normalizeImportPeriod(settings.fallbackPeriod) || "Nov 2026";
    const prefix = String(settings.sourcePrefix || "SPREADSHEET-IMPORT").replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 48) || "SPREADSHEET-IMPORT";
    const existingRecords = Array.isArray(settings.existingRecords) ? settings.existingRecords : [];
    if (existingRecords.length >= MAX_RECORDS) {
      return { ok: false, error: "This workspace already contains the maximum of 5,000 programme records.", accepted: [], issues: [] };
    }
    if (sourceRows.length - headerIndex - 1 > MAX_RECORDS) {
      return { ok: false, error: "This sheet has more than 5,000 data rows. Split it into smaller imports.", accepted: [], issues: [] };
    }
    const knownPairs = new Set(existingRecords.map(record =>
      String(record.centre || "").trim().toLowerCase() + "|" + normalizeImportPeriod(record.period).toLowerCase()
    ));
    const accepted = [];
    let blankRows = 0;
    sourceRows.slice(headerIndex + 1).forEach((row, offset) => {
      const line = headerIndex + offset + 2;
      if (!Array.isArray(row) || row.every(cell => String(cell == null ? "" : cell).trim() === "")) {
        blankRows += 1;
        return;
      }
      const read = field => {
        const index = Number(columnMap[field]);
        return Number.isInteger(index) && index >= 0 && index < row.length
          ? row[index] == null ? "" : row[index]
          : "";
      };
      const centre = String(read("centre")).trim();
      const period = normalizeImportPeriod(read("period")) || fallbackPeriod;
      const source = String(read("source") || (prefix + ":ROW-" + line)).trim();
      const checked = validateRecord({
        centre,
        period,
        planned: normalizeImportNumber(read("planned"), "planned"),
        held: normalizeImportNumber(read("held"), "held"),
        reach: normalizeImportNumber(read("reach"), "reach"),
        attendance: normalizeImportNumber(read("attendance"), "attendance"),
        source
      });
      if (!checked.ok) {
        errors.push("Row " + line + ": " + checked.errors.join(" "));
        return;
      }
      if (existingRecords.length + accepted.length >= MAX_RECORDS) {
        errors.push("Row " + line + ": workspace maximum of 5,000 programme records reached.");
        return;
      }
      const key = checked.record.centre.toLowerCase() + "|" + normalizeImportPeriod(checked.record.period).toLowerCase();
      if (knownPairs.has(key)) {
        errors.push("Row " + line + ": duplicate centre and reporting period; skipped to avoid double counting.");
        return;
      }
      knownPairs.add(key);
      accepted.push(checked.record);
    });
    return { ok: true, accepted, issues: errors, blankRows, headers };
  }

  function deriveSignals(records, notes, period) {
    const selectedPeriod = normalizeReportingPeriod(period);
    const selectedRecords = (Array.isArray(records) ? records : [])
      .filter(record => selectedPeriod === "All periods" || normalizeReportingPeriod(record.period) === selectedPeriod);
    const selectedNotes = (Array.isArray(notes) ? notes : []).filter(note => {
      if (selectedPeriod === "All periods") return true;
      if (!isValidDate(String(note.date || ""))) return false;
      const date = new Date(note.date + "T00:00:00Z");
      return MONTH_ABBREVIATIONS[date.getUTCMonth()] + " " + date.getUTCFullYear() === selectedPeriod;
    });
    const signals = [];

    const missingOutcome = selectedNotes.find(note => /missing|incomplete|not recorded/i.test(note.text));
    if (missingOutcome) {
      signals.push({
        id: "SIG-01",
        level: "attention",
        type: "DATA COMPLETENESS",
        title: "Outcome evidence is incomplete",
        text: "Some follow-up assessments are missing. Learning improvement cannot be estimated until records are matched.",
        why: "A field note explicitly mentions incomplete follow-up assessments.",
        source: missingOutcome.id,
        action: "Reconcile baseline and follow-up assessments",
        owner: "Learning lead"
      });
    }

    const disruption = selectedNotes.find(note => /cancelled|unavailable|disruption/i.test(note.text));
    if (disruption) {
      signals.push({
        id: "SIG-02",
        level: "watch",
        type: "DELIVERY CONTINUITY",
        title: "A delivery disruption needs closure",
        text: "A field update mentions cancelled sessions or an unavailable venue. Confirm whether activities were rescheduled.",
        why: "A field note describes a delivery constraint.",
        source: disruption.id,
        action: "Confirm rescheduled sessions with the centre",
        owner: "Programme manager"
      });
    }

    if (selectedRecords.some(record => record.attendance < 70)) {
      signals.push({
        id: "SIG-03",
        level: "watch",
        type: "PARTICIPATION",
        title: "Attendance below review threshold",
        text: "At least one centre reports attendance below 70%. Explore timing, access and register completeness before drawing conclusions.",
        why: "A centre-level attendance value is below the demo 70% review threshold.",
        source: "PROGRAMME-REGISTER",
        action: "Review attendance pattern with the centre",
        owner: "Centre coordinator"
      });
    }

    const seen = new Set();
    const duplicateFound = selectedRecords.some(record => {
      const key = String(record.centre).trim().toLocaleLowerCase() + "|" + String(record.period).trim().toLocaleLowerCase();
      if (seen.has(key)) return true;
      seen.add(key);
      return false;
    });

    if (duplicateFound) {
      signals.push({
        id: "SIG-04",
        level: "attention",
        type: "DATA INTEGRITY",
        title: "Duplicate centre-period records detected",
        text: "Multiple rows represent the same centre and reporting period. Reconcile them before aggregation.",
        why: "Repeated centre-period combinations exist in the programme register.",
        source: "PROGRAMME-REGISTER",
        action: "Reconcile duplicate register rows",
        owner: "Data coordinator"
      });
    }

    if (!signals.length) {
      signals.push({
        id: "SIG-00",
        level: "clear",
        type: "DATA QUALITY",
        title: "No open rule-based flags",
        text: "No configured check was triggered. This does not prove data completeness or programme effectiveness.",
        why: "No configured rule was triggered.",
        source: "WORKSPACE",
        action: "Schedule a periodic data review",
        owner: "Programme manager"
      });
    }

    return signals;
  }

  const FIELD_NOTE_THEMES = [
    {
      id: "delivery-access",
      label: "Delivery & access",
      category: "Programme delivery",
      terms: ["cancelled", "canceled", "venue", "room", "unavailable", "rescheduled", "reschedule", "transport", "weather", "disruption", "schedule", "session moved"]
    },
    {
      id: "data-completeness",
      label: "Data completeness & quality",
      category: "Data quality",
      terms: ["missing", "incomplete", "not recorded", "duplicate", "mismatch", "unmatched", "baseline", "follow-up", "assessment", "register", "spreadsheet", "source reference"]
    },
    {
      id: "learning-evidence",
      label: "Learning observations",
      category: "Learning observation",
      terms: ["reading", "learning", "comprehension", "progress", "literacy", "score", "assessment", "skill"]
    },
    {
      id: "participation",
      label: "Participation & attendance",
      category: "Participation",
      terms: ["attendance", "absent", "absence", "turnout", "participation", "participant", "enrolment", "enrollment"]
    },
    {
      id: "safeguarding-inclusion",
      label: "Safeguarding & inclusion",
      category: "Safeguarding / concern",
      terms: ["safeguarding", "safety", "unsafe", "harm", "protection", "bullying", "disability", "barrier", "discrimination", "concern"]
    }
  ];

  const MONTH_ABBREVIATIONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function normalizeReportingPeriod(value) {
    const match = String(value || "").trim().match(/^([A-Za-z]+)\s+(\d{4})$/);
    if (!match) return String(value || "").trim();
    const month = MONTH_ABBREVIATIONS.find(item => item.toLowerCase() === match[1].slice(0, 3).toLowerCase());
    return month ? month + " " + match[2] : String(value).trim();
  }

  function synthesizeFieldNotes(notes, records, period) {
    const sourceNotes = Array.isArray(notes) ? notes : [];
    const sourceRecords = Array.isArray(records) ? records : [];
    const selectedPeriod = normalizeReportingPeriod(period);
    const selectedNotes = sourceNotes.filter(note => {
      if (selectedPeriod === "All periods") return true;
      if (!isValidDate(String(note.date || ""))) return false;
      const date = new Date(note.date + "T00:00:00Z");
      return MONTH_ABBREVIATIONS[date.getUTCMonth()] + " " + date.getUTCFullYear() === selectedPeriod;
    });

    const grouped = new Map();
    selectedNotes.forEach(note => {
      const text = (String(note.text || "") + " " + String(note.category || "")).toLowerCase();
      let best = null;
      FIELD_NOTE_THEMES.forEach(theme => {
        let score = theme.category === note.category ? 3 : 0;
        theme.terms.forEach(term => {
          if (text.includes(term)) score += 1;
        });
        if (score > 0 && (!best || score > best.score)) best = { theme, score };
      });

      const theme = best ? best.theme : {
        id: "other-observations",
        label: "Other observations",
        category: null,
        terms: []
      };
      if (!grouped.has(theme.id)) grouped.set(theme.id, { id: theme.id, label: theme.label, notes: [] });

      const relatedRecords = sourceRecords.filter(record =>
        String(record.centre || "").trim().toLowerCase() === String(note.centre || "").trim().toLowerCase() &&
        (selectedPeriod === "All periods" || normalizeReportingPeriod(record.period) === selectedPeriod)
      );
      grouped.get(theme.id).notes.push({
        id: String(note.id || ""),
        centre: String(note.centre || ""),
        date: String(note.date || ""),
        category: String(note.category || ""),
        text: String(note.text || ""),
        registerRecords: relatedRecords.map(record => ({
          id: String(record.id || ""),
          period: String(record.period || ""),
          planned: record.planned,
          held: record.held,
          reach: record.reach,
          attendance: record.attendance,
          source: String(record.source || "")
        }))
      });
    });

    const themes = Array.from(grouped.values()).map(theme => ({
      id: theme.id,
      label: theme.label,
      noteCount: theme.notes.length,
      notes: theme.notes
    })).sort((a, b) => b.noteCount - a.noteCount || a.label.localeCompare(b.label));

    return {
      period: selectedPeriod,
      noteCount: selectedNotes.length,
      themes,
      method: "Keyword-assisted grouping with category hints. This is an organising aid, not an AI judgement or verified finding."
    };
  }

  function validateWorkspace(input) {
    const errors = [];
    if (!isPlainObject(input)) return { ok: false, errors: ["Backup must contain a JSON object."], workspace: null };

    const records = input.records;
    const notes = input.notes;
    const tasks = input.tasks;

    if (!Array.isArray(records)) errors.push("Backup records must be an array.");
    if (!Array.isArray(notes)) errors.push("Backup notes must be an array.");
    if (!Array.isArray(tasks)) errors.push("Backup tasks must be an array.");
    if (errors.length) return { ok: false, errors, workspace: null };

    if (records.length > MAX_RECORDS) errors.push("Backup exceeds the maximum of " + MAX_RECORDS + " programme records.");
    if (notes.length > MAX_NOTES) errors.push("Backup exceeds the maximum of " + MAX_NOTES + " field notes.");
    if (tasks.length > MAX_TASKS) errors.push("Backup exceeds the maximum of " + MAX_TASKS + " actions.");
    if (errors.length) return { ok: false, errors, workspace: null };

    const safeRecords = records.map((record, index) => {
      const checked = validateRecord(record);
      if (!checked.ok) errors.push("Record " + (index + 1) + ": " + checked.errors.join(" "));
      if (!isPlainObject(record) || !ID_PATTERN.test(String(record.id || ""))) {
        errors.push("Record " + (index + 1) + " has an invalid record ID.");
      }
      return checked.ok && isPlainObject(record) && ID_PATTERN.test(String(record.id || ""))
        ? Object.assign({}, checked.record, { id: String(record.id) })
        : null;
    });

    const safeNotes = notes.map((note, index) => {
      if (!isPlainObject(note)) {
        errors.push("Field note " + (index + 1) + " is not a valid object.");
        return null;
      }
      const id = String(note.id || "");
      const centre = String(note.centre || "").trim();
      const text = String(note.text || "").trim();
      const date = String(note.date || "");
      const category = String(note.category || "");
      if (!ID_PATTERN.test(id) || !id.startsWith("NOTE-")) errors.push("Field note " + (index + 1) + " has an invalid ID.");
      if (!centre || centre.length > 120) errors.push("Field note " + (index + 1) + " has an invalid centre name.");
      if (!text || text.length > 3000) errors.push("Field note " + (index + 1) + " has invalid observation text.");
      if (!isValidDate(date)) errors.push("Field note " + (index + 1) + " has an invalid date.");
      if (!NOTE_CATEGORIES.has(category)) errors.push("Field note " + (index + 1) + " has an invalid category.");
      return errors.some(message => message.startsWith("Field note " + (index + 1) + " "))
        ? null
        : { id, centre, text, date, category };
    });

    const safeTasks = tasks.map((task, index) => {
      if (!isPlainObject(task)) {
        errors.push("Action " + (index + 1) + " is not a valid object.");
        return null;
      }
      const id = String(task.id || "");
      const title = String(task.title || "").trim();
      const owner = String(task.owner || "").trim();
      const due = String(task.due || "");
      const source = String(task.source || "").trim();
      if (!ID_PATTERN.test(id) || !id.startsWith("ACT-")) errors.push("Action " + (index + 1) + " has an invalid ID.");
      if (!title || title.length > 180) errors.push("Action " + (index + 1) + " has an invalid title.");
      if (!owner || owner.length > 120) errors.push("Action " + (index + 1) + " has an invalid owner.");
      if (!isValidDate(due)) errors.push("Action " + (index + 1) + " has an invalid due date.");
      if (source.length > 100) errors.push("Action " + (index + 1) + " has an invalid source reference.");
      if (typeof task.done !== "boolean") errors.push("Action " + (index + 1) + " must have a boolean completion state.");
      return errors.some(message => message.startsWith("Action " + (index + 1) + " "))
        ? null
        : { id, title, owner, due, source, done: task.done };
    });

    let review = null;
    if (input.review != null) {
      if (!isPlainObject(input.review)) {
        errors.push("Review metadata must be an object.");
      } else {
        const reviewer = String(input.review.reviewer || "").trim();
        const date = String(input.review.date || "");
        if (!reviewer || reviewer.length > 120 || !isValidDate(date)) {
          errors.push("Review metadata is incomplete or invalid.");
        } else {
          review = { reviewer, date };
        }
      }
    }

    const uniqueIds = new Set();
    safeRecords.concat(safeNotes, safeTasks).forEach(item => {
      if (!item) return;
      if (uniqueIds.has(item.id)) errors.push("Backup contains a duplicate ID: " + item.id + ".");
      uniqueIds.add(item.id);
    });

    if (errors.length) return { ok: false, errors, workspace: null };
    return {
      ok: true,
      errors: [],
      workspace: {
        version: 5,
        records: safeRecords,
        notes: safeNotes,
        tasks: safeTasks,
        review
      }
    };
  }

  return {
    parseCSV,
    validateRecord,
    aggregateRecords,
    listReportingPeriods,
    buildPeriodTrend,
    deriveSignals,
    synthesizeFieldNotes,
    suggestImportMapping,
    normalizeImportPeriod,
    prepareImportRows,
    validateWorkspace,
    isValidDate
  };
});