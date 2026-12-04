(function (scope) {
  "use strict";

  const dimensions = new Map([["Overworld", 0], ["Nether", -1], ["End", 1]]);

  function seedView(baseURL, record) {
    if (!record || !["Java", "Bedrock"].includes(record.edition)) return null;
    const seed = record.seed;
    if (typeof seed !== "string" && !Number.isSafeInteger(seed)) return null;
    if (!/^[+-]?\d{1,20}$/.test(String(seed))) return null;
    const number = BigInt(seed);
    if (number < -(1n << 63n) || number >= (1n << 63n)) return null;
    const dimension = dimensions.get(record.dimension ?? "Overworld");
    if (dimension === undefined) return null;

    const url = new URL(baseURL);
    url.searchParams.set("seed", number.toString());
    url.searchParams.set("edition", record.edition.toLowerCase());
    url.searchParams.set("dim", dimension);
    for (const axis of ["x", "z"]) {
      const value = record.center?.[axis] ?? 0;
      if (!Number.isFinite(value) || Math.abs(value) > 30000000) return null;
      url.searchParams.set(axis, Math.round(value));
    }
    url.searchParams.set("from", "save");
    return url;
  }

  scope.VAtlasLink = { seedView };
})(globalThis);
