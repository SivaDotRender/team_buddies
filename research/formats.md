# Team Buddies (PSX) file formats

## Scope

This document summarises the reverse-engineered archive, level, model, texture, animation and audio formats used by *Team Buddies* (PlayStation, Europe `SCES-02986`; references also apply to USA `SLUS-00869` where noted). It is based on documentation and parsers in the public `mattiadelfranco/teambuddies-level-editor` repository and the `mattiadelfranco/team-buddies-revival-pc` (a.k.a. Team Buddies Online) native port.

**Important:** All offsets are byte offsets, and multi-byte values are **little-endian** unless noted otherwise. "8.8" means signed 16-bit fixed-point with 8 integer bits and 8 fractional bits.

**Source paths cited:**
- `/tmp/teambuddies-level-editor/docs/FORMATS.md`
- `/tmp/teambuddies-level-editor/tools/tb_lod.py`
- `/tmp/teambuddies-level-editor/tools/tb_pld.py`
- `/tmp/teambuddies-level-editor/tools/tb_level.py`
- `/tmp/teambuddies-level-editor/tools/tb_extract.py`
- `/tmp/teambuddies-level-editor/docs/TBMAP_FORMAT.md`
- `/tmp/team-buddies-revival-pc/runtime/cdrom.cpp`
- `/tmp/team-buddies-revival-pc/runtime/spu.cpp`
- `/tmp/team-buddies-revival-pc/runtime/mp3.cpp`

No original game assets were copied for this research.

---

## 1. Master archive — `BUDDIES.DAT`

| Field | Offset | Size | Meaning |
|---|---|---|---|
| Magic | 0 | 2 | `"BD"` |
| Entry count | 2 | 2 u16 | 1269 on the European disc |
| Unknown | 4 | 4 u32 | `0` or other constant |
| Table | 8 | count × 8 | `{size u32, start_sector u32}` per entry |

Sectors are **2048 bytes**. An entry's data starts at `start_sector * 2048`.

**Quirk:** For large entries (especially level BINDs) the `size` table column is **shifted by one row**: the real size is recovered from the BIND header, and repacking must write `size[next] = new_extent + 4`. This is implemented in `tools/tb_rebuild.py`.

**Key entries (European disc):**
- 512–556: ~45 levels (BIND containers).
- 818+: mission briefing text.
- 953: config bundle (TOYS.BIN, WEAPONS.BIN, VEHICLES.BIN, crate recipes, etc.).
- 958: unit definition BIND (`ST*.BIN`, 62 files).
- 1263/1264: localised UI text.

**Confidence:** High (documented + parser in `tools/tb_extract.py`; round-trip repack verified in docs).

### Open questions
- What do entries 0–511 and 557–817 contain? Many are likely models, textures, sounds and movies, but they are not fully catalogued.
- Is the USA disc layout byte-identical except for disc/region offsets? The PC port reports different level block numbers (entry 213 USA vs 513 Europe).

---

## 2. Nested container — `BIND`

Used for levels, config bundles and grouped assets.

| Field | Offset | Size | Meaning |
|---|---|---|---|
| Magic | 0 | 4 | `"BIND"` |
| File count | 4 | 4 u32 | `n` |
| Directory | 8 | `n × 40` | `{name[32], offset u32, size u32}` per file |
| Files | ... | ... | Each file's data |

- `name`: zero-terminated DOS-style path, upper case in repacked levels.
- `offset`: absolute from start of BIND.
- Between consecutive files: **4-byte alignment + 4-byte gap**.

**Confidence:** High (parser in `tools/tb_extract.py`, `tools/tb_level.py::bind_write`; round-trip byte-identical).

---

## 3. Level files

Each level entry (512–556 on the European disc) is a BIND containing 7 files:

