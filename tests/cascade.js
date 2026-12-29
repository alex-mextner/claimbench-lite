const assert = require("node:assert/strict");
const run = require("../tools/cascade.cjs");
async function check() {
  const env = { KEV_TOKEN: "mock", LOCAL_LLM_MODEL: "mock" };
  const replies = [
    { answers: { audit: { choice: "no" } } },
    { valid: "yes", audit: "yes" },
    { message: { content: '{"explanation":"Check route"}' } },
  ];
  const r = await run(
    5,
    async (url, opts) => {
      if (url.startsWith("https:")) {
        assert.equal(opts.headers.Authorization, undefined);
        assert.deepEqual(JSON.parse(opts.body), { id: 5 });
      }
      return Response.json(replies.shift());
    },
    env,
  );
  assert.equal(r.events.length, 3);
  assert.equal(r.proposal.follow_up_reason, "TO BE PAID");
  assert.equal(JSON.stringify(r).includes("Bearer"), false);
  assert.equal(
    (
      await run(
        0,
        async () => {
          throw Error();
        },
        env,
      )
    ).events.length,
    0,
  );
  assert.match(
    (await run(5, async () => new Response(null, { status: 429 }), env)).reason,
    /Review/,
  );
  await assert.rejects(run(40));
}
check();
