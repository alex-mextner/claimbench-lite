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
      assert.equal(await page.locator("#quick").count(), 0);
      assert.ok((await page.locator("#pick").boundingBox()).width < 330);
      assert.match(
        await page.locator("#details").innerText(),
        /Independent Kev route: TO BE PAID/,
      );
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
      const calc = page.locator("#math");
      assert.match(await calc.innerText(), /800[.]10/);
      assert.match(await calc.innerText(), /132[.]09 unexplained/);
      await calc.locator("span").first().hover();
      for (const panel of ["src", "middle", "out"])
        assert.ok(await page.locator("#" + panel + " .hit").count());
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
        await page.locator("#estimate").innerText(),
        /Dice comparisons/,
      );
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
      await page.click("[data-node=crf]");
      assert.match(await page.innerText("#stage"), /F field/);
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
