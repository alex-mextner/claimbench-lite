// Only fixture IDs reach this endpoint. Never forward browser-supplied claim text.
const evidence = require("../cases");
const policy = require("../policy.json");
const { fixtures } = require("../engine");
const reserve = require("../quota");
const store = require("@vercel/blob");
let windowId = 0,
  hits = 0;
const cache = new Map();
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).end();
  if (Date.now() >= Date.parse("2027-03-29T00:00:00Z"))
    return res.status(410).end();
  const i = req.body?.id;
  if (!Number.isInteger(i) || !fixtures[i]) return res.status(400).end();
  // Shared by callers on this warm instance only. Cold starts reset the window.
  const now = Math.floor(Date.now() / 60000);
  if (now !== windowId) {
    windowId = now;
    hits = 0;
  }
  if (++hits > 5) {
    res.setHeader("Retry-After", "60");
    return res.status(429).end();
  }
  const deadline = AbortSignal.timeout(9200);
  try {
    if (!(await reserve(store, now, AbortSignal.timeout(3000)))) {
      res.setHeader(
        "Retry-After",
        String(60 - (Math.floor(Date.now() / 1000) % 60)),
      );
      return res.status(429).end();
    }
    res.setHeader("X-Quota-Scope", "project");
  } catch {
    return res.status(503).json({ error: "Shared limiter unavailable" });
  }
  if (cache.has(i)) return res.json(cache.get(i));
  const f = fixtures[i];
  try {
    const response = await fetch("https://ai-gateway.vercel.sh/v1/evaluate", {
      method: "POST",
      signal: deadline,
      headers: {
        Authorization:
          "Bearer " +
          (process.env.AI_GATEWAY_API_KEY ||
            req.headers["x-vercel-oidc-token"] ||
            process.env.VERCEL_OIDC_TOKEN),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "typesafe-ai/jev",
        state: JSON.stringify(evidence(f)),
        questions: {
          audit: {
            type: "choice",
            instructions: policy.audit,
            criteria: { yes: "Correct", no: "Incorrect" },
          },
          valid: {
            type: "choice",
            instructions: "Is this a single readable claim?",
            criteria: { yes: "Readable", no: "Invalid" },
          },
          field: {
            type: "choice",
            instructions: policy.field,
            criteria: {
              paid: "Insurer payment",
              patient: "Patient responsibility",
              allowed: "Approved",
              check: "Bulk check",
              unknown: "Other or absent",
            },
          },
        },
      }),
    });
    if (!response.ok)
      return res.status(502).json({
        upstream: response.status,
        code: (await response.json()).error?.code,
      });
    const { answers: a } = await response.json();
    const result = {
      audit: a.audit.choice,
      valid: a.valid.choice,
      field: a.field.choice,
    };
    cache.set(i, result);
    return res.json(result);
  } catch {
    return res.status(503).end();
  }
};
