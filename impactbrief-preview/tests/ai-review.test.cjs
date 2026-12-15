"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

let Utils;
test("load evidence utility module", async () => {
  Utils = await import("../evidence-utils.mjs");
  assert.equal(typeof Utils.prepareEvidenceSnapshot, "function");
});

test("period normalization accepts full month, short month and ISO date values", () => {
  assert.equal(Utils.normalizeReportingPeriod("December 2026"), "Dec 2026");
  assert.equal(Utils.normalizeReportingPeriod("Dec 2026"), "Dec 2026");
  assert.equal(Utils.normalizeReportingPeriod("2026-12-01"), "Dec 2026");
  assert.equal(Utils.normalizeReportingPeriod("12/2026"), "Dec 2026");
  assert.equal(Utils.periodFromDate("2026-12-12"), "Dec 2026");
  assert.equal(Utils.periodFromDate("2026-02-30"), "");
});

test("server snapshot independently calculates December metrics and exact evidence links", () => {
  const snapshot = Utils.prepareEvidenceSnapshot({
    period: "December 2026",
    records: [
      { id: "REG-DEC-001", centre: "Aundh Community Reading Hub", period: "Dec 2026", planned: 12, held: 11, reach: 38, attendance: 86, source: "SAMPLE-AUNDH-DEC" },
      { id: "REG-DEC-002", centre: "Pashan Reading Group", period: "2026-12-01", planned: 10, held: 9, reach: 31, attendance: 80, source: "SAMPLE-PASHAN-DEC" },
      { id: "REG-NOV-001", centre: "Unrelated Centre", period: "Nov 2026", planned: 18, held: 17, reach: 40, attendance: 75, source: "SAMPLE-NOV" }
    ],
    notes: [
      { id: "NOTE-003", centre: "Aundh Community Reading Hub", date: "2026-12-08", category: "Programme delivery", text: "Room access was unavailable for one scheduled session." },
      { id: "NOTE-004", centre: "Pashan Reading Group", date: "2026-12-10", category: "Data quality", text: "Follow-up reading assessments are missing." },
      { id: "NOTE-005", centre: "Yerwada Community Library", date: "2026-12-12", category: "Data quality", text: "No December register row has been supplied." }
    ]
  });

  assert.equal(snapshot.metrics.period, "Dec 2026");
  assert.equal(snapshot.metrics.registerRows, 2);
  assert.equal(snapshot.metrics.fieldNotes, 3);
  assert.equal(snapshot.metrics.sessionsPlanned, 22);
  assert.equal(snapshot.metrics.sessionsHeld, 20);
  assert.equal(snapshot.metrics.deliveryRatePercent, 90.9);
  assert.equal(snapshot.metrics.reachEntries, 69);
  assert.equal(snapshot.metrics.meanAttendancePercent, 83);
  assert.equal(snapshot.metrics.registerLinkedNotes, 2);
  assert.equal(snapshot.metrics.unmatchedNotes, 1);
  assert.deepEqual(snapshot.metrics.unmatchedNoteIds, ["NOTE-005"]);
  assert.equal(snapshot.notes.find(note => note.id === "NOTE-003").linkedRegisterRows[0].source, "SAMPLE-AUNDH-DEC");
  assert.equal(snapshot.notes.find(note => note.id === "NOTE-004").linkedRegisterRows[0].source, "SAMPLE-PASHAN-DEC");
  assert.deepEqual(snapshot.notes.find(note => note.id === "NOTE-005").linkedRegisterRows, []);
});

test("All periods snapshots keep all valid periods and never silently skip unmatched notes", () => {
  const snapshot = Utils.prepareEvidenceSnapshot({
    period: "All periods",
    records: [
      { id: "REG-001", centre: "North", period: "Nov 2026", planned: 2, held: 2, reach: 4, attendance: 70, source: "SRC-1" },
      { id: "REG-002", centre: "North", period: "Dec 2026", planned: 3, held: 2, reach: 5, attendance: 80, source: "SRC-2" }
    ],
    notes: [
      { id: "NOTE-001", centre: "North", date: "2026-11-25", category: "Programme delivery", text: "November update." },
      { id: "NOTE-002", centre: "West", date: "2026-12-05", category: "Data quality", text: "No matching register row." }
    ]
  });
  assert.equal(snapshot.metrics.registerRows, 2);
  assert.equal(snapshot.metrics.sessionsPlanned, 5);
  assert.equal(snapshot.metrics.sessionsHeld, 4);
  assert.equal(snapshot.metrics.unmatchedNotes, 1);
  assert.deepEqual(snapshot.metrics.unmatchedNoteIds, ["NOTE-002"]);
});

