// Shared fixed-window reservation. A failed reservation never starts a model.
async function reserve(store, minute, signal) {
  const path = "limits/jev-minute.json";
  for (let attempt = 0; attempt < 5; attempt++) {
    const prev = await store.get(path, {
      access: "private",
      useCache: false,
      abortSignal: signal,
    });
    if (prev && (prev.statusCode !== 200 || !prev.blob.etag))
      throw Error("Quota state unavailable");
    const row = prev
      ? await new Response(prev.stream).json()
      : { minute, count: 0 };
    if (
      !Number.isSafeInteger(row.count) ||
      row.count < 0 ||
      !Number.isSafeInteger(row.minute)
    )
      throw Error("Invalid quota state");
    if (row.minute > minute) return false;
    const count = row.minute === minute ? row.count : 0;
    if (count >= 5) return false;
    try {
      await store.put(path, JSON.stringify({ minute, count: count + 1 }), {
        access: "private",
        contentType: "application/json",
        abortSignal: signal,
        addRandomSuffix: false,
        allowOverwrite: !!prev,
        ...(prev ? { ifMatch: prev.blob.etag } : {}),
      });
      return true;
    } catch (err) {
      if (
        !(err instanceof store.BlobPreconditionFailedError) &&
        !(!prev && /already exists/i.test(err.message))
      )
        throw err;
    }
  }
  return false;
}
module.exports = reserve;