| # | File | Purpose |
|---|---|---|
| 0 | `<NAME>.TIM` | Ground texture atlas (PSX TIM, 4bpp, 1024×256) |
| 1 | `TIM.BND` | Additional textures (units, objects) |
| 2 | `MDL.BND` | 3D models (`.LOD` files) |
| 3 | `<NAME>.PLD` | Placement data: spawns, bases, crate zones, AI paths, units |
| 4 | `<NAME>.PND` | Terrain + object instances |
| 5 | `<NAME>.CL2` | Collision data |
| 6 | `<NAME>.PTH` | AI walkability grid (fixed 16416 bytes) |

**Confidence:** High (documented in `FORMATS.md`; parsed by `tb_level.py`).

---

## 4. `PLD` — placement data

Header:

| Field | Offset | Size | Meaning |
|---|---|---|---|
| Unknown A | 0 | 4 u32 | Six distinct values seen across levels (744–2040) |
| Unknown B | 4 | 4 s32 | Per-level value, different in every level |
| Section offsets | 8 | 17 × 4 | Offsets relative to byte 8 for sections 0–16 |

### Sections

| # | Arg | Content | Record shape | Typical use |
|---|---|---|---|---|
| s0 | 0x00 | Team spawns + capture pads | `{x,z,w,h}` 8B | Bases |
| s1 | 0x04 | Finale camera spots | `{x, -, z, -}` 8B | End-of-battle |
| s2 | 0x08 | Hidden weapon crates / items at start | `{s16 x, s16 pad, s16 z, s16 which}` 8B | Pre-placed vehicles/weapons |
| s3 | 0x0c | Crate zones (where crates fall) | `u32 n + per zone m × u16 half-tile indices` | Crate spawning |
| s4 | 0x10 | "That's Rubbish" litter | `{x,z}` 8B | Story mission 1 |
| s5 | 0x14 | **Unused** | — | — |
| s6 | 0x18 | Placed units | `u16 n + u16 highest_side+1` then `{type, side\|route, x, z}` 8B | Story/Capture units |
| s7 | 0x1c | Obstacle outlines / waypoints | per outline `u32 m + m×12B` | AI pathfinding boundaries |
| s8 | 0x20 | **Unused** | — | — |
| s9 | 0x24 | **Unused** | — | — |
| s10 | 0x28 | Teleport zones | `{dest, flags, x0, z0, x1, z1}` 12B | Launch pads/tunnels |
| s11 | 0x2c | **Unused** | — | — |
| s12 | 0x30 | Timed power-up drop points | `{x,z}` 4B | What `LEVELS.BIN` timers drop |
| s13 | 0x34 | Special parachuted crate | `u16` half-tile index | Unused in shipped levels |
| s14 | 0x38 | Computer forward posts | `{x,z}` 8B | AI waiting points |
| s15 | 0x3c | Computer home posts | `{x,z}` 8B | AI defend points |
| s16 | 0x40 | Unit routes | `u32 open + u32 m + m×12B` | Patrol routes for s6 |

Coordinates:
- **PLD s0 / s6 / s3 / s10 / s14 / s15:** centre-relative 8.8 fixed-point. `tile = 32 + value_8.8 / 512`.
- **s0 / s6 raw values are world units** relative to map centre; 512 units per tile.
- The in-game camera/viewer mirrors the data on Y.

**Confidence:** High for sections found in all 45 levels; section identities were recovered by scanning engine calls to the PLD accessor and cross-checking record shapes.

### Crate zones (s3) and `LEVELS.BIN`

Crate drop behaviour is governed by rows in `LEVELS.BIN` (per zone): `[init0, init1, start0, start1, end0, end1, rate0, rate1, max0, max1]`.

- Stream 0 = red (normal) crate; stream 1 = blue (mega) crate.
- A single blue crate in a stack turns the whole pile blue and builds the "mega" recipe column.
- Timings are game ticks (25/sec Europe, 30/sec USA). Rate is `rate + 1` ticks.
- Drop rate slows by 1/5 when fewer than 5 crates remain.
- Default row for zones without one: both streams start immediately, rate 60, max 5, no end.

