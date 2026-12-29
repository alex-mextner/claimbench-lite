// The fixture oracle scores routes only. A judge also considers follow-up dates.
const assert = require("node:assert/strict");
const { fixtures, analyze } = require("../engine");
const catalog = require("../catalog")(fixtures);
global.window = {};
require("../runs");
const [judge, lint] = window.measured;
for (const [tool, rows] of Object.entries({ judge, lint })) {
  assert.equal(rows.length, catalog.length);
  const times = rows.map((row) => row[1]).sort((a, b) => a - b);
  const percentile = (p) => times[Math.ceil((times.length * p) / 100) - 1];
  console.log(tool, "p50 p95 p99 max (ms)", [50, 95, 99, 100].map(percentile));
}
for (const [start, end] of [
  [0, fixtures.length],
  [fixtures.length, catalog.length],
]) {
  const matrix = [
    [0, 0],
    [0, 0],
  ];
  for (let i = start; i < end; i++) {
    const f = catalog[i];
    const [vote, , , , route] = judge[i];
    assert.equal(
      route,
      analyze(f.text).output.follow_up_reason,
      "Stale baseline at " + i,
    );
    assert.ok(["yes", "no"].includes(vote));
    assert.ok(Number.isInteger(lint[i][0]) && lint[i][0] >= 0);
    matrix[Number(route !== f.route)][Number(vote === "no")]++;
  }
  console.log(
    end - start,
    "cases, rows match/mismatch, columns yes/no",
    matrix,
  );
}
console.log(
  "Pages with writing flags",
  lint.filter((row) => row[0] > 0).length,
);
