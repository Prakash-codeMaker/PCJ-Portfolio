"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const coreSource = fs.readFileSync(path.join(ROOT, "core.js"), "utf8");
const appSource = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");

class MockClassList {
  constructor() { this.values = new Set(); }
  add(name) { this.values.add(name); }
  remove(name) { this.values.delete(name); }
  toggle(name, force) {
    const shouldAdd = force === undefined ? !this.values.has(name) : Boolean(force);
    if (shouldAdd) this.values.add(name);
    else this.values.delete(name);
    return shouldAdd;
  }
  contains(name) { return this.values.has(name); }
}

class MockElement {
  constructor(id) {
    this.id = id;
    this.value = id === "taskFilter" ? "all" : "";
    this.textContent = "";
    this.innerHTML = "";
    this.className = "";
    this.style = {};
    this.classList = new MockClassList();
    this.dataset = {};
    this.checked = false;
    this.files = [];
    this.listeners = {};
    this.attributes = {};
  }
  addEventListener(type, handler) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(handler);
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  focus() {}
  click() {}
}

function bootApplication() {
  const pageNames = ["overview", "signals", "data", "journal", "reports", "actions", "workflow", "method"];
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, new MockElement(id));
    return elements.get(id);
  };
  const pages = pageNames.map(name => {
    const page = element("page-" + name);
    if (name === "overview") page.classList.add("active");
    return page;
  });
  const navButtons = pageNames.map(name => {
    const button = new MockElement("nav-" + name);
    button.dataset.page = name;
    return button;
  });

  const storage = new Map();
  const document = {
    activeElement: { tagName: "BODY" },
    getElementById: element,
    querySelectorAll(selector) {
      if (selector === ".page") return pages;
      if (selector === ".nav button" || selector === ".nav button[data-page]") return navButtons;
      return [];
    },
    addEventListener() {},
    createElement() { return new MockElement("created"); }
  };

  class MockFileReader {
    readAsText(file) {
      this.result = file.content;
      if (this.onload) this.onload();
    }
    readAsArrayBuffer(file) {
      this.result = file.buffer || new ArrayBuffer(0);
      if (this.onload) this.onload();
    }
  }

  const sandbox = {
    document,
    localStorage: {
      getItem(key) { return storage.has(key) ? storage.get(key) : null; },
      setItem(key, value) { storage.set(key, String(value)); },
      removeItem(key) { storage.delete(key); }
    },
    FileReader: MockFileReader,
    setTimeout() { return 1; },
    clearTimeout() {},
    confirm() { return true; },
    console: { warn() {}, error() {} }
  };
  sandbox.window = sandbox;
  sandbox.scrollTo = () => {};
  vm.createContext(sandbox);
  vm.runInContext(coreSource, sandbox, { filename: "core.js" });
  vm.runInContext(appSource, sandbox, { filename: "app.js" });
  return { sandbox, element, pages, navButtons, storage };
}

test("HTML loads the local app after the pinned SheetJS browser parser", () => {
  assert.match(html, /href="\.\/styles\.css"/);
  assert.ok(html.indexOf("xlsx-0.20.3/package/dist/xlsx.full.min.js") < html.indexOf('src="./core.js"'));
  assert.ok(html.indexOf('src="./core.js"') < html.indexOf('src="./app.js"'));
  assert.match(html, /accept="[^"]*\.xlsx/);
  assert.match(html, /name="description"/);
});

test("every navigation destination has a corresponding page section", () => {
  const destinations = [...html.matchAll(/data-page="([^"]+)"/g)].map(match => match[1]);
  for (const destination of destinations) {
    assert.match(html, new RegExp('id="page-' + destination + '"'));
  }
});

test("sidebar navigation buttons open the matching sections and expose the active page", () => {
  const { element, pages, navButtons } = bootApplication();
  const workflowButton = navButtons.find(button => button.dataset.page === "workflow");

  assert.equal(workflowButton.listeners.click.length, 1);
  workflowButton.listeners.click[0]();

  assert.equal(pages.find(page => page.id === "page-workflow").classList.contains("active"), true);
  assert.equal(pages.find(page => page.id === "page-overview").classList.contains("active"), false);
  assert.equal(workflowButton.classList.contains("active"), true);
  assert.equal(workflowButton.attributes["aria-current"], "page");
  assert.equal(element("crumb").textContent, "WORKFLOW");
});

