// A local-only runner for catalogue examples. No arbitrary text or model URLs in requests.
const { fixtures, analyze } = require("../engine");
const evidence = require("../cases");
const policy = require("../policy.json");
const endpoint = "https://claimbench-lite.vercel.app/api/jev";
async function cascade(id, request = fetch, env = process.env) {
  const start = performance.now(),
    events = [];
  if (!Number.isInteger(id) || id < 0 || id >= fixtures.length)
    throw Error("Select a fixture index from 0 through 39");
  const f = fixtures[id],
    state = evidence(f);
  const { trace } = analyze(f.text);
  const finish = (reason) => ({
    events,
    reason,
    elapsedMs: performance.now() - start,
    proposal: state.proposal,
  });
  if (
    !trace.some((t) => t.problem || t.percent < 100) &&
    !state.proposal.issues_found.length
  )
    return finish("Unambiguous");
  async function call(name, url, input, limit, key) {
    const remaining = Math.floor(9600 - (performance.now() - start));
    if (remaining < 250) throw Error("Deadline");
    const body = JSON.stringify(input);
    const entry = { name, input, bytesIn: Buffer.byteLength(body) };
    events.push(entry);
    const before = performance.now();
    try {
      const response = await request(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(key ? { Authorization: "Bearer " + key } : {}),
        },
        redirect: "error",
        body,
        signal: AbortSignal.timeout(Math.min(remaining, limit)),
      });
      entry.status = response.status;
      if (!response.ok) throw Error("Unavailable");
      const raw = await response.text();
      entry.bytesOut = Buffer.byteLength(raw);
      entry.output = JSON.parse(raw);
      return entry.output;
    } finally {
      entry.ms = performance.now() - before;
    }
  }
  try {
    if (!env.KEV_TOKEN) return finish("Review: local Kev not configured");
    const kev = await call(
      "Kev",
      "http://127.0.0.1:18100/v1/systemone",
      {
        model: "kev-4b",
        state: JSON.stringify(state),
        questions: {
          audit: {
            type: "choice",
            instructions: policy.audit,
            criteria: { yes: "Correct", no: "Incorrect" },
          },
        },
      },
      2800,
      env.KEV_TOKEN,
    );
    const vote = kev.answers.audit.choice;
    if (vote === "yes")
      return finish("Kev agrees; retain deterministic checks");
    if (vote !== "no") return finish("Review: invalid Kev answer");
    const jev = await call("Jev", endpoint, { id }, 3600);
    if (jev.valid !== "yes" || !["yes", "no"].includes(jev.audit))
      return finish("Review: inconclusive Jev");
    if (jev.audit === "no") return finish("Review: both judges object");
    if (!env.LOCAL_LLM_MODEL)
      return finish("Review: disagreement, local LLM unavailable");
    const reply = await call(
      "LLM",
      "http://127.0.0.1:11434/api/chat",
      {
        model: env.LOCAL_LLM_MODEL,
        stream: false,
        format: "json",
        messages: [
          {
            role: "system",
            content:
              "Explain only the routing dispute. Return a JSON object with a single string explanation. Never suggest new monetary amounts.",
          },
          { role: "user", content: JSON.stringify({ state, kev: vote, jev }) },
        ],
      },
      3000,
    );
    const note = JSON.parse(reply.message.content);
    if (typeof note.explanation !== "string" || !note.explanation.trim())
      return finish("Review: invalid explanation");
    return finish("Review: advisory explanation available");
  } catch {
    return finish(
      "Review: tool unavailable, malformed response or deadline reached",
    );
  }
}
module.exports = cascade;
if (require.main === module)
  cascade(Number(process.argv[2])).then((x) =>
    console.log(JSON.stringify(x, null, 2)),
  );
