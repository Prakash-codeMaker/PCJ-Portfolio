"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

let POST, GET, fetchHandler;
test("load the Vercel AI review function", async () => {
  const route = await import("../api/ai-review.mjs");
  POST = route.POST;
  GET = route.GET;
  fetchHandler = route.default.fetch;
  assert.equal(typeof fetchHandler, "function");
  assert.equal(typeof POST, "function");
  assert.equal(typeof GET, "function");
});

test("Vercel Web handler routes a health request through its default fetch export", async () => {
  const response = await fetchHandler(new Request("https://impactbrief.example/api/ai-review", { method: "GET" }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.feature, "ImpactBrief evidence review");
});

test("AI review health endpoint reports availability without contacting a model", async () => {
  const response = GET();
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, "available");
  assert.equal(body.model, "anthropic/claude-haiku-5.5");
});

test("POST rejects missing and cross-origin browser origins", async () => {
  const noOrigin = await POST(new Request("https://impactbrief.example/api/ai-review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}"
  }));
  assert.equal(noOrigin.status, 403);

  const crossOrigin = await POST(new Request("https://impactbrief.example/api/ai-review", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Origin": "https://untrusted.example"
    },
    body: "{}"
  }));
  assert.equal(crossOrigin.status, 403);
});

test("same-origin POST rejects malformed JSON before any model call", async () => {
  const response = await POST(new Request("https://impactbrief.example/api/ai-review", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Origin": "https://impactbrief.example"
    },
    body: "{"
  }));
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.match(body.error, /valid JSON/);
});

test("server blocks likely personal data before invoking the live model", async () => {
  const response = await POST(new Request("https://impactbrief.example/api/ai-review", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Origin": "https://impactbrief.example"
    },
    body: JSON.stringify({
      period: "Nov 2026",
      records: [{
        id: "REG-001", centre: "Fictional Reading Centre", period: "Nov 2026",
        planned: 10, held: 9, reach: 30, attendance: 80, source: "SAMPLE-REG-01"
      }],
      notes: [{
        id: "NOTE-001", centre: "Fictional Reading Centre", date: "2026-11-20",
        category: "Data quality", text: "Contact parent@example.org about a participant record."
      }]
    })
  }));
  assert.equal(response.status, 422);
  const body = await response.json();
  assert.match(body.error, /Potential personal data was detected/);
  assert.match(body.error, /email address/);
});