test("application boots, renders the overview and opens the report page", () => {
  const { sandbox, element, pages } = bootApplication();
  assert.match(element("metrics").innerHTML, /Reach entries/);
  sandbox.go("reports");
  assert.equal(pages.find(page => page.id === "page-reports").classList.contains("active"), true);
  assert.match(element("paper").innerHTML, /Evidence register/);
});

test("field evidence themes appear in review and report with source-linked actions", () => {
  const { sandbox, element, storage } = bootApplication();

  sandbox.go("signals");
  const synthesis = element("fieldSynthesisContent").innerHTML;
  assert.match(synthesis, /Delivery &amp; access/);
  assert.match(synthesis, /Data completeness &amp; quality/);
  assert.match(synthesis, /NOTE-001/);
  assert.match(synthesis, /REG-001/);
  assert.match(synthesis, /CSV-READ-01/);
  assert.match(synthesis, /grouping is not an AI judgement/);

  sandbox.go("reports");
  const report = element("paper").innerHTML;
  assert.match(report, /Themes in field notes/);
  assert.match(report, /NOTE-002/);
  assert.match(report, /linked 2 of 2 note\(s\) to register records/);
  assert.match(report, /register-linked/);
  assert.match(report, /Outcome evidence and limitations/);

  sandbox.createActionFromNote("NOTE-001");
  assert.equal(element("modalTitle").textContent, "Create follow-up action");
  assert.match(element("modalBody").innerHTML, /NOTE-001/);
  element("mTask").value = "Verify the venue change and missed sessions";
  element("mOwner").value = "Programme manager";
  element("mDue").value = "2026-12-22";
  element("mSource").value = "NOTE-001";
  sandbox.saveTask();
  const saved = JSON.parse(storage.get("impactbrief_v5"));
  assert.equal(saved.tasks[0].source, "NOTE-001");
});



test("AI drafting prompt export includes evidence IDs and explicit claim/privacy guardrails", () => {
  const { sandbox } = bootApplication();
  let downloaded = null;
  sandbox.download = (...args) => { downloaded = args; };
  sandbox.downloadAIDraftPrompt();
  assert.equal(downloaded[0], "impactbrief-evidence-only-ai-draft-prompt.txt");
  assert.equal(downloaded[2], "text/plain;charset=utf-8");
  assert.match(downloaded[1], /did not contact an AI service or upload/);
  assert.match(downloaded[1], /Do not invent a number/);
  assert.match(downloaded[1], /not unique people/);
  assert.match(downloaded[1], /NOTE-001/);
  assert.match(downloaded[1], /CSV-READ-01/);
  assert.match(downloaded[1], /human programme manager/);
});

test("December import links two sample notes and preserves the unmatched Yerwada gap", () => {
  const { sandbox, element } = bootApplication();
  const csv = [
    "Centre Name,Reporting Month,Planned Sessions,Sessions Delivered,Reach Entries,Attendance %,Source Reference",
    "Aundh Community Reading Hub,December 2026,12,11,38,86%,SAMPLE-AUNDH-DEC",
    "Pashan Reading Group,2026-12-01,10,9,31,0.8,SAMPLE-PASHAN-DEC"
  ].join("\n");
  sandbox.readCSV({ name: "impactbrief-sample-workbook.csv", size: csv.length, type: "text/csv", content: csv });
  sandbox.previewImportRows();
  assert.match(element("preview").innerHTML, /2 row\(s\) ready to import/);
  sandbox.confirmImport();

  element("period").value = "Dec 2026";
  element("period").onchange({ target: element("period") });
  sandbox.go("signals");
  const synthesis = element("fieldSynthesisContent").innerHTML;
  assert.match(synthesis, /2.{0,3}3/);
  assert.match(synthesis, /SAMPLE-AUNDH-DEC/);
  assert.match(synthesis, /SAMPLE-PASHAN-DEC/);
  assert.match(synthesis, /Yerwada Community Library/);
  assert.match(synthesis, /No centre-period record matched this note/);

  sandbox.go("reports");
  assert.match(element("paper").innerHTML, /2.{0,10}3 notes linked/);
  assert.match(element("paper").innerHTML, /NOTE-005/);
  assert.match(element("paper").innerHTML, /UNMATCHED NOTE IDS: NOTE-005/);
});

