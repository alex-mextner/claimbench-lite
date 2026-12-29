const { fixtures, analyze } = require("./engine");
const policy = require("./policy.json");
function evidence(f) {
  const { c, output } = analyze(f.text);
  const total =
    c.lines.length && c.lines.every((x) => Number.isInteger(x.paid))
      ? c.lines.reduce((s, x) => s + x.paid, 0)
      : null;
  return {
    policy: policy.policy,
    source: f.text,
    label: f.label || null,
    parsedCents: c,
    lineTotalCents: total,
    amountsMatch: total !== null && c.paid != null ? total === c.paid : null,
    proposal: output,
  };
}
if (require.main === module)
  console.log(
    JSON.stringify(fixtures.map((f) => [f.name, f.text, f.label, evidence(f)])),
  );
module.exports = evidence;
