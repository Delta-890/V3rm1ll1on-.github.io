"use strict";

// Minimal generated fixtures for both archive formats. No player saves are used.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const zlib = require("node:zlib");
require("../assets/forge.js");
const html = fs.readFileSync("atlas/index.html", "utf8");
const parser = html.split("<script>(function atlas(){")[1].split("const colors=")[0];
const readWorld = new Function("document", parser + "\nreturn parse;")({
  getElementById: () => ({textContent:""}),
});
const bytes = (...values) => Buffer.from(values);
const cat = (...pieces) => Buffer.concat(pieces);
const seed = -9007199254740993n;

function nbt(little) {
  function word(value, size) {
    const out = Buffer.alloc(size);
    if (little) out.writeUIntLE(value, 0, size);
    else out.writeUIntBE(value, 0, size);
    return out;
  }
  function string(value) {
    const buffer = Buffer.from(value);
    return cat(word(buffer.length, 2), buffer);
  }
  function tag(id, key, body) { return cat(bytes(id), string(key), body); }
  function compound(key, ...fields) { return tag(10, key, cat(...fields, bytes(0))); }
  const long = Buffer.alloc(8);
  if (little) long.writeBigInt64LE(seed); else long.writeBigInt64BE(seed);
  return {tag, string, compound, word, long};
}

function javaSave() {
  const {tag, string, compound, word, long} = nbt(false);
  const level = compound("", compound("Data", tag(8, "LevelName", string("Java fixture")),
    compound("WorldGenSettings", tag(4, "seed", long))));
  const oneCompound = cat(bytes(10), word(1, 4));
  const palette = tag(9, "palette", cat(oneCompound, tag(8, "Name", string("minecraft:stone")), bytes(0)));
  const sections = tag(9, "sections", cat(oneCompound, tag(1, "Y", bytes(0)),
    compound("block_states", palette), bytes(0)));
  const chunk = zlib.deflateSync(compound("", sections));
  const region = Buffer.alloc(3 * 4096);
  region.writeUInt32BE(2 * 256 + 1, 0);
  region.writeUInt32BE(1 + chunk.length, 8192);
  region[8196] = 2;
  chunk.copy(region, 8197);
  return {"World/level.dat":zlib.gzipSync(level), "World/region/r.-1.0.mca":region};
}

function bedrockSave() {
  const {tag, string, compound, word, long} = nbt(true);
  const level = compound("", tag(8, "LevelName", string("Bedrock fixture")), tag(4, "RandomSeed", long));
  function journal(body) {
    const header = Buffer.alloc(7);
    header.writeUInt16LE(body.length, 4);
    header[6] = 1;
    return cat(header, body);
  }
  const key = Buffer.alloc(10);
  key.writeInt32LE(-32);
  key[8] = 47;
  const subchunk = cat(bytes(9,1,0,0), compound("", tag(8, "name", string("minecraft:stone"))));
  const batch = cat(Buffer.alloc(8), word(1,4), bytes(1,key.length), key, bytes(subchunk.length), subchunk);
  return {"level.dat":cat(word(10,4),word(level.length,4),level), "db/CURRENT":"MANIFEST-000001\n",
    "db/MANIFEST-000001":journal(bytes(2,2)), "db/000002.log":journal(batch)};
}

(async () => {
  for (const [edition, entries] of [["Java", javaSave()], ["Bedrock", bedrockSave()]]) {
    const world = await readWorld(new Blob([VForge.zip(entries)]));
    assert.equal(world.edition, edition);
    assert.equal(world.seed, String(seed));
    assert.equal(world.count, 1);
    assert.equal(world.warnings, 0);
    const chunk = world.dims.get("Overworld").get("-32,0");
    assert.ok(chunk.h.every(height => height === 15));
    assert.equal(world.names[chunk.b[0]], "minecraft:stone");
  }
  console.log("PASS: Java Anvil ZIP and Bedrock LevelDB journal archive import, surface and exact seed");
})().catch(error => { console.error(error); process.exitCode = 1; });
