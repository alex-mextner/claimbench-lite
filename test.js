const { analyze, samples } = require("./engine");
const assert = require("node:assert/strict");
Object.values(samples).forEach((s, i) =>
  assert.equal(
    analyze(s).output.follow_up_reason,
    [
      "TO BE PAID",
      "NEEDS ATTENTION",
      "IN PROCESS",
      "REFERRAL/AUTH",
      "TO BE PAID",
      "TO BE PAID",
      "NEEDS ATTENTION",
    ][i],
  ),
);
// Alternate balanced and one-cent discrepancies to exercise both branches.
const cases = Array.from({ length: 40 }, (_, i) =>
  samples.Balanced.replace("36.92", String(10 + i)).replace(
    "56.92",
    String(30 + i + (i % 2) * 0.01),
  ),
);
const times = [];
for (let j = 0; j < 100; j++) {
  let t = performance.now();
  cases.forEach((s, i) =>
    assert.equal(analyze(s).output.issues_found.length, i % 2),
  );
  times.push(performance.now() - t);
}
console.log("40 claims p95 ms", times.sort((a, b) => a - b)[94]);

const { fixtures } = require("./engine");
const snapshot = require("./results.json");
assert.equal(fixtures.length, 40);
assert.deepEqual(
  [0, 1, 2].map(
    (i) =>
      fixtures.filter((f) => {
        const opts = { exactOnly: i === 0 };
        if (i === 2 && f.label && snapshot[f.name].field === "paid")
          opts[f.label.toLowerCase()] = "paid";
        return analyze(f.text, opts).output.follow_up_reason === f.route;
      }).length,
  ),
  [29, 32, 38],
);
// Repeated labels must preserve scope. Model overrides keep the dictionary score.
const trace = analyze(samples.Balanced).trace;
assert.deepEqual(
  trace.filter((x) => x.field === "paid").map((x) => x.scope),
  ["Claim", "Line 1", "Line 2"],
);
assert.equal(trace[0].percent, 100);
const assisted = analyze(samples.Variant, {
  "payment amunt": "paid",
}).trace.find((x) => x.assisted);
assert.ok(assisted.percent < 100);

// Exercise every generated claim and report disagreements by scenario.
// The unknown synonym is intentionally outside the local dictionary.
const corpus = require("./catalog")(fixtures);
assert.equal(corpus.length, 5040);
assert.equal(new Set(corpus.slice(40).map((f) => f.text)).size, 5000);
for (const item of corpus.slice(40)) {
  const { output } = analyze(item.text);
  assert.equal(
    output.follow_up_reason,
    item.group === "Unknown label" ? "NEEDS ATTENTION" : item.route,
    item.name,
  );
  assert.ok(output.note.length <= 480);
}
console.log(
  "5,000 generated cases checked including 250 unknown-label fallbacks",
);

// A near spelling alone is insufficient. Even a model vote cannot make
// negated labels, duplicate amounts, and broken reconciliation trustworthy.
for (const label of [
  "Unpaid amount",
  "Not paid",
  "Paid 2",
  "Check amunt",
  "Paid amunt due",
]) {
  const raw = samples.Balanced.replace("Paid amount", label);
  const result = analyze(raw);
  assert.notEqual(result.output.follow_up_reason, "TO BE PAID", label);
}
const conflict = analyze(samples.Variant.replace("36.92", "36.91"));
assert.equal(conflict.output.follow_up_date, "");
assert.ok(conflict.trace.some((t) => t.problem === "Review mapping"));
assert.ok(analyze(samples.Variant).trace.some((t) => t.evidence));
assert.equal(
  analyze(samples.Balanced.replace("Paid amount", "Unpaid amount"), {
    "unpaid amount": "paid",
  }).output.follow_up_date,
  "",
);

// Assertions use independent constants, including cases where subtraction is invalid.
const { validateOutput } = require("./engine");
const baseRecord = analyze(samples.Balanced).output;
for (const invalid of [
  { note: " " },
  { note: "x".repeat(481) },
  { follow_up_reason: "NEEDS ATTENTION" },
  { follow_up_date: "" },
  { issues_found: [""] },
  { issues_found: null },
]) {
  assert.ok(
    Object.values(validateOutput({ ...baseRecord, ...invalid })).includes(
      false,
    ),
  );
}
for (const [source, delta, zero] of [
  [samples.Balanced, 0, false],
  [samples.Mismatch, 1, false],
  [samples.Balanced.replace("Paid: 20.00", "Paid: 21.00"), -100, false],
  [samples.Pending, null, false],
  [samples.Authorization, null, false],
  [samples.Balanced.replace("Paid: 20.00", "Paid: invalid"), null, false],
  [samples.Balanced + " | Paid: 20.00", null, false],
  [
    "Claim: A | Status: Paid | Paid: 0 | Allowed: 1 | Procedure: A | Paid: 0",
    0,
    true,
  ],
]) {
  const { calls, output } = analyze(source);
  assert.equal(calls.rules.money.evidence.compared, delta !== null);
  assert.equal(calls.rules.money.evidence.deltaCents, delta);
  assert.equal(calls.rules.money.evidence.zeroPaymentCheck, zero);
  assert.deepEqual(calls.routeInput.issues, output.issues_found);
}
