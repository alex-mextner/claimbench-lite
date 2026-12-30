// Slow integration sweep. Exercise every inspector on every original catalog item.
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
async function verify() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    await page.goto(
      process.env.DEMO_URL || pathToFileURL(process.cwd() + "/index.html").href,
    );
    const count = await page.locator("#pick option").count();
    if (count !== 5040) throw Error("Incomplete catalog");
    for (let start = 0; start < count; start += 40) {
      await page.evaluate(
        ([start, end]) => {
          for (let i = start; i < end; i++) {
            selectCase(i);
            const check = (ok, name) => {
              if (!ok) throw Error("Case " + (i + 1) + ": " + name);
            };
            const data = {};
            for (const btn of document.querySelectorAll("#pipeline button")) {
              btn.click();
              const key = btn.dataset.node;
              data[key] = [...document.querySelectorAll("#stage pre")].map(
                (n) => n.textContent,
              );
              check(document.querySelector("#stage").textContent.length, key);
            }
            check(Object.keys(data).length === 18, "missing step");
            const out = (id) => JSON.parse(data[id][1]);
            check(out("source").text === data.split[0], "source");
            check(data.source[0] === catalog[i].text, "input");
            check(
              out("clean").length === out("mapped").decisions.length,
              "labels",
            );
            check(
              out("mapped").claimInCents.status ===
                JSON.parse(data.status[0]).claim.status,
              "status",
            );
            const money = out("amounts").explanation;
            const claim = out("mapped").claimInCents;
            if (money.compared) {
              check(
                money.totalCents ===
                  claim.lines.reduce((s, x) => s + x.paid, 0),
                "line sum",
              );
              check(
                money.deltaCents === claim.paid - money.totalCents,
                "delta",
              );
            } else check(money.deltaCents === null, "phantom delta");
            check(
              data.route[1] === data.validate[0] &&
                data.result[1] === data.route[1],
              "route",
            );
            check(Object.values(out("validate")).every(Boolean), "validation");
            check(
              out("review").queue === out("result").follow_up_reason,
              "queue",
            );
            check(
              out("kev").batch.routeAudit === window.measured[0][i][0],
              "audit",
            );
            check(
              out("lint").batch.writingFlags === window.measured[1][i][0],
              "writing",
            );
            check(!data.jev.length && !data.llm.length, "skipped nodes");
          }
        },
        [start, Math.min(start + 40, count)],
      );
      if (start % 400 === 0) console.log("checked", start + 40);
    }
    console.log("Verified", count, "claims and", 18 * count, "inspector views");
  } finally {
    await browser.close();
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