**Confidence:** High (documented from European disc code and observed in battles).

### Hidden weapon crates (s2)

`which` (0–9) selects from an 18-slot resource table:
- `which = 0/1`: per-mission toys from `LEVELS.BIN` `+0x7c/+0x7e`.
- `which = 2/3/4`: recipe R1/R2/R4 normal.
- `which = 5/6/7`: recipe R1/R2/R4 mega.
- `which = 8/9`: recipe R6 normal/mega.

In campaign maps this gives a level-specific weapon; in multiplayer maps it pulls from crate recipes.

**Confidence:** High (verified by live memory watchpoints in docs).

---

## 5. `PND` — terrain and object instances

Header:

| Field | Offset | Size | Meaning |
|---|---|---|---|
| Magic | 0 | 4 | `"PSM0"` |
| n_models | 4 | 2 u16 | Number of model names |
| n_instances | 6 | 2 u16 | Number of object instances |
| unk7 | 8 | 1 byte | Usually `65` |
| unk8 | 9 | 1 byte | Usually `65` |
| Model names | 12 | `n_models × 32` | Null-padded names |
| Instances | ... | `n_instances × 20` | See below |
| Extra list | ... | `2 + extra_cnt × 20` | Static objects / vehicles / turrets |
| Heightmap | ... | `65 × 65 × 2` | s16 per vertex, row = z, col = x |
| Intermediate section | ... | multiple of 20 bytes | Secondary instance list (not fully parsed by editor) |
| Tiles | ... | `64 × 64 × 28` | Textured tile records |
| Animation queue | ... | variable | Animated texture records |

### Object instances (20 bytes)

| Offset | Size | Field |
|---|---|---|
| 0 | 4 u32 | model index into name list |
| 4 | 2 s16 | x (world 0–512) |
| 6 | 2 s16 | altitude |
| 8 | 2 s16 | z (world 0–512) |
| 10 | 2 s16 | STATICS.BIN record (life / drops) |
| 12 | 4 s32 | rotation field 1 |
| 16 | 4 s32 | rotation field 2 |

World conversion: `wx = 64*x - 0x4000`, `wy = -64*alt`, `wz = 0x4000 - 64*z`. Therefore `tile = (x/8, 64 - z/8)` — z is mirrored. World Y points down.

### Static-objects extra list (20 bytes: 10 × u16)

| Offset | Field |
|---|---|
| 0,1 | unused (0) |
| 2 | x (world) |
| 3 | altitude (usually 16) |
| 4 | z (world), z mirrored vs tile grid |
| 5 | type → indexes STATICS.BIN; first drop selects vehicle |
| 6 | 0 |
| 7 | rotation |
| 8 | **team** in patched engine / PC port; unused in vanilla |
| 9 | PC-port vehicle flag (`0x100 + n` = vehicle n) |

### Heightmap

- 65×65 grid of s16 heights.
- Runtime scale: `h_world = -64 * h_file` → `h_file/8` tiles, positive up.
- Vertex sampling uses bilinear interpolation; tile flag bits 1–2 pick which diagonal.

### Tiles (64×64 × 28 bytes)

Each tile:
- `u16 atlas U` (0–1023)
- `u8 atlas V`
- `4 × s8` corner deltas = 8 orientations
- `u8 clut`
- `16 bytes` vertex colours (RGBA×4), usually `80 80 80 00`
- `u32 flag` (3 when |NW−SE| diagonal is steeper than |NE−SW|, else 0)

**UV caveat:** The base corner is the **south** vertex; the sampled cell must be flipped vertically or sprites render mirrored.

### Surface / PTH ground types

After tiles is a 128×128 byte surface map (16 KB), then the animation queue. PTH low nibble matches surface type:

