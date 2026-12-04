#include <emscripten/emscripten.h>
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "generator.h"
#include "finders.h"

enum AtlasStructure
{
    ATLAS_VILLAGE = 1,
    ATLAS_OUTPOST,
    ATLAS_RUINED_PORTAL,
    ATLAS_DESERT_PYRAMID,
    ATLAS_JUNGLE_TEMPLE,
    ATLAS_SWAMP_HUT,
    ATLAS_IGLOO,
    ATLAS_OCEAN_RUIN,
    ATLAS_SHIPWRECK,
    ATLAS_MONUMENT,
    ATLAS_MANSION,
    ATLAS_ANCIENT_CITY,
    ATLAS_TREASURE,
    ATLAS_FORTRESS,
    ATLAS_BASTION,
    ATLAS_END_CITY,
    ATLAS_TRAIL_RUINS,
    ATLAS_TRIAL_CHAMBERS,
};

static int resolve_version(int key)
{
#ifdef ATLAS_BEDROCK
    switch (key)
    {
    case 1180: return MC_1_18;
    case 1190: return MC_1_19;
    case 1200: return MC_1_20;
    case 1210: return MC_1_21;
    case 12150: return MC_1_21_50;
    case 12160: return MC_1_21_60;
    case 2620: return MC_26_20;
    case 2630: return MC_26_30;
    case 2640: return MC_26_40;
    case 2650: return MC_26_50;
    default: return MC_UNDEF;
    }
#else
    switch (key)
    {
    case 1182: return MC_1_18;
    case 1192: return MC_1_19_2;
    case 1194: return MC_1_19;
    case 1206: return MC_1_20;
    case 1211: return MC_1_21_1;
    case 1213: return MC_1_21_3;
    default: return MC_UNDEF;
    }
#endif
}

static uint64_t resolve_seed(uint32_t low, int32_t high)
{
    return ((uint64_t)(uint32_t)high << 32) | low;
}

static int resolve_structure(int public_id, int dim)
{
    switch (public_id)
    {
    case ATLAS_VILLAGE: return Village;
    case ATLAS_OUTPOST: return Outpost;
    case ATLAS_RUINED_PORTAL: return dim == DIM_NETHER ? Ruined_Portal_N : Ruined_Portal;
    case ATLAS_DESERT_PYRAMID: return Desert_Pyramid;
    case ATLAS_JUNGLE_TEMPLE: return Jungle_Temple;
    case ATLAS_SWAMP_HUT: return Swamp_Hut;
    case ATLAS_IGLOO: return Igloo;
    case ATLAS_OCEAN_RUIN: return Ocean_Ruin;
    case ATLAS_SHIPWRECK: return Shipwreck;
    case ATLAS_MONUMENT: return Monument;
    case ATLAS_MANSION: return Mansion;
    case ATLAS_ANCIENT_CITY: return Ancient_City;
    case ATLAS_TREASURE: return Treasure;
    case ATLAS_FORTRESS: return Fortress;
    case ATLAS_BASTION: return Bastion;
    case ATLAS_END_CITY: return End_City;
    case ATLAS_TRAIL_RUINS: return Trail_Ruins;
    case ATLAS_TRIAL_CHAMBERS: return Trial_Chambers;
    default: return -1;
    }
}

EMSCRIPTEN_KEEPALIVE
void *atlas_alloc(int bytes)
{
    if (bytes <= 0 || bytes > 64 * 1024 * 1024)
        return NULL;
    return malloc((size_t)bytes);
}

EMSCRIPTEN_KEEPALIVE
void atlas_free(void *ptr)
{
    free(ptr);
}

EMSCRIPTEN_KEEPALIVE
int atlas_get_biome(int version_key, int dim, uint32_t seed_low,
    int32_t seed_high, int x, int y, int z)
{
    int mc = resolve_version(version_key);
    if (mc == MC_UNDEF || (dim != DIM_OVERWORLD && dim != DIM_NETHER && dim != DIM_END))
        return -1;

    Generator g;
    setupGenerator(&g, mc, 0);
    applySeed(&g, dim, resolve_seed(seed_low, seed_high));
    return getBiomeAt(&g, 1, x, y, z);
}