test("CSV import preview identifies invalid and duplicate rows before confirmation", () => {
  const { sandbox, element, storage } = bootApplication();
  const csv = [
    "centre,period,sessions_planned,sessions_held,reach_entries,attendance,source",
    "New Centre,Dec 2026,10,9,25,75,SRC-NEW",
    "Bad Centre,Dec 2026,10,11,5,120,SRC-BAD",
    "Katraj Learning Circle,Nov 2026,10,10,15,85,SRC-DUP"
  ].join("\n");

  sandbox.readCSV({ name: "centre-register.csv", size: csv.length, type: "text/csv", content: csv });
  element("importDefaultPeriod").value = "Dec 2026";
  sandbox.previewImportRows();
  const preview = element("preview").innerHTML;
  assert.match(preview, /1 row\(s\) ready to import/);
  assert.match(preview, /Sessions held cannot exceed sessions planned/);
  assert.match(preview, /duplicate centre and reporting period/);
  assert.equal(storage.has("impactbrief_v5"), false);

  sandbox.confirmImport();
  assert.match(element("recordRows").innerHTML, /New Centre/);
  assert.equal(storage.has("impactbrief_v5"), true);
});


test("spreadsheet column mapping can be corrected before preview and import", () => {
  const { sandbox, element, storage } = bootApplication();
  const rows = [
    ["Centre", "Planned", "Held", "Reach", "Attendance", "Month"],
    ["Aundh Learning Hub", 12, 11, 42, "86%", "2026-12"],
    ["Baner Reading Circle", 10, 9, 31, 0.8, "December 2026"]
  ];
  sandbox.showImportSession(rows, {
    fileName: "december-workbook.xlsx",
    type: "Excel",
    sheetName: "Monthly Register",
    sheetNames: ["Monthly Register", "Other Sheet"]
  });
  assert.match(element("importSetup").innerHTML, /Worksheet/);
  assert.match(element("importSetup").innerHTML, /Match columns to programme fields/);
  element("importDefaultPeriod").value = "Nov 2026";
  sandbox.onImportMappingChange("centre", "0");
  sandbox.onImportMappingChange("planned", "1");
  sandbox.onImportMappingChange("held", "2");
  sandbox.onImportMappingChange("reach", "3");
  sandbox.onImportMappingChange("attendance", "4");
  sandbox.onImportMappingChange("period", "5");
  sandbox.previewImportRows();
  assert.match(element("preview").innerHTML, /2 row\(s\) ready to import/);
  assert.match(element("preview").innerHTML, /Aundh Learning Hub/);
  sandbox.confirmImport();

  const saved = JSON.parse(storage.get("impactbrief_v5"));
  assert.equal(saved.records.find(record => record.centre === "Aundh Learning Hub").period, "Dec 2026");
  assert.equal(saved.records.find(record => record.centre === "Aundh Learning Hub").attendance, 86);
  assert.equal(saved.records.find(record => record.centre === "Baner Reading Circle").attendance, 80);
});

test("Excel workbook import exposes multiple sheets and reads the selected worksheet", () => {
  const { sandbox, element, storage } = bootApplication();
  const readmeRows = [["Instructions"], ["Do not import this sheet"]];
  const registerRows = [
    ["Centre", "Period", "Planned sessions", "Sessions held", "Reach", "Attendance"],
    ["Pashan Reading Group", "Nov 2026", 10, 9, 28, "82%"]
  ];
  const workbook = {
    SheetNames: ["Read me", "Programme data"],
    Sheets: { "Read me": {}, "Programme data": {} }
  };
  sandbox.XLSX = {
    read(buffer, options) {
      assert.ok(buffer instanceof ArrayBuffer);
      assert.equal(options.type, "array");
      return workbook;
    },
    utils: {
      sheet_to_json(sheet, options) {
        assert.equal(options.header, 1);
        return sheet === workbook.Sheets["Read me"] ? readmeRows : registerRows;
      }
    }
  };

  sandbox.handleImportFile({
    name: "programme-register.xlsx",
    size: 500,
    buffer: new ArrayBuffer(8)
  });
  assert.match(element("importSetup").innerHTML, /Read me/);
  assert.match(element("importSetup").innerHTML, /Programme data/);

  sandbox.onImportSheetChange("Programme data");
  assert.match(element("importSetup").innerHTML, /Column 1 — Centre/);
  element("importDefaultPeriod").value = "Nov 2026";
  sandbox.previewImportRows();
  assert.match(element("preview").innerHTML, /1 row\(s\) ready to import/);
  sandbox.confirmImport();

  const saved = JSON.parse(storage.get("impactbrief_v5"));
  assert.ok(saved.records.some(record => record.centre === "Pashan Reading Group"));
});