| Type | Ground | Effect on movement |
|---|---|---|
| 0 | plain | 2.0 tiles / 10 ticks |
| 1 | ice | slide |
| 2 | snow/sand | 1.4 tiles / 10 ticks |
| 3 | water | walks normally; extinguishes fire |
| 4 | lava | burns: death in ~8 s |
| 5 | mud | 0.96 tiles / 10 ticks |
| 6 | — | very little grip; unused |
| 7 | poison | as lava |
| 8 | — | similar to plain; few cells |

### Animation queue

At `tiles_start + 131072`:
- `s16 n_tex` + `n_tex × 12-byte` animated-texture records
- `u16 n_desc` + `n_desc × 16-byte` descriptors whose first field is a tile index (`z*64 + x`)

Pad arrow animations are descriptors over the pad's centre tiles.

**Confidence:** High for documented structure and transforms; medium for the "intermediate" instance section and some animation-queue interpretation.

---

## 6. Models — `.LOD` (inside `MDL.BND`)

Parsed by `tools/tb_lod.py`.

| Level | Format |
|---|---|
| File | `name[32]`, `u32 (0x80000000 \| n_lod)`, n_lod blocks |
| LOD block | `u32 0x28`, `u16 959` version, `u16 n_parts`, `name[32]`, parts |
| Part | `u32 0x48`, `header[72]`, `geometry[gsz]` |

Header fields:
- `u32` at +0: `0x7fc0` (scale?)
- `u32` at +4: unknown
- `u32` RGB base colour at +8
- bbox min/max as 2×(3×s16 + pad)
- `tex_name[8]` ("no_tex!" = untextured)
- `bound_name[28]`
- `u32 0`, `u32 gsz`

### Geometry stream

A stream of `u32` tags `[u16 code][u16 aux]`, terminated by `0x00000000`.

`code` splits into three 6/5/5-bit fields (`f0`, `f1`, `f2`).

- **aux bit15 = 0:** vertex-load tag. 36 bytes follow = 3 vertices + 3 normals, stored into slots `f2, f1, f0` in that order. Layout is scrambled; see `tb_lod.py::_parse_geo` for exact byte order.
- **aux bit15 = 1:** primitive. `v0=f0`, `v2=f1`, `v3=f2`; `v1 = ((aux&0xff)>>2)-1`. If `v1 < 0`, triangle `(v0,v2,v3)`; else quad `(v0,v1,v2,v3)` in **perimeter order** (triangulate as fan `(v0,v1,v2)+(v0,v2,v3)`).
- **aux bit14 = 1:** 8 bytes of UVs follow (4 pairs in vertex order).

Coordinate frame: `a` = vertical (positive up), `b`/`c` horizontal; 1 tile = 512 model units. `tex_name` references a TIM in the level's `TIM.BND` (case-insensitive, `.TIM` appended).

### Part transforms

`.LOD` parts are positioned/oriented by `w0`/`w1` fields (per-part header):
- Rotations: bytes 2,1,0 of `w0` are X/Y/Z angles in 1/256 of a turn; negated by engine.
- Translation: packed 13-bit signed fields (x from `w0` bits 24–30 + `w1` bits 26–31, y from `w1` bits 13–25, z from `w1` bits 0–12).

**Open:** The editor still previews models statically because applying the bone transform directly scatters vertices; a bind-pose delta has not been identified.

**Confidence:** High for documented LOD structure and draw stream; medium for the bind-pose question.

---

## 7. Textures — PSX `TIM`

Level atlas (`<NAME>.TIM`) and model textures use the standard PlayStation TIM format. The level editor/parser handles 4bpp and 8bpp TIM with CLUT.

Header:
- Magic `0x10` (4 bytes)
- Type flags (4 bytes): low bits = BPP (0=4bpp, 1=8bpp), bit 3 = has CLUT, bit 4-7 = other flags
- Optional CLUT block: `{len, ?, ?, cw, ch}` followed by `cw × ch × 2` bytes of 15-bit RGB colours
- Pixel block: `{len, ?, ?, iw, ih}` followed by pixel data