EMSCRIPTEN_KEEPALIVE
int atlas_generate_biomes(int version_key, int dim, uint32_t seed_low,
    int32_t seed_high, int cell_x, int cell_z, int scale, int y,
    int width, int height, int *output)
{
    int mc = resolve_version(version_key);
    if (mc == MC_UNDEF || !output || width <= 0 || height <= 0 ||
        width > 1024 || height > 1024 ||
        (scale != 1 && scale != 4 && scale != 16 && scale != 64) ||
        (dim != DIM_OVERWORLD && dim != DIM_NETHER && dim != DIM_END))
        return -1;

    Generator g;
    setupGenerator(&g, mc, 0);
    applySeed(&g, dim, resolve_seed(seed_low, seed_high));

    Range r;
    r.scale = scale;
    r.x = cell_x;
    r.z = cell_z;
    r.sx = width;
    r.sz = height;
    r.y = scale == 1 ? y : (int)floor(y / 4.0);
    r.sy = 1;
    // Cubiomes also uses its cache for intermediate samples at block zoom.
    int *cache = allocCache(&g, r);
    if (!cache)
        return -1;
    int err = genBiomes(&g, cache, r);
    if (!err)
        memcpy(output, cache, (size_t)width * height * sizeof(*output));
    free(cache);
    return err;
}

EMSCRIPTEN_KEEPALIVE
int atlas_find_structures(int version_key, int dim, uint32_t seed_low,
    int32_t seed_high, int public_id, int min_x, int min_z, int max_x,
    int max_z, int max_results, int *output)
{
    int mc = resolve_version(version_key);
    int structure = resolve_structure(public_id, dim);
    if (mc == MC_UNDEF || structure < 0 || !output || max_results <= 0 ||
        max_results > 4096 || min_x > max_x || min_z > max_z)
        return -1;

    StructureConfig config;
    if (!getStructureConfig(structure, mc, &config) || config.dim != dim || config.regionSize <= 0)
        return 0;

    uint64_t seed = resolve_seed(seed_low, seed_high);
    Generator g;
    setupGenerator(&g, mc, 0);
    applySeed(&g, dim, seed);

    SurfaceNoise surface;
    if (structure == End_City)
        initSurfaceNoise(&surface, DIM_END, seed);

    double region_blocks = config.regionSize * 16.0;
    int rx0 = (int)floor(min_x / region_blocks);
    int rz0 = (int)floor(min_z / region_blocks);
    int rx1 = (int)floor(max_x / region_blocks);
    int rz1 = (int)floor(max_z / region_blocks);
    int count = 0;

    for (int rz = rz0; rz <= rz1 && count < max_results; ++rz)
    {
        for (int rx = rx0; rx <= rx1 && count < max_results; ++rx)
        {
            Pos pos;
            if (!getStructurePos(structure, mc, seed, rx, rz, &pos))
                continue;
            if (pos.x < min_x || pos.x > max_x || pos.z < min_z || pos.z > max_z)
                continue;
            if (!isViableStructurePos(structure, &g, pos.x, pos.z, 0))
                continue;
            if (!isViableStructureTerrain(structure, &g, pos.x, pos.z))
                continue;
            if (structure == End_City && !isViableEndCityTerrain(&g, &surface, pos.x, pos.z))
                continue;
            output[count * 2] = pos.x;
            output[count * 2 + 1] = pos.z;
            ++count;
        }
    }
    return count;
}

EMSCRIPTEN_KEEPALIVE
int atlas_self_test(void)
{
#ifdef ATLAS_BEDROCK
    int mc = MC_1_21;
#else
    int mc = MC_1_18;
#endif
    Generator a, b;
    setupGenerator(&a, mc, 0);
    setupGenerator(&b, mc, 0);
    applySeed(&a, DIM_OVERWORLD, 262);
    applySeed(&b, DIM_OVERWORLD, 262);
    int one = getBiomeAt(&a, 1, 0, 63, 0);
    int two = getBiomeAt(&b, 1, 0, 63, 0);
    if (one < 0 || one != two)
        return 0;
#ifndef ATLAS_BEDROCK
    if (one != mushroom_fields)
        return 0;
#endif
    return 1;
}
