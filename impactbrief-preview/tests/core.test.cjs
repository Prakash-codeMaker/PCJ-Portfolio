"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../core.js");

test("reporting periods sort chronologically across years and retain custom labels", () => {
  const records = [
    { period: "Dec 2026" }, { period: "Jan 2027" }, { period: "Nov 2026" },
    { period: "2027-02" }, { period: "Partner Cycle A" }, { period: "Jan 2027" }
  ];
  assert.deepEqual(Core.listReportingPeriods(records), ["Nov 2026", "Dec 2026", "Jan 2027", "2027-02", "Partner Cycle A"]);
});
test("period trends use application-calculated totals and defined attendance means", () => {
  const records = [
    { centre: "A", period: "Dec 2026", planned: 20, held: 18, reach: 40, attendance: 80 },
    { centre: "B", period: "Dec 2026", planned: 10, held: 7, reach: 30, attendance: 60 },
    { centre: "A", period: "Jan 2027", planned: 12, held: 12, reach: 25, attendance: 90 }
  ];
  assert.deepEqual(Core.buildPeriodTrend(records), [
    { period: "Dec 2026", centreCount: 2, planned: 30, held: 25, reachEntries: 70, deliveryPercent: 83.3, meanAttendancePercent: 70 },
    { period: "Jan 2027", centreCount: 1, planned: 12, held: 12, reachEntries: 25, deliveryPercent: 100, meanAttendancePercent: 90 }
  ]);
});
test("CSV parser supports quoted commas, escaped quotes and multiline cells", () => {
  const rows = Core.parseCSV('centre,period,note\n"North, East",Nov 2026,"She said ""hello"""\n"Reading\nRoom",Dec 2026,"Follow-up"');
  assert.deepEqual(rows, [
    ["centre", "period", "note"],
    ["North, East", "Nov 2026", 'She said "hello"'],
    ["Reading\nRoom", "Dec 2026", "Follow-up"]
  ]);
});

test("CSV parser rejects malformed quoting with a useful error", () => {
  assert.throws(() => Core.parseCSV('centre,note\nDemo,"unfinished'), /Unclosed quoted field/);
  assert.throws(() => Core.parseCSV('centre,note\nDemo,wrong"quote'), /Unexpected quote/);
});

test("record validation accepts correct rows and rejects unsafe numeric ranges", () => {
  const good = Core.validateRecord({
    centre: "Demo Centre", period: "Nov 2026", source: "SRC-1",
    planned: "10", held: "9", reach: "30", attendance: "78.5"
  });
  assert.equal(good.ok, true);
  assert.equal(good.record.planned, 10);
  assert.equal(good.record.attendance, 78.5);

  const bad = Core.validateRecord({
    centre: "Demo Centre", period: "Nov 2026", source: "SRC-2",
    planned: 10, held: 11, reach: -1, attendance: 101
  });
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join(" "), /cannot exceed/);
  assert.match(bad.errors.join(" "), /reach entries/i);
  assert.match(bad.errors.join(" "), /between 0 and 100/);
});

test("aggregation uses an explicit simple mean and safely handles empty periods", () => {
  const records = [
    { centre: "A", period: "Nov 2026", planned: 20, held: 18, reach: 72, attendance: 80 },
    { centre: "B", period: "Nov 2026", planned: 10, held: 7, reach: 30, attendance: 60 },
    { centre: "C", period: "Dec 2026", planned: 5, held: 5, reach: 12, attendance: 100 }
  ];
  const november = Core.aggregateRecords(records, "Nov 2026");
  assert.equal(november.planned, 30);
  assert.equal(november.held, 25);
  assert.equal(november.reach, 102);
  assert.equal(november.avg, 70);
  assert.equal(november.delivery, (25 / 30) * 100);

  const empty = Core.aggregateRecords(records, "Jan 2027");
  assert.equal(empty.avg, 0);
  assert.equal(empty.delivery, 0);
  assert.equal(empty.rs.length, 0);
});

test("signal generation links flags to supplied evidence and never invents outcomes", () => {
  const records = [
    { centre: "A", period: "Nov 2026", attendance: 65 },
    { centre: "A", period: "Nov 2026", attendance: 65 }
  ];
  const notes = [
    { id: "NOTE-001", date: "2026-11-22", text: "Follow-up reading assessments are missing." },
    { id: "NOTE-002", date: "2026-11-26", text: "Two sessions cancelled because the venue was unavailable." },
    { id: "NOTE-003", date: "2026-12-02", text: "A second venue disruption was reported in December." }
  ];
  const signals = Core.deriveSignals(records, notes, "November 2026");
  assert.deepEqual(signals.map(item => item.id), ["SIG-01", "SIG-02", "SIG-03", "SIG-04"]);
  assert.equal(signals[0].source, "NOTE-001");
  assert.match(signals[0].text, /cannot be estimated/);
  assert.doesNotMatch(signals.map(item => item.source).join(" "), /NOTE-003/);
});