For 4bpp: each byte packs two indices; CLUT row = colour lookup. Colour `0` (full black) is transparent.

The level atlas is `1024 × 256` 4bpp = `64 × 64`-pixel cells arranged as a 16×4 grid. A tile picks a cell corner `(U,V)` and a CLUT row.

**Confidence:** High (standard format, fully parsed in `tb_lod.py::tim_to_rgba` and `tb_level.py::atlas`).

### Texture replacements in PC port

The native port can replace any 64×64 texel square with a PNG named `<16-hex-hash>.png` in `textures/` or inside a `.tbmap`. Hash is computed from the RGBA8 colours after CLUT, with 6 texels of border. This affects rendering only, not simulation.

**Confidence:** High (documented in `docs/CUSTOM_LEVELS.md`; implementation in `runtime/ai_upscale.cpp`).

---

## 8. Skeletal animation — `PAD0`

Every animated global model (buddies, animals, weapons) has a `.LOD` paired with a `AGENTn.PAD` / `WEAP_n.PAD` file.

| Offset | Size | Field |
|---|---|---|
| 0 | 4 | `"PAD0"` |
| 4 | 2 u16 | n_frames |
| 6 | 2 u16 | n_bones (= LOD part count) |
| 8 | variable | Per bone: `name[32]` + `n_frames × 8-byte` frames |

### Frame record (8 bytes)

| Field | Encoding |
|---|---|
| rot_x | `((w0 >> 16) & 0xff) << 4` PSX angle units |
| rot_y | `((w0 >> 8) & 0xff) << 4` |
| rot_z | `(w0 & 0xff) << 4` |
| tx | 14-bit signed packed from `w0`/`w1` |
| ty | 13-bit signed from `w1` |
| tz | 13-bit signed from `w1` |

The engine negates angles before building matrices. The animation table itself is `R_ANIMATIONS.BIN` (member 5 of the 0955 BIND).

**Open:** Applying `R·v+T` per part scatters vertices because `.LOD` vertices are already in rest pose; the exact bind-pose-delta relationship is still unknown.

**Confidence:** High for frame-record unpacking; medium for correct posing.

---

## 9. Configuration tables (`BUDDIES.DAT` entry 953)

Entry 953 is a BIND containing:

1. `TOYS.BIN` (180 × 12-byte records): class, index-in-class, field2.
2. `POWERUP.BIN`, `PROJECTILES.BIN`, `WEAPONS.BIN`, `VEHICLES.BIN`, `ACTION.BIN`, `PERCEPT.BIN`, `ATTITUDE.BIN`, `BUDDIES.BIN`, `STATICS.BIN`.
3. 41 `N_CRATECONTENTS.BIN` files: `u32 6` + six `u16` pairs (normal_toy, mega_toy) in 180-toy space.
4. 25 `N_BT_*.BIN` label files for battle-select crate sets.

### Unit catalog (`BUDDIES.DAT` entry 958)

62 `ST*.BIN` files in order, one per s6 type. Confirmed examples: 15=`STLION`, 22=`STPIG`, 32=`STSHEEP`.

### Static objects (`STATICS.BIN`)

64-byte records, 188 entries. Fields include name, flags, life, drops. The first drop of a record used in the PND extra list determines vehicle/turret type. Flags: `0x20` invulnerable, `0x80` base.

### Crate recipes

Per-mission (campaign) or per-battle-select set (`BT_*_AREA.BIN`). Each file begins with `u32 6` followed by 6 `u16` pairs `(normal, mega)` in the 180-toy space. The six pairs correspond to the six crate pile shapes:

1. 1 crate
2. 2 side-by-side
3. 2 stacked
4. 4 flat
5. 4 wall (2×2)
6. 8 cube

A pile with at least one blue (mega) crate builds the second toy of the pair.

With 3×3 pads (PC-port extension), six additional larger piles are defined.

**Confidence:** High for structure; high for 6-shape recipe mapping; medium for exact toy-class behaviour of every recipe.

---