test("sample Excel workbook provides instructions and a register with a second-row header", () => {
  const { sandbox } = bootApplication();
  let createdWorkbook = null;
  let downloadArgs = null;
  sandbox.XLSX = {
    utils: {
      book_new() { return { SheetNames: [], Sheets: {} }; },
      aoa_to_sheet(rows) { return rows; },
      book_append_sheet(workbook, sheet, name) {
        workbook.SheetNames.push(name);
        workbook.Sheets[name] = sheet;
      }
    },
    write(workbook, options) {
      createdWorkbook = workbook;
      assert.equal(options.bookType, "xlsx");
      assert.equal(options.type, "array");
      return new ArrayBuffer(4);
    }
  };
  sandbox.download = (...args) => { downloadArgs = args; };

  sandbox.sampleXLSX();
  assert.deepEqual(createdWorkbook.SheetNames, ["Read Me", "Monthly Register"]);
  assert.match(createdWorkbook.Sheets["Monthly Register"][0][0], /MONTHLY REGISTER/);
  assert.equal(createdWorkbook.Sheets["Monthly Register"][1].join("|"), [
    "Centre Name", "Reporting Month", "Planned Sessions", "Sessions Delivered",
    "Reach Entries", "Attendance %", "Source Reference"
  ].join("|"));
  
  assert.equal(createdWorkbook.Sheets["Monthly Register"][2][0], "Aundh Community Reading Hub");
  assert.equal(createdWorkbook.Sheets["Monthly Register"][2][1], "December 2026");
  assert.equal(createdWorkbook.Sheets["Monthly Register"][3][0], "Pashan Reading Group");
  assert.match(createdWorkbook.Sheets["Read Me"].flat().join(" "), /select December 2026/);
  assert.match(createdWorkbook.Sheets["Read Me"].flat().join(" "), /one is deliberately unmatched/);
  assert.equal(downloadArgs[0], "impactbrief-sample-workbook.xlsx");
  assert.match(downloadArgs[2], /spreadsheetml/);
});

test("manual centre, field-note and follow-up flows save and refresh the workspace", () => {
  const { sandbox, element, storage } = bootApplication();

  sandbox.recordModal();
  element("mCentre").value = "Mundhwa Community Reading Group";
  element("mPeriod").value = "Dec 2026";
  element("mSource").value = "REGISTER-DEC-04";
  element("mPlanned").value = "12";
  element("mHeld").value = "11";
  element("mReach").value = "38";
  element("mAttend").value = "84";
  sandbox.saveRecord("");

  let saved = JSON.parse(storage.get("impactbrief_v5"));
  assert.ok(saved.records.some(row => row.centre === "Mundhwa Community Reading Group"));
  assert.match(element("recordRows").innerHTML, /Mundhwa Community Reading Group/);

  sandbox.noteModal();
  element("mNoteCentre").value = "Mundhwa Community Reading Group";
  element("mNoteCat").value = "Programme delivery";
  element("mNoteDate").value = "2026-12-12";
  element("mNoteText").value = "The centre moved one session to Saturday after a venue change.";
  sandbox.saveNote("");

  saved = JSON.parse(storage.get("impactbrief_v5"));
  assert.ok(saved.notes.some(note => note.text.includes("moved one session")));
  assert.match(element("journal").innerHTML, /moved one session/);

  sandbox.taskModal();
  element("mTask").value = "Confirm the new Saturday room booking";
  element("mOwner").value = "Centre coordinator";
  element("mDue").value = "2026-12-19";
  element("mSource").value = "NOTE-003";
  sandbox.saveTask();

  saved = JSON.parse(storage.get("impactbrief_v5"));
  assert.equal(saved.tasks[0].title, "Confirm the new Saturday room booking");
  sandbox.toggleTask(saved.tasks[0].id);
  saved = JSON.parse(storage.get("impactbrief_v5"));
  assert.equal(saved.tasks[0].done, true);
});

test("manual centre entry rejects held sessions above the plan", () => {
  const { sandbox, element, storage } = bootApplication();
  sandbox.recordModal();
  element("mCentre").value = "Invalid Test Centre";
  element("mPeriod").value = "Dec 2026";
  element("mSource").value = "BAD-ROW";
  element("mPlanned").value = "8";
  element("mHeld").value = "9";
  element("mReach").value = "12";
  element("mAttend").value = "70";
  sandbox.saveRecord("");
  assert.equal(storage.has("impactbrief_v5"), false);
  assert.doesNotMatch(element("recordRows").innerHTML, /Invalid Test Centre/);
});
