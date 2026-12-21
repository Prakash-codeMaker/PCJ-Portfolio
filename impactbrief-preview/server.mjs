import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import reviewHandler from "./api/ai-review.mjs";
import ghostcapAdversarialHandler from "./api/ghostcap-adversarial-pilot.mjs";
import { handleCollaboration } from "./api/collaboration.mjs";

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 10000);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon"
};

async function readRequestBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 120_000) throw new Error("Request body too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function handleApi(req, res, url) {
  if (url.pathname === "/healthz" && req.method === "GET") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify({ status: "ok", service: "ImpactBrief" }));
    return;
  }

  if (url.pathname === "/api/ghostcap-adversarial-pilot" && req.method === "GET") {
    const response = await ghostcapAdversarialHandler.fetch(new Request(url, { method: "GET" }));
    res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
    res.end(Buffer.from(await response.arrayBuffer()));
    return;
  }

  if (url.pathname.startsWith("/api/collab/")) {
    await handleCollaboration(req, res, url);
    return;
  }

  if (url.pathname !== "/api/ai-review") {
    res.writeHead(404, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "Not found." }));
    return;
  }

  const headers = new Headers();
  for (const key of ["origin", "sec-fetch-site", "x-forwarded-for", "content-type", "content-length"]) {
    const value = req.headers[key];
    if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(", ") : value);
  }

  let body;
  if (req.method !== "GET" && req.method !== "HEAD") {
    body = await readRequestBody(req);
  }

  const request = new Request(url, {
    method: req.method,
    headers,
    ...(body ? { body } : {})
  });
  const response = await reviewHandler.fetch(request);
  const responseHeaders = Object.fromEntries(response.headers.entries());
  res.writeHead(response.status, responseHeaders);
  res.end(Buffer.from(await response.arrayBuffer()));
}

async function handleStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { allow: "GET, HEAD" });
    res.end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400);
    res.end("Bad request");
    return;
  }
  if (pathname === "/") pathname = "/index.html";
  if (pathname.split("/").some(part => part.startsWith("."))) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const filePath = resolve(ROOT, "." + pathname);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + sep)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error("Not a file");
    const contents = await readFile(filePath);
    res.writeHead(200, {
      "content-type": MIME[extname(filePath).toLowerCase()] || "application/octet-stream",
      "content-length": contents.length,
      "cache-control": "no-cache",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "x-frame-options": "DENY",
      "permissions-policy": "camera=(), microphone=(), geolocation=()"
    });
    res.end(req.method === "HEAD" ? undefined : contents);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = createServer(async (req, res) => {
  try {
    // Render terminates TLS at its proxy. Respect the forwarded protocol so
    // same-origin checks see the browser-facing HTTPS URL, not proxy HTTP.
    const forwardedProto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim().toLowerCase();
    const protocol = forwardedProto === "https" ? "https" : "http";
    const url = new URL(req.url || "/", `${protocol}://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/") || url.pathname === "/healthz") {
      await handleApi(req, res, url);
    } else {
      await handleStatic(req, res, url);
    }
  } catch (error) {
    const status = error?.message === "Request body too large" ? 413 : 500;
    if (!res.headersSent) res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: status === 413 ? "Request body too large." : "Server error." }));
  }
});

server.headersTimeout = 15_000;
server.requestTimeout = 300_000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`ImpactBrief listening on port ${PORT}`);

  // Explicit, one-deployment research execution path. The flag is enabled
  // only for the authorised pilot and removed immediately after the run.
  if (process.env.GHOSTCAP_AUTORUN === "1") {
    console.log("GHOSTCAP_AUTORUN_STARTED");
    const pilotUrl = new URL(`http://127.0.0.1:${PORT}/api/ghostcap-adversarial-pilot`);
    pilotUrl.searchParams.set("ticket", process.env.GHOSTCAP_PILOT_TOKEN || "");
    pilotUrl.searchParams.set("mode", "run");
    ghostcapAdversarialHandler.fetch(new Request(pilotUrl))
      .then(async response => {
        const body = await response.text();
        console.log(`GHOSTCAP_RESULT_STATUS ${response.status}`);
        const chunks = body.match(/[\s\S]{1,1600}/g) || [body];
        console.log(`GHOSTCAP_RESULT_CHUNKS ${chunks.length}`);
        chunks.forEach((chunk, index) => {
          console.log(`GHOSTCAP_RESULT_CHUNK ${index + 1}/${chunks.length} ${chunk}`);
        });
        console.log("GHOSTCAP_AUTORUN_FINISHED");
      })
      .catch(error => {
        console.error("GHOSTCAP_AUTORUN_FAILED", error?.name || "Error");
      });
  }
});
