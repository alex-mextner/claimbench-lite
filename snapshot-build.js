// Keep the original field predictions for reproducibility. Compare both audits separately.
const baseline = require("./results.json"),
  second = require("./audit-v2.json");
for (const [name, entry] of Object.entries(baseline)) {
  entry.contextAudit = second[name]?.audit ?? "unavailable";
}
console.log("globalThis.snapshot=" + JSON.stringify(baseline));
