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
  }
  addEventListener() {}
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
    button.addEventListener = () => {};
    return button;
  });

  const storage = new Map();
  const document = {
    activeElement: { tagName: "BODY" },
    getElementById: element,
    querySelectorAll(selector) {
      if (selector === ".page") return pages;
      if (selector === ".nav button") return navButtons;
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
  return { sandbox, element, pages, storage };
}

test("HTML references the separated stylesheet and scripts in dependency order", () => {
  assert.match(html, /href="\.\.\/?styles\.css"/);
  assert.ok(html.indexOf('src="./core.js"') < html.indexOf('src="./app.js"'));
  assert.match(html, /name="description"/);
});

test("every navigation destination has a corresponding page section", () => {
  const destinations = [...html.matchAll(/data-page="([^"]+)"/g)].map(match => match[1]);
  for (const destination of destinations) {
    assert.match(html, new RegExp('id="page-' + destination + '"'));
  }
});

test("application boots, renders the overview and opens the report page", () => {
  const { sandbox, element, pages } = bootApplication();
  assert.match(element("metrics").innerHTML, /Reach entries/);
  sandbox.go("reports");
  assert.equal(pages.find(page => page.id === "page-reports").classList.contains("active"), true);
  assert.match(element("paper").innerHTML, /Evidence register/);
});

test("CSV import preview identifies invalid and duplicate rows before confirmation", () => {
  const { sandbox, element, storage } = bootApplication();
  const csv = [
    "centre,period,sessions_planned,sessions_held,reach_entries,attendance,source",
    "New Centre,Dec 2026,10,9,25,75,SRC-NEW",
    "Bad Centre,Dec 2026,10,11,5,120,SRC-BAD",
    "Katraj Learning Circle,Nov 2026,10,10,15,85,SRC-DUP"
  ].join("\n");

  sandbox.readCSV({ size: csv.length, content: csv });
  const preview = element("preview").innerHTML;
  assert.match(preview, /1 row\(s\) ready to import/);
  assert.match(preview, /Sessions held cannot exceed sessions planned/);
  assert.match(preview, /duplicate centre and reporting period/);
  assert.equal(storage.has("impactbrief_v5"), false);

  sandbox.confirmImport();
  assert.match(element("recordRows").innerHTML, /New Centre/);
  assert.equal(storage.has("impactbrief_v5"), true);
});
