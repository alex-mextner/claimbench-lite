const base =
  "Claim #: AX42\nStatus: Paid\nCheck amount: $4100\nPaid amount: $56.92\nProcedure: 99214 | Paid: 36.92\nProcedure: 85025 | Paid: 20.00";
const samples = {
  Balanced: base,
  Mismatch: base.replace("36.92", "36.91"),
  Pending: "Claim: P12\nStatus: Pending\nReason: Under review",
  Authorization: "Claim: D12\nStatus: Denied\nReason: Missing authorization",
  Exception: base + "\nProcedure: J3590 | Status: Denied | Paid: 0",
  Variant: base.replace("Paid amount", "Payment amunt"),
  Corrupt: "??? \uFFFD",
};
const labels = {
  claim: ["claim", "claim number", "claim id"],
  status: ["status", "claim status"],
  paid: ["paid", "paid amount", "payment amount", "amount paid", "total paid"],
  allowed: ["allowed", "allowed amount"],
  patient: ["patient responsibility", "patient responsibility amount"],
  code: ["procedure", "procedure code", "cpt"],
  reason: ["reason", "denial reason"],
  check: ["check amount", "check number", "check date"],
};
// Pad both ends so short labels and word boundaries contribute to the trigram set.
function grams(s) {
  return new Set(
    ("  " + s + "  ")
      .match(/(?=(...))/g)
      ?.map((_, i) => ("  " + s + "  ").slice(i, i + 3)),
  );
}
// Compare each class by its best Dice score. Reject close runners-up to avoid guessing.
function classify(s, calls) {
  let closest = "",
    top = 0,
    key = "unknown",
    second = 0;
  const a = grams(s);
  for (const [k, names] of Object.entries(labels)) {
    const scores = names.map((n) => {
      const b = grams(n);
      const shared = [...a].filter((x) => b.has(x)).length;
      const score = (2 * shared) / (a.size + b.size);
      calls.push({ a: s, b: n, shared, left: a.size, right: b.size, score });
      return score;
    });
    const score = Math.max(...scores);
    if (score > top) {
      closest = names[scores.indexOf(score)];
      second = top;
      top = score;
      key = k;
    } else second = Math.max(second, score);
  }
  return [top >= 0.74 && top - second > 0.09 ? key : "unknown", top, closest];
}
// Reject fractions of a cent instead of rounding a malformed amount into a match.
function cents(s) {
  const m = /^\$?(\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.(\d{1,2}))?$/.exec(s);
  return m
    ? Number(m[1].replaceAll(",", "")) * 100 +
        Number((m[2] || "").padEnd(2, "0"))
    : null;
}
const usd = (n) =>
  "$" + Math.floor(n / 100) + "." + String(n % 100).padStart(2, "0");
