"use strict";

const engines = new Map();

async function loadEngine(edition) {
  if (engines.has(edition)) return engines.get(edition);
  if (edition === "java") {
    importScripts("runtime/cubiomes-java.js");
    engines.set(
      edition,
      await createCubiomesJava({
        locateFile: (file) => new URL(`runtime/${file}`, self.location.href).href,
      }),
    );
  } else if (edition === "bedrock") {
    importScripts("runtime/cubiomes-bedrock.js");
    engines.set(
      edition,
      await createCubiomesBedrock({
        locateFile: (file) => new URL(`runtime/${file}`, self.location.href).href,
      }),
    );
  } else {
    throw new Error("Unsupported edition");
  }
  const engine = engines.get(edition);
  if (engine._atlas_self_test() !== 1) throw new Error(`${edition} engine self-test failed`);
  return engine;
}

function splitSeed(seedText, edition, version) {
  let seed;
  try {
    if (!/^[+-]?\d+$/.test(seedText)) throw new Error();
    seed = BigInt(seedText);
  } catch {
    throw new Error("Seed must be a whole number");
  }
  if (edition === "bedrock" && version === 1180) {
    if (seed < -2147483648n || seed > 2147483647n) {
      throw new Error("Bedrock 1.18.0 requires a seed between −2,147,483,648 and 2,147,483,647");
    }
    return [Number(BigInt.asUintN(32, seed)), seed < 0n ? -1 : 0];
  }
  if (seed < -9223372036854775808n || seed > 9223372036854775807n) {
    throw new Error("Seed must fit a signed 64-bit number");
  }
  const unsigned = BigInt.asUintN(64, seed);
  return [Number(unsigned & 0xffffffffn), Number(BigInt.asIntN(32, unsigned >> 32n))];
}

function generate(engine, config) {
  const [seedLow, seedHigh] = splitSeed(config.seed, config.edition, config.version);
  const width = Math.max(96, Math.min(512, Math.trunc(config.width)));
  const height = Math.max(96, Math.min(512, Math.trunc(config.height)));
  const scale = [1, 4, 16, 64].includes(config.scale) ? config.scale : 16;
  const cellX = Math.floor(config.centerX / scale - width / 2);
  const cellZ = Math.floor(config.centerZ / scale - height / 2);
  const biomePointer = engine._atlas_alloc(width * height * 4);
  if (!biomePointer) throw new Error("Could not allocate biome map memory");

  let biomeIds;
  try {
    const result = engine._atlas_generate_biomes(
      config.version,
      config.dimension,
      seedLow,
      seedHigh,
      cellX,
      cellZ,
      scale,
      config.y,
      width,
      height,
      biomePointer,
    );
    if (result !== 0) throw new Error("This version, dimension, height or zoom is not supported by the selected engine");
    biomeIds = new Int16Array(width * height);
    const source = new Int32Array(engine.HEAP32.buffer, biomePointer, width * height);
    for (let index = 0; index < source.length; index += 1) biomeIds[index] = source[index];
  } finally {
    engine._atlas_free(biomePointer);
  }

  const minX = cellX * scale;
  const minZ = cellZ * scale;
  const maxX = (cellX + width) * scale - 1;
  const maxZ = (cellZ + height) * scale - 1;
  const markers = [];
  let markersLimited = false;
  const markerPointer = engine._atlas_alloc(256 * 2 * 4);
  if (!markerPointer) throw new Error("Could not allocate structure marker memory");
  try {
    for (const structureId of config.structures.slice(0, 18)) {
      const count = engine._atlas_find_structures(
        config.version,
        config.dimension,
        seedLow,
        seedHigh,
        structureId,
        minX,
        minZ,
        maxX,
        maxZ,
        256,
        markerPointer,
      );
      if (count < 0) continue;
      if (count === 256) markersLimited = true;
      const positions = new Int32Array(engine.HEAP32.buffer, markerPointer, count * 2);
      for (let index = 0; index < count; index += 1) {
        markers.push({ type: structureId, x: positions[index * 2], z: positions[index * 2 + 1] });
      }
    }
  } finally {
    engine._atlas_free(markerPointer);
  }

  return {
    width,
    height,
    scale,
    x: minX,
    z: minZ,
    biomeIds,
    markers,
    markersLimited,
  };
}

self.onmessage = async (event) => {
  const { id, config } = event.data;
  try {
    const engine = await loadEngine(config.edition);
    const result = generate(engine, config);
    self.postMessage({ id, ok: true, result }, [result.biomeIds.buffer]);
  } catch (error) {
    self.postMessage({ id, ok: false, error: error?.message || String(error) });
  }
};