test("field-note synthesis groups observations and links matching register evidence", () => {
  const notes = [
    {
      id: "NOTE-001", centre: "Hadapsar Reading Club", category: "Programme delivery",
      date: "2026-11-22", text: "Two sessions were cancelled because the community room was unavailable."
    },
    {
      id: "NOTE-002", centre: "Katraj Learning Circle", category: "Data quality",
      date: "2026-11-26", text: "Follow-up reading assessments are missing for part of the cohort."
    },
    {
      id: "NOTE-003", centre: "Hadapsar Reading Club", category: "Programme delivery",
      date: "2026-12-02", text: "The Saturday session moved to a new venue."
    }
  ];
  const records = [
    {
      id: "REG-001", centre: "Hadapsar Reading Club", period: "Nov 2026",
      planned: 20, held: 18, reach: 72, attendance: 81, source: "CSV-READ-01"
    }
  ];

  const november = Core.synthesizeFieldNotes(notes, records, "November 2026");
  assert.equal(november.noteCount, 2);
  assert.deepEqual(november.themes.map(theme => theme.id).sort(), ["data-completeness", "delivery-access"]);
  const delivery = november.themes.find(theme => theme.id === "delivery-access");
  assert.equal(delivery.notes[0].id, "NOTE-001");
  assert.equal(delivery.notes[0].registerRecords[0].id, "REG-001");
  assert.equal(delivery.notes[0].registerRecords[0].source, "CSV-READ-01");

  const allPeriods = Core.synthesizeFieldNotes(notes, records, "All periods");
  assert.equal(allPeriods.noteCount, 3);
  assert.ok(allPeriods.themes.find(theme => theme.id === "delivery-access").notes.some(note => note.id === "NOTE-003"));
  assert.match(allPeriods.method, /not an AI judgement/);
});


test("December sample workbook scenario links two notes and leaves one unmatched", () => {
  const records = [
    { id: "REG-DEC-001", centre: "Aundh Community Reading Hub", period: "Dec 2026", planned: 12, held: 11, reach: 38, attendance: 86, source: "SAMPLE-AUNDH-DEC" },
    { id: "REG-DEC-002", centre: "Pashan Reading Group", period: "Dec 2026", planned: 10, held: 9, reach: 31, attendance: 80, source: "SAMPLE-PASHAN-DEC" }
  ];
  const notes = [
    { id: "NOTE-003", centre: "Aundh Community Reading Hub", category: "Programme delivery", date: "2026-12-08", text: "The December register records 11 of 12 planned sessions delivered. Room access was unavailable for one session." },
    { id: "NOTE-004", centre: "Pashan Reading Group", category: "Data quality", date: "2026-12-10", text: "Follow-up reading assessments are missing for part of the December cohort." },
    { id: "NOTE-005", centre: "Yerwada Community Library", category: "Data quality", date: "2026-12-12", text: "No December centre-period register row has been supplied for this centre." }
  ];
  const result = Core.synthesizeFieldNotes(notes, records, "December 2026");
  const allNotes = result.themes.flatMap(theme => theme.notes);
  assert.equal(result.noteCount, 3);
  assert.equal(allNotes.filter(note => note.registerRecords.length > 0).length, 2);
  assert.equal(allNotes.filter(note => note.registerRecords.length === 0).length, 1);
  assert.equal(allNotes.find(note => note.id === "NOTE-003").registerRecords[0].source, "SAMPLE-AUNDH-DEC");
  assert.equal(allNotes.find(note => note.id === "NOTE-004").registerRecords[0].source, "SAMPLE-PASHAN-DEC");
  assert.deepEqual(allNotes.find(note => note.id === "NOTE-005").registerRecords, []);
  const totals = Core.aggregateRecords(records, "Dec 2026");
  assert.equal(totals.planned, 22);
  assert.equal(totals.held, 20);
  assert.equal(totals.reach, 69);
  assert.equal(totals.avg, 83);
});