// Use edit distance as a second check, not as a probability. Labels are capped at 64 characters.
function edits(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row.push(
        Math.min(
          prev[j] + 1,
          row[j - 1] + 1,
          prev[j - 1] + Number(a[i - 1] !== b[j - 1]),
        ),
      );
    prev = row;
  }
  return prev[b.length];
}
// Only accept an inferred paid amount when scope, type and independent totals agree.
// A model may nominate a synonym; it may not break a tie or override a conflicting field.
function verifyCandidates(c, trace, errors, calls) {
  const inferred = trace.filter(
    (t) => t.percent < 100 && t.field !== "unknown" && !t.problem,
  );
  if (!inferred.length) return;
  const complete =
    c.paid != null &&
    c.lines.length > 0 &&
    c.lines.every((l) => l.paid != null);
  const balanced =
    complete && c.lines.reduce((a, l) => a + l.paid, 0) === c.paid;
  for (const t of inferred) {
    const ranking = Object.entries(labels)
      .map(([key, variants]) => [
        key,
        Math.min(
          ...variants.map((s) => {
            const distance = edits(t.normalized, s);
            calls.push({ a: t.normalized, b: s, distance });
            return distance;
          }),
        ),
      ])
      .sort((a, b) => a[1] - b[1]);
    const [[winner, distance], [, next]] = ranking;
    const typo =
      !/unpaid|not paid|patient|check|billed|copay|deduct|allowed/.test(
        t.normalized,
      ) &&
      winner === t.field &&
      distance <= 2 &&
      distance < next;
    const nominated =
      t.assisted &&
      !/patient|allowed|check|billed|copay|deduct|unpaid|not paid/.test(
        t.normalized,
      ) &&
      !(winner !== t.field && distance <= 2);
    const supported =
      t.field === "paid" &&
      (typo || nominated) &&
      inferred.length === 1 &&
      balanced &&
      c.paid > 0 &&
      ["PAID", "FINALIZED"].includes(c.status) &&
      !errors.length;
    if (supported) {
      t.evidence = t.repaired
        ? "Cyrillic lookalike repaired · currency and totals agree"
        : (typo
            ? "Unique spelling match, " + distance + " edit(s)"
            : "Kev proposed this label") +
          " · currency parsed · one candidate in scope · claim and lines agree";
    } else {
      t.problem = "Review mapping";
      errors.push("Verify inferred field: " + t.source);
    }
  }
}
// A procedure starts a new scope. Later amounts belong to that line until the next code.
function parse(raw, aliases = {}) {
  const calls = { dice: [], edit: [], rules: {} };
  let c = { lines: [] },
    r = c,
    errors = [],
    trace = [];
  let text = raw
    .slice(0, 32000)
    .normalize("NFKC")
    .replaceAll("â€“", "-")
    .replaceAll("Â ", " ");
  calls.source = { text };
  calls.parts = [];
  calls.labels = [];
  if (
    !text.trim() ||
    raw.length > 32000 ||
    text.includes("\uFFFD") ||
    text.includes("\0")
  )
    errors.push("Missing, oversized or damaged input");
  calls.source.issues = [...errors];
  let segment = -1;
  for (let part of text.split(/[\n|;\t]/)) {
    segment++;
    if (!part.trim()) continue;
    const m = /^([^:=]{1,64})[:=](.+)$/.exec(part.trim());
    calls.parts.push(
      m ? { segment, label: m[1], value: m[2] } : { segment, unreadable: part },
    );
    if (!m) {
      errors.push("Unreadable field");
      continue;
    }
    // Repair a known Cyrillic lookalike only inside an English label. Never edit values.
    const repaired = /[аА]/.test(m[1]);
    let name = m[1]
      .replace(/[аА]/g, "a")
      .toLowerCase()
      .replace(/[^a-z ]/g, "")
      .trim()
      .replace(/ +/g, " ");
    calls.labels.push({ segment, normalized: name, repaired });
    let [k, score, closest] = classify(name, calls.dice),
      assisted = false,
      v = m[2].trim();
    // Removing unrelated characters can turn "Paid 2" into a false exact match.
    if (repaired && score === 1)
      score = classify(m[1].toLowerCase().trim(), calls.dice)[1];
    if (/[^a-zA-ZаА #]/.test(m[1].trim())) {
      k = "unknown";
      score = 0;
      closest = "";
    }
    if (aliases.exactOnly && score < 1) k = "unknown";
    if (
      Object.hasOwn(aliases, name) &&
      Object.hasOwn(labels, aliases[name]) &&
      score < 1
    ) {
      k = aliases[name];
      // A model can change the mapping, never the measured spelling similarity.
      assisted = true;
    }
    trace.push({
      segment,
      normalized: name,
      repaired,
      source: m[1].trim(),
      rawValue: v,
      closest,
      field: k,
      assisted,
      scope:
        k === "check"
          ? "Check"
          : k === "code"
            ? "Line " + (c.lines.length + 1)
            : r === c
              ? "Claim"
              : "Line " + c.lines.length,
      percent: score === 1 ? 100 : Math.min(99, Math.round(score * 100)),
    });
    if (k === "unknown") {
      errors.push("Unknown field");
      continue;
    }
    // A single check can cover many claims. Its total is never part of this reconciliation.
    if (k === "check") continue;
    if (k === "code") {
      r = {};
      c.lines.push(r);
    }
    if (k in r) {
      trace.at(-1).problem = "Duplicate";
      errors.push("Repeated field");
      continue;
    }
    if (["paid", "allowed", "patient"].includes(k)) {
      v = cents(v);
      if (v === null) {
        trace.at(-1).problem = "Invalid money";
        errors.push("Invalid money");
      }
    }
    if (k === "status") v = v.toUpperCase().replace("FINALISED", "FINALIZED");
    r[k] = v;
  }
  verifyCandidates(c, trace, errors, calls.edit);
  calls.parseIssues = [...errors];
  return { c, errors, trace, calls };
}
const auth = (s) =>
  /^(missing authorization|authorization missing|unauthenticated services)$/i.test(
    s,
  );
const rules = [
  function status(c, e) {
    if (!c.claim) e.push("Missing claim ID");
    for (let r of [c, ...c.lines]) {
      if (r.code === "J3590" && r.status === "DENIED") continue;
      let s = r === c ? r.status : r.status || "UNSPECIFIED";
      if (s === "DENIED")
        e.push(
          (r.code || "Claim") + " denied. " + (r.reason || "Verify reason"),
        );
      else if (s === "PENDING") {
        if (!/^(under review|in progress|processing)$/i.test(r.reason))
          e.push("Review pending reason. " + (r.reason || "Missing"));
      } else if (!["PAID", "FINALIZED"].includes(s) && !(r !== c && !r.status))
        e.push("Verify status");
    }
  },
  // Incomplete input is a verification failure, not evidence of a monetary difference.
  function money(c, e, evidence = {}) {
    Object.assign(evidence, {
      compared: false,
      totalCents: null,
      deltaCents: null,
      zeroPaymentCheck: false,
    });
    if (!["PAID", "FINALIZED"].includes(c.status)) return;
    evidence.zeroPaymentCheck = c.paid === 0;
    if (
      c.paid == null ||
      !c.lines.length ||
      c.lines.some((x) => x.paid == null)
    ) {
      const missing = c.lines.filter((l) => l.paid == null).map((l) => l.code);
      e.push(
        "Cannot verify payment: " +
          [
            c.paid == null ? "missing claim total" : "",
            !c.lines.length ? "no line items" : "",
            missing.length
              ? "missing or invalid paid amount for " + missing.join(", ")
              : "",
          ]
            .filter(Boolean)
            .join("; "),
      );
    } else if (!e.some((x) => /field|input|money/.test(x))) {
      const total = c.lines.reduce((a, x) => a + x.paid, 0);
      Object.assign(evidence, {
        compared: true,
        totalCents: total,
        deltaCents: c.paid - total,
      });
      if (total !== c.paid)
        e.push(
          "Claim paid " +
            usd(c.paid) +
            " differs from line total " +
            usd(total),
        );
    }
    if (
      c.paid === 0 &&
      (c.allowed == null || c.patient == null || c.allowed !== c.patient)
    )
      e.push("Verify allowed and patient responsibility");
  },
];
// Keep routing deterministic even when a model suggests a label.
function analyze(raw, aliases) {
  const start = performance.now();
  const { c, errors, trace, calls } = parse(raw, aliases);
  const parsed = performance.now();
  for (let rule of rules) {
    const n = errors.length;
    const before = performance.now();
    const previousIssues = errors.slice();
    const evidence = {};
    rule(c, errors, evidence);
    calls.rules[rule.name] = {
      previousIssues,
      evidence,
      ms: performance.now() - before,
      issues: errors.slice(n),
    };
  }
  const checked = performance.now();
  const issues_found = [...new Set(errors)];
  calls.routeInput = { claim: c, issues: issues_found };
  let bad = issues_found.length > 0;
  let follow_up_reason = bad
    ? c.status === "DENIED" && auth(c.reason)
      ? "REFERRAL/AUTH"
      : "NEEDS ATTENTION"
    : c.status === "PENDING"
      ? "IN PROCESS"
      : "TO BE PAID";
  let note = [
    "Claim#",
    c.claim,
    c.status,
    c.lines.some((x) => x.code === "J3590" && x.status === "DENIED")
      ? "J3590 denial ignored."
      : "",
    ...issues_found,
    c.paid != null ? "Paid " + usd(c.paid) : "",
    ...c.lines.map((x) => x.code + " " + (x.paid != null ? usd(x.paid) : "")),
  ]
    .join(" ")
    .replace(/[^a-zA-Z0-9 #$.,:()/-]/g, " ")
    .replace(/ +/g, " ")
    .trim()
    .slice(0, 480);
  const output = {
    issues_found,
    follow_up_reason,
    follow_up_date: bad ? "" : "+4w",
    note,
  };
  calls.validation = validateOutput(output);
  if (!Object.values(calls.validation).every(Boolean))
    throw Error("Invalid result");
  const end = performance.now();
  return {
    output,
    calls,
    c,
    trace,
    timing: {
      parse: parsed - start,
      rules: checked - parsed,
      format: end - checked,
      total: end - start,
    },
  };
}
// Inspect the emitted record itself so imported or modified results can also be checked.
function validateOutput(record) {
  const {
    issues_found: issues,
    follow_up_reason: route,
    follow_up_date: date,
    note,
  } = record ?? {};
  const validIssues =
    Array.isArray(issues) &&
    issues.every((x) => typeof x === "string" && x.trim().length > 0);
  const urgent = validIssues && issues.length > 0;
  return {
    issuesAreStrings: validIssues,
    validRoute:
      validIssues &&
      (urgent
        ? ["REFERRAL/AUTH", "NEEDS ATTENTION"]
        : ["IN PROCESS", "TO BE PAID"]
      ).includes(route),
    dateMatchesIssues: validIssues && date === (urgent ? "" : "+4w"),
    validNote:
      typeof note === "string" &&
      note.trim().length > 0 &&
      note.length <= 480 &&
      /^[a-zA-Z0-9 #$.,:()/-]+$/.test(note),
  };
}
if (typeof module !== "undefined")
  module.exports = { analyze, samples, validateOutput };

const fixtures = [];
function add(name, text, route, label = "", target = "unknown") {
  fixtures.push({ name, text, route, label, target });
}
const ok = "TO BE PAID",
  bad = "NEEDS ATTENTION",
  wait = "IN PROCESS",
  authRoute = "REFERRAL/AUTH";
for (const [i, [n, s]] of Object.entries(samples).entries())
  add(
    n,
    s,
    [ok, bad, wait, authRoute, ok, ok, bad][i],
    i === 5 ? "Payment amunt" : "",
    i === 5 ? "paid" : "unknown",
  );
for (const label of [
  "Insurance remitted",
  "Plan disbursement",
  "Amount reimbursed",
  "Insurer payout",
  "Paid amt",
  "Paid ammount",
  "Payment issued",
  "Paid by payer",
  "Net paid",
  "Paid amount",
  "Total paid",
  "Paid",
])
  add(label, base.replace("Paid amount", label), ok, label, "paid");
for (const [n, s, r] of [
  ["Tabs", base.replaceAll("\n", "\t"), ok],
  ["Equals", base.replaceAll(":", "="), ok],
  ["Fullwidth", base.replace("56.92", "５６.９２"), ok],
  ["Truncated", base.slice(0, -6), bad],
  ["Duplicate", base + "\nPaid: 20", bad],
  ["Check only", "Claim: A\nStatus: Paid\nCheck amount: 93", bad],
  [
    "Zero match",
    "Claim: A\nStatus: Paid\nPaid: 0\nAllowed: 9\nPatient responsibility: 9\nCPT: 10001\nPaid: 0",
    ok,
  ],
  [
    "Zero gap",
    "Claim: A\nStatus: Paid\nPaid: 0\nAllowed: 9\nPatient responsibility: 7\nCPT: 10001\nPaid: 0",
    bad,
  ],
  ["Denied line", base + "\nStatus: Denied\nReason: Duplicate", bad],
  ["Finalised", base.replace("Status: Paid", "Status: Finalised"), ok],
  [
    "Negative auth",
    "Claim: A\nStatus: Denied\nReason: Authorization not required",
    bad,
  ],
  ["Records", "Claim: A\nStatus: Pending\nReason: Send records", bad],
  ["Processing", "Claim: A\nStatus: Pending\nReason: Processing", wait],
  ["Random", "buy milk", bad],
  ["Multiple", base + "\n" + base, bad],
  ["Fractions", base.replace("20.00", "20.001"), bad],
  ["NBSP", base.replaceAll(" ", "\u00a0"), ok],
  ["Comma", base.replace("56.92", "1,056.92").replace("20.00", "1,020.00"), ok],
  ["Mixed script", base.replace("Paid amount", "Pаid amount"), ok],
  ["Empty", "", bad],
  ["No lines", base.split("Procedure")[0], bad],
])
  add(n, s, r);
if (typeof module !== "undefined") module.exports.fixtures = fixtures;
