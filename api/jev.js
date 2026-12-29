// Only fixture IDs reach this endpoint. Never forward browser-supplied claim text.
const { fixtures, analyze } = require("../engine");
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
  if (cache.has(i)) return res.json(cache.get(i));
  const f = fixtures[i];
  try {
    const response = await fetch("https://ai-gateway.vercel.sh/v1/evaluate", {
      method: "POST",
      signal: AbortSignal.timeout(8500),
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
        state: JSON.stringify({
          source: f.text,
          label: f.label,
          proposal: analyze(f.text).output,
        }),
        questions: {
          audit: {
            type: "choice",
            instructions:
              "Does the proposed route agree with the source? Flag mismatched line payments, denials except J3590, and missing information. Routine pending is in process.",
            criteria: { yes: "Correct", no: "Incorrect" },
          },
          valid: {
            type: "choice",
            instructions: "Is this a single readable claim?",
            criteria: { yes: "Readable", no: "Invalid" },
          },
          field: {
            type: "choice",
            instructions: "Map indicated label. If absent select unknown.",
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
      return res
        .status(502)
        .json({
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