test("invalid numeric values, malformed sources and oversized evidence are rejected", () => {
  const base = {
    period: "Dec 2026",
    records: [{ id: "REG-001", centre: "North", period: "Dec 2026", planned: 10, held: 11, reach: 5, attendance: 80, source: "SRC-1" }],
    notes: []
  };
  assert.throws(() => Utils.prepareEvidenceSnapshot(base), /invalid values/i);
  assert.throws(() => Utils.prepareEvidenceSnapshot({
    period: "Dec 2026",
    records: [{ ...base.records[0], id: "<script>" , held: 9 }],
    notes: []
  }), /invalid source ID/i);
  assert.throws(() => Utils.prepareEvidenceSnapshot({
    period: "Dec 2026",
    records: Array.from({length:151}, (_,i) => ({ id:"REG-"+i, centre:"C"+i, period:"Dec 2026", planned:1, held:1, reach:1, attendance:80, source:"S"+i })),
    notes: []
  }), /limited to 150/i);
});

test("sensitive pattern scan catches likely email, mobile and identity-like numbers", () => {
  assert.deepEqual(Utils.findSensitivePatterns("Please contact parent@example.org"), ["email address"]);
  assert.deepEqual(Utils.findSensitivePatterns("Call 9876543210 for details"), ["possible Indian mobile number"]);
  assert.deepEqual(Utils.findSensitivePatterns("ID 1234 5678 9012"), ["12-digit identity-like number"]);
  assert.deepEqual(Utils.findSensitivePatterns("No personal data here"), []);
});

test("AI citation reconciliation rejects unknown and wrong-type citations and reports coverage", () => {
  const snapshot = Utils.prepareEvidenceSnapshot({
    period: "Dec 2026",
    records: [
      { id: "REG-001", centre: "North", period: "Dec 2026", planned: 10, held: 9, reach: 20, attendance: 80, source: "SRC-1" }
    ],
    notes: [
      { id: "NOTE-001", centre: "North", date: "2026-12-01", category: "Programme delivery", text: "A session moved to another room." }
    ]
  });
  const result = Utils.reconcileAIReview({
    draftSummary: { text: "One factual sentence.", sourceIds: ["REG-001"] },
    claims: [
      { text: "Register fact.", kind: "register_fact", sourceIds: ["REG-001"] },
      { text: "False note citation.", kind: "register_fact", sourceIds: ["NOTE-001"] },
      { text: "Unknown citation.", kind: "interpretation", sourceIds: ["REG-999"] },
      { text: "Valid note observation.", kind: "field_observation", sourceIds: ["NOTE-001"] }
    ],
    findings: [
      { severity: "medium", category: "data_quality", title: "Review the field update", detail: "The note should be checked.", sourceIds: ["NOTE-001"], verificationQuestion: "Can the centre confirm the source?" }
    ],
    actions: [
      { title: "Verify the note", ownerRole: "Programme manager", sourceIds: ["NOTE-001"], why: "Close the evidence question." },
      { title: "Unsupported action", ownerRole: "Programme manager", sourceIds: ["MISSING-1"], why: "Invalid source." }
    ],
    openQuestions: ["Is the original register current?"],
    limitations: ["This is a model draft."]
  }, snapshot);

  assert.equal(result.review.claims.length, 2);
  assert.equal(result.review.findings.length, 1);
  assert.equal(result.review.actions.length, 1);
  assert.equal(result.audit.invalidCitationCount, 2);
  assert.equal(result.audit.rejectedItemCount, 2);
  assert.equal(result.audit.citationCoveragePercent, 100);
  assert.equal(result.audit.allDisplayedCitationsResolve, false);
  assert.deepEqual(result.audit.uncitedNoteIds, []);
  assert.deepEqual(result.audit.uncitedRegisterIds, []);
});
