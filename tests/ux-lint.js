// Repository-specific UX checks. Test the rendered UI rather than its source strings alone.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
async function check() {
  const browser = await chromium.launch();
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.setDefaultTimeout(4500);
      const errors = [];
      page.on("pageerror", (err) => errors.push(err.message));
      await page.goto(
        process.env.DEMO_URL ||
          pathToFileURL(process.cwd() + "/index.html").href,
      );
      await page.locator("#pick").selectOption("5");
      assert.equal(await page.locator("#pick option").count(), 5040);
      if (width === 390) {
        await page.click("#expandFlow");
        assert.ok(
          await page
            .locator(".map")
            .evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
        );
        await page.click("#expandFlow");
      }
      assert.equal(await page.locator("#quick").count(), 0);
      assert.ok((await page.locator("#pick").boundingBox()).width < 330);
      assert.match(
        await page.locator("#details").innerText(),
        /Independent Kev route: TO BE PAID/,
      );
      // Verify the contents of every inspector, including both skipped integrations.
      const nodes = await page.evaluate(() => {
        const evidence = {};
        for (const node of document.querySelectorAll("#pipeline button")) {
          node.click();
          const panel = document.getElementById("stage");
          evidence[node.dataset.node] = [
            panel.innerText,
            ...Array.from(panel.querySelectorAll("pre"), (p) => p.textContent),
          ];
        }
        return evidence;
      });
      const input = (id) => nodes[id][1],
        out = (id) => JSON.parse(nodes[id][2]);
      assert.equal(Object.keys(nodes).length, 18);
      assert.ok(input("source").includes("Payment amunt"));
      assert.equal(out("source").text, input("split"));
      assert.equal(out("split")[3].label, "Payment amunt");
      assert.equal(JSON.parse(input("clean"))[3].label, "Payment amunt");
      assert.equal(out("clean")[3].normalized, "payment amunt");
      assert.match(nodes.dice[0], /176 Dice/);
      assert.match(nodes.edit[0], /22 calls/);
      assert.equal(input("crf"), input("source"));
      assert.deepEqual(out("crf")[0][0], ["Claim", "F"]);
      assert.equal(out("mapped").claimInCents.paid, 5692);
      assert.deepEqual(out("scope").excludedSegments, [2]);
      assert.equal(out("amounts").explanation.deltaCents, 0);
      assert.equal(JSON.parse(input("status")).claim.status, "PAID");
      assert.deepEqual(out("status").addedIssues, []);
      assert.deepEqual(out("route"), JSON.parse(input("validate")));
      assert.ok(Object.values(out("validate")).every(Boolean));
      assert.deepEqual(out("result"), out("route"));
      assert.equal(out("review").queue, out("route").follow_up_reason);
      assert.equal(out("lint").batch.writingFlags, 0);
      assert.equal(out("kev").batch.routeAudit, "no");
      for (const id of ["jev", "llm"]) {
        assert.equal(nodes[id].length, 1);
        assert.match(nodes[id][0], /No call/);
      }
      const score = page.locator("#src em").filter({ hasText: "83%" });
      await score.hover();
      assert.match(
        await page.locator("#tooltip").innerText(),
        /currency parsed/,
      );
      assert.match(await score.innerText(), /totals agree/);
      await page.locator("#src span").nth(1).hover();
      assert.match(
        await page.locator("#out .hit").first().innerText(),
        /TO BE PAID/,
      );
      await page.locator("#prev").click();
      assert.equal(await page.locator("#pick").inputValue(), "4");
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.locator("#pick").selectOption("1352");
      await page.click("[data-node=amounts]");
      assert.match(await page.innerText("#stage"), /"compared": false/);
      assert.match(await page.innerText("#stage"), /"deltaCents": null/);
      const calc = page.locator("#math");
      assert.match(await calc.innerText(), /800[.]10/);
      assert.match(await calc.innerText(), /132[.]09 unexplained/);
      await calc.locator("span").first().hover();
      for (const panel of ["src", "middle", "out"])
        assert.ok(await page.locator("#" + panel + " .hit").count());
      await page.click("[data-node=kev]");
      assert.match(await page.innerText("#stage"), /baselineRoute/);
      assert.match(await page.innerText("#stage"), /parsedCents/);
      assert.match(await page.innerText("#estimate"), /synthetic reference/);
      await page.click("[data-node=lint]");
      assert.match(await page.innerText("#stage"), /writingFlags/);
      await page.locator("[data-node=jev]").click();
      assert.match(
        await page.locator("#stage").innerText(),
        /No remote request/,
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.locator("#pick").selectOption("5");
      await page.locator("[data-node=dice]").click();
      assert.match(
        await page.locator("#stage").innerText(),
        /Dice comparisons/,
      );
      await page.click("[data-node=edit]");
      assert.equal(await page.locator("#stage option").count(), 22);
      assert.match(await page.innerText(".walk"), /Insert “o” at position 11/);
      assert.deepEqual(await page.locator("#stage strong").allTextContents(), [
        "payment amunt",
        "payment amount",
        "1",
      ]);
      assert.doesNotMatch(
        await page.innerText("#stage"),
        /Dice|evidence|currency/,
      );
      assert.equal(
        await page.locator("#arrow").getAttribute("markerUnits"),
        "userSpaceOnUse",
      );
      assert.equal(await page.locator(".wire[d*=C]").count(), 0);
      for (const [label, kind] of [
        ["amunt", "missing"],
        ["ammount", "wrong"],
        ["amxunt", "wrong"],
      ]) {
        await page.click("#edit");
        const input = (await page.inputValue("#raw")).replace(
          /Payment .+?:/,
          "Payment " + label + ":",
        );
        await page.fill("#raw", input);
        await page.click("#edit");
        assert.equal(await page.locator("#src i." + kind).count(), 1);
        assert.ok(
          (await page.textContent("#src")).includes("Payment " + label),
        );
      }
      assert.equal(await page.locator("#pipeline button").count(), 18);
      assert.equal(await page.locator(".wire").count(), 21);
      await page.click("[data-node=kev]");
      assert.doesNotMatch(
        await page.innerText("#stage"),
        /baselineRoute|parsedCents|routeAudit/,
      );
      await page.click("[data-node=crf]");
      assert.match(await page.innerText("#estimate"), /F field/);
      assert.match(await page.innerText("#src"), /“paid”/);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
check().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