test("spreadsheet import suggests flexible headers and normalizes dates and percentages", () => {
  const headers = [
    "Centre Name", "Reporting Month", "Planned Sessions", "Sessions Delivered",
    "Beneficiaries", "Attendance %", "Source Reference"
  ];
  const mapping = Core.suggestImportMapping(headers);
  assert.deepEqual(mapping, {
    centre: 0, period: 1, planned: 2, held: 3, reach: 4, attendance: 5, source: 6
  });
  assert.equal(Core.normalizeImportPeriod("November 2026"), "Nov 2026");
  assert.equal(Core.normalizeImportPeriod("2026-11-22"), "Nov 2026");
  assert.equal(Core.normalizeImportPeriod("12/2026"), "Dec 2026");

  const rows = [
    ["Community programme monthly register"],
    headers,
    ["North Centre", "November 2026", "1,000", "900", "1,250", "85%", "SRC-001"],
    ["North Centre", "2026-11-01", 10, 9, 25, 0.82, "SRC-DUP"],
    ["South Centre", "2026-12", 10, 9, 22, 0.78, ""],
    ["", "", "", "", "", "", ""]
  ];
  const result = Core.prepareImportRows(rows, mapping, {
    headerIndex: 1,
    fallbackPeriod: "Oct 2026",
    sourcePrefix: "TEST-WORKBOOK-SHEET1",
    existingRecords: []
  });
  assert.equal(result.ok, true);
  assert.equal(result.accepted.length, 2);
  assert.equal(result.accepted[0].planned, 1000);
  assert.equal(result.accepted[0].reach, 1250);
  assert.equal(result.accepted[0].attendance, 85);
  assert.equal(result.accepted[1].period, "Dec 2026");
  assert.equal(result.accepted[1].attendance, 78);
  assert.equal(result.accepted[1].source, "TEST-WORKBOOK-SHEET1:ROW-5");
  assert.equal(result.blankRows, 1);
  assert.match(result.issues.join(" "), /duplicate centre and reporting period/);
});

test("spreadsheet import requires mapped columns and respects existing records", () => {
  const headers = ["Site", "Month", "Planned", "Held", "Reach", "Attendance"];
  const mapping = Core.suggestImportMapping(headers);
  const missing = Core.prepareImportRows([headers, ["A", "Nov 2026", 10, 9, 30, 80]], { centre: 0 }, {});
  assert.equal(missing.ok, false);
  assert.match(missing.error, /planned/);

  const duplicate = Core.prepareImportRows([headers, ["A", "November 2026", 10, 9, 30, 80]], mapping, {
    existingRecords: [{ centre: "A", period: "Nov 2026" }]
  });
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.accepted.length, 0);
  assert.match(duplicate.issues.join(" "), /duplicate centre and reporting period/);
});

test("workspace validation accepts the fictional demo schema", () => {
  const result = Core.validateWorkspace({
    records: [{
      id: "REG-001", centre: "Demo Centre", period: "Nov 2026",
      planned: 10, held: 9, reach: 30, attendance: 78, source: "SRC-1"
    }],
    notes: [{
      id: "NOTE-001", centre: "Demo Centre", category: "Data quality",
      date: "2026-11-22", text: "Follow-up records are incomplete."
    }],
    tasks: [{
      id: "ACT-001", title: "Reconcile the records", owner: "Programme manager",
      due: "2026-12-20", source: "NOTE-001", done: false
    }],
    review: null
  });
  assert.equal(result.ok, true);
  assert.equal(result.workspace.version, 5);
});

test("workspace validation rejects malformed and injection-shaped identifiers", () => {
  const result = Core.validateWorkspace({
    records: [{
      id: '<img src=x onerror=alert(1)>', centre: "Demo Centre", period: "Nov 2026",
      planned: 10, held: 9, reach: 30, attendance: 78, source: "SRC-1"
    }],
    notes: [],
    tasks: []
  });
  assert.equal(result.ok, false);
  assert.match(result.errors.join(" "), /invalid record ID/);
  assert.equal(result.workspace, null);
});

test("workspace validation rejects invalid dates and non-boolean task states", () => {
  const result = Core.validateWorkspace({
    records: [],
    notes: [{
      id: "NOTE-001", centre: "Demo Centre", category: "Data quality",
      date: "2026-02-30", text: "Observation"
    }],
    tasks: [{
      id: "ACT-001", title: "Review", owner: "Manager",
      due: "2026-12-20", source: "NOTE-001", done: "false"
    }]
  });
  assert.equal(result.ok, false);
  assert.match(result.errors.join(" "), /invalid date/);
  assert.match(result.errors.join(" "), /boolean completion state/);
});
