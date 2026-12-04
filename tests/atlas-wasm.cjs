"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const vm = require("node:vm");

async function load(name) {
  const create = require(path.resolve(__dirname, `../atlas/seed/runtime/${name}.js`));
  return create({
    locateFile(file) {
      return path.resolve(__dirname, `../atlas/seed/runtime/${file}`);
    },
  });
}

function smokeMap(module, version, seedLow, seedHigh) {
  const width = 48;
  const height = 48;
  const pointer = module._atlas_alloc(width * height * 4);
  assert.ok(pointer > 0);
  try {
    assert.equal(
      module._atlas_generate_biomes(version, 0, seedLow, seedHigh, -24, -24, 16, 64, width, height, pointer),
      0,
    );
    const values = new Int32Array(module.HEAP32.buffer, pointer, width * height);
    assert.ok(new Set(values).size >= 3, "generated map should contain multiple biomes");
    assert.ok(values.every((value) => value >= 0 && value < 512));
  } finally {
    module._atlas_free(pointer);
  }
}

function smokeStructures(module, version, seedLow, seedHigh) {
  const pointer = module._atlas_alloc(256 * 2 * 4);
  assert.ok(pointer > 0);
  try {
    const count = module._atlas_find_structures(
      version,
      0,
      seedLow,
      seedHigh,
      1,
      -4096,
      -4096,
      4096,
      4096,
      256,
      pointer,
    );
    assert.ok(count > 0 && count <= 256, "village scan should return bounded markers");
  } finally {
    module._atlas_free(pointer);
  }
}

function testBlockZoom(engine, version) {
  for (const dim of [-1, 0, 1]) {
    const width = 96, height = 97;
    const startX = -127, startZ = 1843, y = 52;
    const ptr = engine._atlas_alloc(width * height * 4);
    try {
      assert.equal(engine._atlas_generate_biomes(version, dim, 262, 1, startX, startZ, 1, y, width, height, ptr), 0);
      for (const [dx, dz] of [[0,0],[17,28],[95,96]]) {
        const id = engine.HEAP32[ptr / 4 + dz * width + dx];
        assert.equal(id, engine._atlas_get_biome(version, dim, 262, 1, startX + dx, y, startZ + dz));
      }
    } finally {
      engine._atlas_free(ptr);
    }
  }
}

async function testBedrockWorker(bedrock) {
  let reply;
  const self = {postMessage(value) { reply = value; }};
  const worker = fs.readFileSync(path.resolve(__dirname, "../atlas/seed/atlas-worker.js"), "utf8");
  vm.runInNewContext(worker, {self, importScripts() {}, createCubiomesBedrock: () => bedrock});
  async function generate(seed, version = 2650) {
    const config = {seed, version, edition:"bedrock", dimension:0, y:63,
      centerX:0, centerZ:0, scale:1, width:96, height:96, structures:[]};
    await self.onmessage({data:{id:1, config}});
    return reply;
  }
  const low = await generate("262"), high = await generate("4294967558");
  assert.ok(low.ok && high.ok);
  const origin = 48 * 96 + 48;
  assert.equal(low.result.biomeIds[origin], 14);
  assert.equal(high.result.biomeIds[origin], 2);
  for (const seed of ["-9223372036854775808", "9223372036854775807"]) assert.ok((await generate(seed)).ok);
  for (const seed of ["9223372036854775808", "1.5"]) assert.equal((await generate(seed)).ok, false);
  assert.equal((await generate("4294967558", 1180)).ok, false);
}

(async () => {
  const java = await load("cubiomes-java");
  const bedrock = await load("cubiomes-bedrock");

  assert.equal(java._atlas_self_test(), 1);
  assert.equal(bedrock._atlas_self_test(), 1);
  assert.equal(java._atlas_get_biome(1182, 0, 262, 0, 0, 63, 0), 14);

  smokeMap(java, 1213, 12345, 0);
  smokeMap(bedrock, 12160, 12345, 0);
  smokeStructures(java, 1213, 12345, 0);
  smokeStructures(bedrock, 12160, 12345, 0);
  testBlockZoom(java, 1213);
  testBlockZoom(bedrock, 2650);
  await testBedrockWorker(bedrock);

  console.log("PASS: Java and Bedrock Cubiomes WASM generation and structure markers.");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
