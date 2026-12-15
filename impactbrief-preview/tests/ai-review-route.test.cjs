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
  const previous = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  try {
    const response = await fetchHandler(new Request("https://impactbrief.example/api/ai-review", { method: "GET" }));
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.feature, "ImpactBrief evidence review");
    assert.equal(body.status, "needs_configuration");
  } finally {
    if (previous === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previous;
  }
});

test("AI review health endpoint reports Groq model and whether its key is configured", () => {
  const previous = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  try {
    const response = GET();
    assert.equal(response.status, 200);
    return response.json().then(body => {
      assert.equal(body.status, "needs_configuration");
      assert.equal(body.provider, "Groq");
      assert.equal(body.model, "openai/gpt-oss-20b");
    });
  } finally {
    if (previous === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previous;
  }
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
      "Origin": "https://impactbrief.example",
      "X-Forwarded-For": "198.51.100.10"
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
      "Origin": "https://impactbrief.example",
      "X-Forwarded-For": "198.51.100.11"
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

test("same-origin review explains that a Groq key is required before contacting the provider", async () => {
  const previous = process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  try {
    const response = await POST(new Request("https://impactbrief.example/api/ai-review", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Origin": "https://impactbrief.example",
        "X-Forwarded-For": "198.51.100.12"
      },
      body: JSON.stringify({
        period: "Dec 2026",
        records: [{ id: "REG-DEMO-001", centre: "Demo North", period: "Dec 2026", planned: 10, held: 8, reach: 20, attendance: 80, source: "DEMO-REG-01" }],
        notes: []
      })
    }));
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.match(body.error, /GROQ_API_KEY/);
    assert.match(body.error, /Free Plan/);
  } finally {
    if (previous === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previous;
  }
});

test("Groq strict-JSON response is parsed, schema-validated and citation-reconciled", async () => {
  const previousKey = process.env.GROQ_API_KEY;
  const previousFetch = global.fetch;
  process.env.GROQ_API_KEY = "synthetic-test-key";
  const modelReview = {
    draftSummary: {
      text: "The register and field note should be reconciled before the monthly update is shared.",
      sourceIds: ["REG-DEMO-001", "NOTE-DEMO-001"]
    },
    claims: [{
      text: "The register records eight sessions held.",
      kind: "register_fact",
      sourceIds: ["REG-DEMO-001"]
    }],
    findings: [{
      severity: "high",
      category: "possible_contradiction",
      title: "Reconcile the delivery figures",
      detail: "The field note reports a different delivery count from the register.",
      sourceIds: ["REG-DEMO-001", "NOTE-DEMO-001"],
      verificationQuestion: "Can the centre confirm the original register and session log?"
    }],
    actions: [{
      title: "Verify the original session log",
      ownerRole: "Programme manager",
      sourceIds: ["REG-DEMO-001", "NOTE-DEMO-001"],
      why: "Resolve the difference before the report is shared."
    }],
    openQuestions: [],
    limitations: ["The model cannot independently verify either source."]
  };
  let observedRequest;
  global.fetch = async (url, options) => {
    observedRequest = { url, options, body: JSON.parse(options.body) };
    return new Response(JSON.stringify({
      choices: [{
        finish_reason: "stop",
        message: { content: JSON.stringify(modelReview) }
      }]
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  try {
    const response = await POST(new Request("https://impactbrief.example/api/ai-review", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Origin": "https://impactbrief.example",
        "X-Forwarded-For": "198.51.100.13"
      },
      body: JSON.stringify({
        period: "Dec 2026",
        records: [{ id: "REG-DEMO-001", centre: "Demo North", period: "Dec 2026", planned: 10, held: 8, reach: 20, attendance: 80, source: "DEMO-REG-01" }],
        notes: [{ id: "NOTE-DEMO-001", centre: "Demo North", date: "2026-12-15", category: "Delivery verification", text: "The coordinator says all 10 planned sessions were held and 30 people were reached; verify against the register." }]
      })
    }));
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.model, "openai/gpt-oss-20b");
    assert.equal(body.provider, "Groq");
    assert.equal(body.metrics.sessionsPlanned, 10);
    assert.equal(body.metrics.sessionsHeld, 8);
    assert.equal(body.sourceAudit.invalidCitationCount, 0);
    assert.equal(body.sourceAudit.allDisplayedCitationsResolve, true);
    assert.equal(body.review.findings.length, 1);
    assert.equal(observedRequest.url, "https://api.groq.com/openai/v1/chat/completions");
    assert.equal(observedRequest.options.headers.Authorization, "Bearer synthetic-test-key");
    assert.equal(observedRequest.body.model, "openai/gpt-oss-20b");
    assert.equal(observedRequest.body.response_format.json_schema.strict, true);
    assert.equal(observedRequest.body.response_format.json_schema.schema.additionalProperties, false);
  } finally {
    global.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previousKey;
  }
});
