"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

let summarizeWorkspaceChanges;

test("load the metadata-only workspace audit diff helper", async () => {
  const module = await import("../api/collaboration.mjs");
  summarizeWorkspaceChanges = module.summarizeWorkspaceChanges;
  assert.equal(typeof summarizeWorkspaceChanges, "function");
});

test("audit diff reports created, updated and deleted IDs with field names only", () => {
  const before = {
    records: [
      { id: "REG-001", centre: "Centre A", period: "Nov 2026", source: "SRC-1", planned: 10, held: 8, reach: 20, attendance: 75 }
    ],
    notes: [
      { id: "NOTE-001", centre: "Centre A", category: "Data quality", date: "2026-11-20", text: "PRIVATE OLD OBSERVATION" }
    ],
    tasks: [
      { id: "ACT-001", title: "Verify register", owner: "Coordinator", due: "2026-12-01", source: "NOTE-001", done: false }
    ],
    review: null
  };
  const after = {
    records: [
      { id: "REG-001", centre: "Centre A", period: "Nov 2026", source: "SRC-1", planned: 10, held: 9, reach: 20, attendance: 80 },
      { id: "REG-002", centre: "Centre B", period: "Nov 2026", source: "SRC-2", planned: 5, held: 5, reach: 12, attendance: 90 }
    ],
    notes: [],
    tasks: [
      { id: "ACT-001", title: "Verify register", owner: "Coordinator", due: "2026-12-02", source: "NOTE-001", done: true },
      { id: "ACT-002", title: "Follow up", owner: "Lead", due: "2026-12-10", source: "REG-002", done: false }
    ],
    review: { reviewer: "Named Reviewer", date: "2026-12-21" }
  };
  const result = summarizeWorkspaceChanges(before, after);
  assert.equal(result.total, 6);
  assert.deepEqual(result.counts, { records: 2, notes: 1, tasks: 2, review: 1 });
  assert.ok(result.items.some(item => item.collection === "records" && item.id === "REG-001" && item.action === "updated" && item.fields.includes("held")));
  assert.ok(result.items.some(item => item.collection === "notes" && item.id === "NOTE-001" && item.action === "deleted"));
  assert.ok(result.items.some(item => item.collection === "tasks" && item.id === "ACT-001" && item.fields.includes("due") && item.fields.includes("done")));
  const serialized = JSON.stringify(result);
  assert.doesNotMatch(serialized, /PRIVATE OLD OBSERVATION|Named Reviewer|Coordinator|Verify register/);
  assert.match(serialized, /held/);
  assert.match(serialized, /attendance/);
});

test("audit diff caps long histories and reports truncation", () => {
  const records = Array.from({ length: 100 }, (_, index) => ({
    id: "REG-" + String(index + 1).padStart(3, "0"),
    centre: "Centre " + index, period: "Nov 2026", source: "SRC-" + index,
    planned: 10, held: 9, reach: 20, attendance: 75
  }));
  const result = summarizeWorkspaceChanges({ records: [], notes: [], tasks: [] }, { records, notes: [], tasks: [] });
  assert.equal(result.total, 100);
  assert.equal(result.items.length, 60);
  assert.equal(result.truncated, 40);
});
