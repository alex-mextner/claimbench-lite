// Ground truth comes from the scenario, independently of the parser.
// Vary separators, aliases, claim status, amounts and service line count.
function buildCatalog(original) {
  const all = original.map((f) => ({ ...f, group: "Handwritten 40" }));
  const scenarios = [
    "Balanced",
    "Underpayment",
    "Overpayment",
    "No payment",
    "Responsibility gap",
    "Routine review",
    "Records needed",
    "Authorization",
    "Other denial",
    "Exempt denial",
    "Line denial",
    "Damaged amount",
    "Missing line",
    "Misspelled label",
    "Unknown label",
    "Duplicate field",
    "Legacy check",
    "No claim ID",
    "Finalised",
    "Authorization waived",
  ];
  for (let n = 0; n < 5000; n++) {
    const type = n % scenarios.length,
      v = Math.floor(n / scenarios.length);
    const pick = (options, step = 1) =>
      options[Math.floor(v / step) % options.length];
    const sep = pick([": ", " = ", ":", " : "], 3),
      fields = [];
    const put = (k, value) => fields.push(k + sep + value);
    const amount = (x) => (v % 2 ? "$" : "") + (x / 100).toFixed(2);
    const id = "CB" + (10000 + n);
    if (type !== 17) put(pick(["Claim", "Claim ID", "Claim number"]), id);
    const status =
      type === 5 || type === 6
        ? "Pending"
        : [7, 8, 19].includes(type)
          ? "Denied"
          : type === 18
            ? "Finalised"
            : pick(["Paid", "Finalized", "PAID"], 7);
    put(pick(["Status", "Claim status"], 5), status);
    if (v % 2 || type === 16) put("Check amount", amount(900000 + v));
    let route = "TO BE PAID";
    if ([5, 6, 7, 8, 19].includes(type)) {
      const reasons = {
        5: pick(["Processing", "Under review", "In progress"]),
        6: pick(["Send records", "Supply documentation", "Verify subscriber"]),
        7: pick([
          "Missing authorization",
          "Authorization missing",
          "Unauthenticated services",
        ]),
        8: pick(["Duplicate", "Coverage ended", "Late filing"]),
        19: "Authorization not required",
      };
      put("Reason", reasons[type]);
      route =
        type === 5
          ? "IN PROCESS"
          : type === 7
            ? "REFERRAL/AUTH"
            : "NEEDS ATTENTION";
    } else {
      const zero = type === 3 || type === 4;
      const lines = Array.from({ length: 1 + (v % 6) }, (_, i) =>
        zero ? 0 : 100 + ((v * 701 + i * 931 + n * 37) % 27000),
      );
      const total = lines.reduce((a, b) => a + b, 0);
      const difference =
        (type === 1 ? -1 : type === 2 ? 1 : 0) * pick([1, 10, 100, 2500], 2);
      put(
        type === 13
          ? "Payment amunt"
          : type === 14
            ? "Plan disbursement"
            : pick(["Paid amount", "Amount paid", "Total paid", "Paid"], 11),
        amount(Math.max(0, total + difference)),
      );
      if (zero) {
        put("Allowed", amount(1200 + v));
        put("Patient responsibility", amount(1200 + v + (type === 4 ? 1 : 0)));
      }
      if (type === 15) put("Paid", amount(total));
      lines.forEach((value, i) => {
        put(
          pick(["CPT", "Procedure code", "Procedure"], 9),
          String(99210 + ((i + v) % 8)),
        );
        if (v % 3 === 0) put("Status", "Paid");
        if (type !== 12 || i !== 0)
          put("Paid", type === 11 && i === 0 ? "$??" : amount(value));
      });
      if (type === 9 || type === 10) {
        put("Procedure", type === 9 ? "J3590" : "85025");
        put("Status", "Denied");
        put("Reason", "Duplicate");
        put("Paid", "0");
      }
      if ([1, 2, 4, 10, 11, 12, 15, 17].includes(type))
        route = "NEEDS ATTENTION";
    }
    const group = scenarios[type];
    all.push({
      name: group + " · " + id,
      group,
      text: fields.join(pick(["\n", " | ", ";\n", "\t"], 13)),
      route,
    });
  }
  return all;
}
if (typeof module !== "undefined") module.exports = buildCatalog;