## 10. Mission scripts

Battle rules live in `BUDDIES.DAT` entry 558 + slot (`0x22f + slot`, 54 slots). A `.tbmap` can include custom scripts as `rules/<type>.bin`.

Header (`0x38` bytes):
- `+0x10`: 12 × s16 counts of record types 1–12
- `+0x28`: s16 records
- `+0x2a`: s16 start actions
- `+0x2c`: s32 time limit in ms (-1000 = none)
- `+0x30`: s16 on-screen sensor (-1 none)
- `+0x32`: s16 out-of-how-many
- `+0x34`: s32 0 = timed power-ups off

Record types:

| Type | Content |
|---|---|
| 1 | Rule (start/stop crates, spawn units, objects, animations, points, etc.) |
| 2 | Unit health setting |
| 3 | Sensor |
| 4 | Condition / action |
| 5 | Win ending |
| 6 | Lose ending |
| 7 | Starting craters |
| 8 | Alliances |
| 9 | Turned prop |
| 10 | Ground animation |
| 11 | Object colour and health at start |
| 12 | Smoke line |
| 13 | Bonus goal |
| 14 | Most points win |
| 15 | Fewest points lose |

Sensors measure units, zones, clocks, health, goals, items, etc.; conditions compare them; rules/endings act when all conditions hold. The format is read/written by `tools/tb_mission.py`.

**Confidence:** High for record types and loader addresses; medium for every sensor mode and opcode semantic (some are marked *open* in docs).

---

## 11. Audio formats

### In-game SPU audio

The PSX SPU plays:
- **Sound effects** stored as SPU ADPCM blocks (16 bytes/block, 28 samples).
- **Music** streamed from `TEAMBUDG.XA` as **XA-ADPCM** ( stereo or mono, 37.8 kHz).

SPU ADPCM block layout (per `runtime/spu.cpp`):
- Byte 0: shift `(b[0] & 0x0F)`, filter `(b[0] >> 4) & 7`
- Byte 1: flags (loop end, loop repeat, start)
- Bytes 2–15: 28 nibbles

XA-ADPCM (`runtime/cdrom.cpp`):
- Interleaved stereo channels 0–7 in `TEAMBUDG.XA`.
- 18 * (8 or 4) * 28 samples per sector depending on mode (8-bit stereo/4-bit mono).
- Decoded with per-channel filter history.

### Custom-level music (PC port extension)

A `.tbmap` package may contain `music.mp3`. The port decodes it with `dr_mp3` (public domain/MIT-0, `third_party/dr_libs`) and plays it in place of the requested XA channel.

**Confidence:** High for ADPCM/XA structures (directly from SPU/CDROM implementation); high for MP3 custom-music support.

### Open questions

- Are sound effects stored inside `BUDDIES.DAT` or other disc files? Exact file names and offsets are not documented here.
- What are the exact XA channel-to-music-track mappings for each map?
- Is there voice-data (speech) in a separate `XA` or `STR` stream? Not documented.

---

## 12. Custom level package — `.tbmap`

A `.tbmap` is a zip archive with a defined manifest and the 7 level files (or a single `level.bind`). Used by the PC port and exported by the level editor.

### `manifest.json`

| Key | Required | Meaning |
|---|---|---|
| `format` | yes | 1 or 2 |
| `id` | yes | Package identity (a-z, 0-9, `.`, `-`, `_`; ≤64 chars) |
| `base` | yes | BATTLE SELECT map index (0–45) this replaces |
| `name`, `author`, `description` | no | Display metadata |
| `modes` | no | Subset of `deathmatch`, `bombball`, `domination`, `capture` |
| `battles` | no (fmt2) | Per-battle rules and player counts |
| `starts` | no | `"fixed"` or shuffled |
| `music` | no | XA channel index 0–7 |
| `crates` | no | 6 or 12 `[normal, mega]` toy pairs |
| `pad_size` | no | 3 for 3×3 pads |
| `zones`, `powerups`, `hidden` | no | Crate-zone rows, timer settings, hidden items |

