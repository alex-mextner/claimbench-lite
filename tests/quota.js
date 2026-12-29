const assert = require("node:assert/strict");
const reserve = require("../quota");
class Conflict extends Error {}
async function test() {
  let body = null;
  const store = {
    BlobPreconditionFailedError: Conflict,
    async get() {
      return (
        body && {
          statusCode: 200,
          stream: new Response(body).body,
          blob: { etag: body },
        }
      );
    },
    async put(_, data, opts) {
      if (body && opts.ifMatch !== body) throw new Conflict();
      body = data;
    },
  };
  const results = await Promise.all(
    Array.from({ length: 12 }, () => reserve(store, 0)),
  );
  assert.equal(results.filter(Boolean).length, 5);
  assert.equal(await reserve(store, 0), false);
  assert.equal(await reserve(store, 1), true);
  assert.equal(await reserve(store, 0), false);
  body = "bad";
  await assert.rejects(reserve(store, 2));
}
test();
