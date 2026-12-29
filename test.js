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