### Archive contents

- `level.bind` **or** `level/` with the 7 files: `<NAME>.TIM`, `TIM.BND`, `MDL.BND`, `<NAME>.PLD`, `<NAME>.PND`, `<NAME>.CL2`, `<NAME>.PTH`.
- `textures/<hash>.png` — optional texture replacements.
- `rules/<type>.bin` — optional mission scripts (fmt2).
- `units/ST<NAME>.BIN` — optional unit-stats overrides (fmt2).
- `loading.png` — optional loading picture.
- `music.mp3` — optional custom music.

Limits: ≤32 MB archive; level ≤8 MB; textures ≤2048×2048 each, ≤16 million total pixels.

**Confidence:** High (documented in `docs/TBMAP_FORMAT.md` and implemented in PC port).

---

## 13. Coordinate frames summary

| Data | Frame conversion | Source |
|---|---|---|
| PLD s0/s6/s3/s10 | `tile = 32 + raw_s16 / 512` | `docs/FORMATS.md` |
| PND instances | `tile = (x/8, 64 - z/8)` | engine decompilation + `tb_level.py` |
| PND extra list | `tile = (x/8, 64 - z/8)`; `wx = 64*x - 0x4000`, `wz = 0x4000 - 64*z` | `docs/FORMATS.md` |
| Heightmap | `h_world = -64 * h_file` (positive up) | `docs/FORMATS.md` |
| .LOD model | 512 units = 1 tile; a=vertical, b/c=horizontal | `docs/FORMATS.md` |
| Camera view | Y-mirrored vs raw data | `docs/FORMATS.md` |

**Confidence:** High; conversions are cross-checked in data (e.g., instance altitude equals terrain height).

---

## 14. Known engine limits (relevant for remake fidelity)

| Limit | Vanilla value | Patched/port value | Source |
|---|---|---|---|
| Preload entries | 20 | 64 (patch E) | `docs/FORMATS.md` |
| Buddy/human/mech pool | 9 | 24 (patch G) | `docs/FORMATS.md` |
| Vehicle/big-object pool | 16 | 16 (no change) | `docs/FORMATS.md` |
| Animal pool | 8 | 8 | `docs/FORMATS.md` |
| Roster members per team | 6 | 6 | `docs/FORMATS.md` |
| Spawn points per unit type | 8 | 8+ extras spawn without respawn slot | `docs/FORMATS.md` |
| Vehicles per battle | 8 | same | `docs/FORMATS.md` |
| Units in PND extra list (PC port) | 24 humans/mechs | | `docs/CUSTOM_LEVELS.md` |
| Level grid | 64×64 tiles | same | `docs/TBMAP_FORMAT.md` |

These are original-engine limits and need not constrain a remake, but they explain vanilla map design.

---

## 15. Gaps and unresolved questions

1. **CL2 collision format** — not documented in `FORMATS.md`; exact structure of collision lines and solid shapes is unknown.
2. **PTH AI grid** — 16416 bytes, 128×128 half-tiles; exact bit usage beyond blocked flag is not fully parsed.
3. **Intermediate PND instance section** — exists between heightmap and tiles; purpose and layout not documented.
4. **Sound effect catalog** — where individual SFX samples live and how they are named/addressed is not covered.
5. **Movie / STR format** — FMV handling is not documented.
6. **Full 180-toy semantics** — we know IDs map to classes, but precise weapon/vehicle stats require reading `WEAPONS.BIN`/`VEHICLES.BIN` in detail.
7. **Mission script opcodes** — some sensor modes and action types are listed but not all semantics are verified in play.
8. **Bind-pose for PAD0 animation** — exact method to compose animated transforms with `.LOD` rest pose is still open.

---

*Last updated after local inspection of repositories cloned to `/tmp/teambuddies-level-editor` and `/tmp/team-buddies-revival-pc`.*
