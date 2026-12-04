"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");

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

  console.log("PASS: Java and Bedrock Cubiomes WASM generation and structure markers.");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
