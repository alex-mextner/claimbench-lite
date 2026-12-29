// Share the exact evidence format between offline audits and the inspector.
(function () {
  const server = typeof module !== "undefined";
  const run = server ? require("./engine").analyze : window.analyze;
  const policy = server ? require("./policy.json") : window.auditPolicy;
  function evidence(f) {
    const { c, output } = run(f.text);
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
  if (!server) {
    window.auditEvidence = evidence;
    return;
  }
  const { fixtures } = require("./engine");
  if (require.main === module)
    console.log(
      JSON.stringify(
        fixtures.map((f) => [f.name, f.text, f.label, evidence(f)]),
      ),
    );
  module.exports = evidence;
})();
