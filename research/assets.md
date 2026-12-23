# Team Buddies Asset Inventory and Conversion Pipeline

> **Scope:** Catalogue source asset families found in the PlayStation release of *Team Buddies* and design a deterministic, browser-compatible conversion pipeline for the web remake. This document focuses on *what* assets exist, *how* they are stored on the original medium, *what* they must become for the Three.js/Vite client, and *how* to verify each conversion step.
>
> **Audience:** `asset-pipeline` maintainers, `client-engineer`, `gameplay-engineer`, and `game-architect`.
>
> **Status:** Discovery draft, updated after `research/existing-projects.md` and `research/formats.md` became available.
>
> **Important:** Original asset data is **not** present in this repository. No disc image, ripped file, or copyrighted binary asset has been committed. This document only records format knowledge and pipeline design.

---

## 1. Research methodology and evidence

### 1.1 Sources consulted

| Source | What it provided | Confidence basis |
|--------|------------------|------------------|
| `AGENTS.md` / `README.md` / `SETUP.md` / `MODEL-ASSIGNMENTS.md` / `research/README.md` | Project boundaries, asset directory layout, research standards, pipeline ownership. | Primary project instructions. |
| Wikimedia REST API — `https://en.wikipedia.org/rest.php/v1/page/Team_Buddies` (revision 1357756412, 2026-06-04) | Verified release metadata, developer (Psygnosis Camden), platforms (PlayStation), modes (single-player / multiplayer), core crate/stacking mechanic, eight original worlds, weapon/vehicle/crate descriptions, and game-mode taxonomy. | Fetched directly via REST API. |
| `mattiadelfranco/teambuddies-level-editor` (MIT) | Primary format reference: `BUDDIES.DAT` master archive, `BIND` container, level/file layout (`TIM`, `TIM.BND`, `MDL.BND`, `PLD`, `PND`, `CL2`, `PTH`), `.LOD` model format, `PAD0` animation, PSX TIM texture handling, crate recipes, config tables, mission scripts, `.tbmap` custom level package. | Cloned to `/tmp/teambuddies-level-editor`; verified by reading `docs/FORMATS.md`, `docs/TBMAP_FORMAT.md`, and parser source files. |
| `mattiadelfranco/team-buddies-revival-pc` (GPL-3.0-or-later) | Native PC port source confirming XA-ADPCM music streams, SPU ADPCM SFX, engine-level structures, online/session flow, `.tbmap` custom-level integration. | Cloned to `/tmp/team-buddies-revival-pc`; verified by reading `runtime/cdrom.cpp`, `runtime/spu.cpp`, `runtime/mp3.cpp`, and documentation. |
| Attempted external lookups | DuckDuckGo, GitHub API (rate-limited), TCRF.net, MobyGames blocked by bot challenges during this pass. | N/A — recorded as failed attempts. |

### 1.2 Key confirmed facts

- **Disc ID:** Europe `SCES-02986`; USA `SLUS-00869`.
- **Master archive:** `BUDDIES.DAT` on the disc root, magic `"BD"`, entry table of `{size, start_sector}`.
- **Container:** `BIND` magic, directory of `name[32], offset u32, size u32`.
- **Levels:** Each level is a `BIND` containing exactly seven files: `<NAME>.TIM`, `TIM.BND`, `MDL.BND`, `<NAME>.PLD`, `<NAME>.PND`, `<NAME>.CL2`, `<NAME>.PTH`.
- **Models:** Custom `.LOD` format inside `MDL.BND`; paired with `PAD0` animation files. **Not** standard TMD.
- **Textures:** Standard PSX TIM, usually 4bpp with CLUT. Level atlas is `1024×256`; model textures live in `TIM.BND`.
- **Audio:** SPU ADPCM blocks for SFX; XA-ADPCM streamed from `TEAMBUDG.XA` for music.
- **Config tables:** `BUDDIES.DAT` entry 953 is a `BIND` with `TOYS.BIN`, `WEAPONS.BIN`, `VEHICLES.BIN`, `ACTION.BIN`, `PERCEPT.BIN`, `ATTITUDE.BIN`, `BUDDIES.BIN`, `STATICS.BIN`, and crate-recipe files.

### 1.3 What is verified vs. inferred

- **Verified from level-editor documentation:** The exact `BUDDIES.DAT`, `BIND`, level file composition, `.LOD` structure, `PAD0` frame records, TIM layout, PLD/PND data, crate recipe structure, and config bundle contents.
- **Verified from PC port source:** XA-ADPCM music streaming, SPU ADPCM block layout, custom-level `.tbmap` zip packaging.
- **Inferred / still open:** Exact CL2 collision format, full PTH AI-hint semantics, exact bind-pose composition for `PAD0` animations, SFX catalog location, STR/FMV if any, full mission-script opcodes. See `research/open-questions.md` and §8.

### 1.4 Confidence ratings

- **High:** Source archive/level/texture/config formats from the MIT level editor.
- **High:** Audio stream formats from the GPL PC-port source.
- **Medium:** Exact `.LOD` → world-space bind pose and `PAD0` composition; some mission-script semantics.
- **Low:** CL2 full structure; SFX sample catalog; original FMV.

---

## 2. Asset families

The table below lists each asset family, the confirmed source format, existing extraction/conversion tooling, the target format for the web remake, known limitations, and how to verify correctness.

> All rows are marked with a confidence rating: **High** / **Medium** / **Low**.

---

### 2.1 Master archive and containers

| Field | Value |
|-------|-------|
| **Asset family** | Source disc archive and containers |
| **Source format** | `BUDDIES.DAT` on the disc root; entries point to `BIND` containers. |
| **Confidence** | High |
| **Observed content** | Levels (entries ~512–556 EU), config bundle (entry 953), unit catalog (entry 958), mission scripts (entry 558+slot), localised text, models/textures/sounds (entries 0–511 and 557–817, not fully catalogued). |
| **Existing extraction method** | `mattiadelfranco/teambuddies-level-editor` `tools/tb_extract.py` parses `BUDDIES.DAT`; `tools/tb_level.py`, `tools/tb_repack.py`, `tools/tb_rebuild.py` handle `BIND` extract/repack and ISO rebuild. |
| **Conversion target** | A deterministic extraction log that describes every entry and its SHA-1; raw extracted files remain in `assets/source/`. No converted browser asset is produced from the archive itself. |
| **Known limitations** | - `BUDDIES.DAT` uses 2048-byte sectors; entries may be shifted by one row for large BINDs; repacking must update `size[next] = new_extent + 4`.<br>- USA and EU disc layouts differ; bind index numbers cannot be assumed identical across SKUs. |
| **Verification method** | Re-extract with `tb_extract.py`; compare entry table and file hashes byte-for-byte; verify BIND directory names match known level files. |

---

### 2.2 Textures, palettes, and materials

| Field | Value |
|-------|-------|
| **Asset family** | Textures, palettes, and material data |
| **Source format** | PlayStation TIM (`*.TIM`) — standard format, 4bpp/8bpp indexed with CLUT, or 16bpp/24bpp direct. Level atlas `<NAME>.TIM` is 4bpp `1024×256`; model textures are in `TIM.BND`. |
| **Confidence** | High |
| **Observed content** | Level ground atlas, model skins, weapon/vehicle decals, crate faces, base building skins, UI/HUD icons, font glyphs, possibly sky/background planes. |
| **Existing extraction method** | 1. `teambuddies-level-editor` `tools/tb_lod.py::tim_to_rgba` and `tools/tb_level.py::atlas` parse TIM and atlas layout.<br>2. **Noesis** exports TIM to PNG/TGA as a cross-check.<br>3. Custom parser using documented TIM header (`0x10` magic, type flags, CLUT block, pixel block). |
| **Conversion target** | **PNG/WebP** per texture; **KTX2** optional for compressed GPU delivery; JSON material sidecar. Preserve CLUT rows for team-colour variants. |
| **Pipeline tools** | Custom Python converter based on `tb_lod.py` TIM reader → PNG → `cwebp`/`toktx`. |
| **Known limitations** | - TIM stores pixels in PlayStation VRAM page order; conversion must unswizzle to linear image.<br>- 4bpp packs two indices per byte; CLUT row `0` (full black) is transparent.<br>- CLUTs often contain team-colour variants; the manifest must expose palette rows so the client can apply runtime tints.<br>- Semi-transparency modes from the original GPU do not map 1:1 to WebGL blend modes.<br>- Level atlas cells are `64×64` arranged 16×4; tile UVs reference corners; V flip is required because the base corner is the south vertex.<br>- The PC port can replace `64×64` squares by a content-hash lookup; such replacements should be separate `assets/generated/` textures, not pipeline defaults. |
| **Verification method** | 1. Pixel comparison of extracted TIM via level-editor parser vs Noesis vs pipeline PNG.<br>2. Perceptual diff of WebGL-rendered textured model against reference.<br>3. Check atlas cell extraction: every `64×64` cell should decode without seams and match expected texture names referenced by `.LOD` parts. |

#### 2.2.1 Material authorisation strategy

Because PS1 materials are draw-state oriented, the pipeline should author Three.js PBR materials with these conventions:

- `baseColorTexture`: diffuse/albedo (TIM → PNG/WebP).
- `emissiveTexture`: derive from bright texels or authored separately in `assets/generated/`.
- `metallicRoughness`/`normalTexture`: use sensible defaults (plastic/rough); generate only where artist intent is clear.
- `alphaMode`: mapped from TIM transparency hints.
- Custom material extension `TB_materials`: stores team-tint palette row and original TIM mode.

---

### 2.3 3D models and geometry

| Field | Value |
|-------|-------|
| **Asset family** | 3D models and geometry |
| **Source format** | Custom `.LOD` files inside the level's `MDL.BND` container. Each `.LOD` has named parts; each part has a 72-byte header and a tag-based geometry stream. Coordinates use a custom packed format; one tile equals 512 model units. |
| **Confidence** | High (structure from `tools/tb_lod.py`); Medium (bind-pose composition). |
| **Observed content** | Character models (Buddies/Baddies), weapons, vehicles, props, crates, base buildings, animals, static objects, possibly level decoration. |
| **Existing extraction method** | 1. `teambuddies-level-editor` `tools/tb_lod.py` — working parser/reference implementation (MIT).<br>2. PC port renderer (`team-buddies-revival-pc`) renders `.LOD` natively, but is GPL and cannot be copied directly.<br>3. Custom Python glTF builder derived from `tb_lod.py` output. |
| **Conversion target** | **glTF 2.0 / GLB** with PBR materials and node hierarchy. For rigid parts, node animation; for deforming meshes, skinning once bind pose is solved. |
| **Pipeline tools** | Python script reading `.LOD` via `tb_lod.py` logic and emitting glTF with `pygltflib` or direct JSON; Blender used only for visual cleanup, not as a required build step. |
| **Known limitations** | - `.LOD` vertices are already in rest pose; applying `PAD0` transforms directly scatters vertices, so a bind-pose delta is still unknown. Likely each part stores a local transform and the animation is relative to that transform, or vertices need to be pre-multiplied by the inverse of the part transform.<br>- Geometry stream tags encode vertex loads and triangle/quad primitives; quads must be triangulated as a fan `(v0,v1,v2)+(v0,v2,v3)`.<br>- Packed part transforms must be decoded to a local matrix.<br>- `.LOD` references textures by `tex_name` in `TIM.BND`; material binding must resolve names case-insensitively.<br>- `.LOD` contains multiple LOD levels; only the highest-detail level may be needed initially, but lower LODs should be storable in the manifest. |
| **Verification method** | 1. Render converted `.glb` in Three.js and compare silhouette to `tb_lod.py`-drawn reference or PC-port screenshot.<br>2. Automated: assert vertex/triangle counts and axis-aligned bounding box after scale normalisation.<br>3. Texture binding check: every `tex_name` from the `.LOD` resolves to an extracted TIM cell. |

#### 2.3.1 Level-of-detail

`.LOD` files contain multiple LOD blocks. The pipeline should:

- Emit the highest-detail block as the default mesh.
- Emit additional blocks as separate glTF meshes named `<id>_lod<N>`.
- Register them in the manifest under `lodIds` so the client can switch at distance.

#### 2.3.2 Collision geometry

`.LOD` parts are visual meshes and are not suitable physics colliders. The pipeline must emit separate collision proxies, possibly derived from simpler `.LOD` bounding boxes or from the `CL2` collision data once its format is documented.

---

### 2.4 Animation and skeleton data

| Field | Value |
|-------|-------|
| **Asset family** | Animation and skeleton/rig data |
| **Source format** | Custom `PAD0` files paired with `.LOD` models. Each `PAD0` contains `n_frames` and `n_bones` (= LOD part count); per bone, 32-byte name + `n_frames × 8-byte` frames. Frame records pack rotation (PSX angle units) and translation (13/14-bit signed). The animation table `R_ANIMATIONS.BIN` (entry 0955 BIND, member 5) maps models to `PAD0` files. |
| **Confidence** | High (frame-record unpacking from `tools/tb_lod.py`/docs); Medium (correct pose composition). |
| **Observed content** | Buddy locomotion, combat, death, crate interactions, vehicle interactions, animal behaviours, pad arrow animations. |
| **Existing extraction method** | 1. `teambuddies-level-editor` parser logic for `PAD0` and `R_ANIMATIONS.BIN`.<br>2. PC port can render `PAD0`-driven models; GPL source is a behavioural reference only. |
| **Conversion target** | **glTF animations** (node or skinned) with the same skeleton hierarchy as the converted `.LOD`. Each clip has duration, loop flag, and animation events. |
| **Pipeline tools** | Custom Python parser → glTF animation tracks. If bind-pose composition remains unsolved, fallback to manual Blender cleanup or authored sprite animation for non-critical assets. |
| **Known limitations** | - The bind-pose relationship between `.LOD` rest vertices and `PAD0` transforms has not been fully solved; this is the highest-risk pipeline step.<br>- PSX angle units need conversion to radians/quaternions.<br>- Translation values are packed 13/14-bit signed fields; decoder must sign-extend correctly.<br>- Loop points, playback speed, and blend durations are not always explicit; may require tuning in the manifest. |
| **Verification method** | 1. Load converted glTF animation in Three.js `SkinnedMesh` or node-animation viewer; compare against PC-port or emulator reference frame-by-frame.<br>2. Automated loop-state check for cyclic animations.<br>3. Bone-count and track-length assertions. |

---

### 2.5 Audio and sound effects

| Field | Value |
|-------|-------|
| **Asset family** | Audio / sound effects and music |
| **Source format** | SPU ADPCM blocks (16 bytes/block, 28 samples, shift + filter + loop flags) for SFX; XA-ADPCM stereo/mono streams in `TEAMBUDG.XA` at 37.8 kHz for music. |
| **Confidence** | High for format from PC-port source; Medium for exact SFX catalog location (not yet documented). |
| **Observed content** | Weapon fire, explosions, crate impacts, Buddy vocalisations, animal noises, vehicle engines, footfalls, UI beeps, ambience, music tracks. |
| **Existing extraction method** | 1. **vgmstream** supports VAG, VAB, XA decoding to WAV.<br>2. **ffmpeg** can demux/decode XA and STR.<br>3. Custom Python using documented SPU-ADPCM block layout from `runtime/spu.cpp`. |
| **Conversion target** | **Opus** for runtime (Web Audio API); keep 16-bit PCM WAV as intermediate. Metadata JSON: sample rate, channels, duration, loop points, category, team variant. |
| **Pipeline tools** | `vgmstream_cli`/`ffmpeg` → WAV → `opusenc` with manifest generation. |
| **Known limitations** | - SFX catalog location and individual sample offsets are not documented; locating them requires a disc dump and signature scan.<br>- XA channel-to-music-track mapping per map is not yet documented.<br>- SPU ADPCM decoding is sensitive to filter-history continuity; splitting samples incorrectly causes artefacts.<br>- Loop points for XA music must be authored or detected.<br>- EU vs NA releases may differ in voice sets due to censorship; track SKU per asset. |
| **Verification method** | 1. Decode with `vgmstream` and pipeline; compare spectrograms / RMS in Audacity or scripted Python.<br>2. Automated: assert sample rate, duration, channel count within tolerance.<br>3. Loop-point test: play converted loop in browser and verify no click. |

---

### 2.6 Terrain, maps, and static objects

| Field | Value |
|-------|-------|
| **Asset family** | Terrain, maps, and static objects |
| **Source format** | Each level is a `BIND` containing `<NAME>.TIM`, `TIM.BND`, `MDL.BND`, `<NAME>.PLD`, `<NAME>.PND`, `<NAME>.CL2`, `<NAME>.PTH`. `PND` contains a `PSM0` header, model-name list, object instances, extra list, 65×16 s16 heightmap, 64×64 tile records, surface map, and animation queue. `PLD` contains spawn points, crate zones, AI routes, bases, power-up points. |
| **Confidence** | High for file layout and PND/PLD structure; Medium for CL2 full format. |
| **Observed content** | Eight original worlds plus bonus/special sets; destructible terrain; crate drop zones; team bases; domination points; capture animal pens; bomball goals; static objects; vehicles/turrets; teleport zones. |
| **Existing extraction method** | 1. `teambuddies-level-editor` `tools/tb_level.py`, `tools/tb_pld.py`, `tools/tb_walls.py` — reference parsers.<br>2. `tools/tb_extract.py` to dump the level BIND.<br>3. Web-based editor UI in the level editor for visual sanity checks. |
| **Conversion target** | A glTF scene per world (`.glb`) plus a JSON level sidecar. The sidecar declares spawn transforms, base zones, crate drop zones, domination points, animal pens, bomball goals, and gameplay metadata. Collision geometry is either derived from `.CL2` (once parsed) or generated from heightmap/visible mesh. |
| **Pipeline tools** | Custom composer script using `tb_level.py` reference logic → glTF + JSON sidecar. |
| **Known limitations** | - `CL2` collision format is not fully documented; the pipeline may need to generate collision proxies from the heightmap/base bounds initially.<br>- Destructible terrain craters are procedural in the original; the remake should simulate deformation on a heightfield and reuse original textures on unaffected tiles.<br>- Some instances in PND have an undocumented intermediate section.<br>– Spawn points and game-rule metadata come from `PLD` and mission scripts; parsing must be checked against reference playthroughs.<br>– Coordinate conversions differ between PLD and PND; the converter must handle the sign/mirror conventions (e.g. `tile = 64 - z/8`). |
| **Verification method** | 1. Load converted level in Three.js and compare camera screenshots to emulator stills from DuckStation.<br>2. Unit test every declared spawn point/base zone/drop zone is inside the world bounds.<br>3. Compare instance positions from `tb_level.py` parser to converted scene transforms. |

---

### 2.7 Configuration tables and crate recipes

| Field | Value |
|-------|-------|
| **Asset family** | Gameplay configuration tables |
| **Source format** | `BUDDIES.DAT` entry 953 is a `BIND` containing `TOYS.BIN`, `POWERUP.BIN`, `PROJECTILES.BIN`, `WEAPONS.BIN`, `VEHICLES.BIN`, `ACTION.BIN`, `PERCEPT.BIN`, `ATTITUDE.BIN`, `BUDDIES.BIN`, `STATICS.BIN`, plus `N_CRATECONTENTS.BIN` recipe files and `N_BT_*.BIN` battle-select crate sets. |
| **Confidence** | High for file presence and record sizes; Medium for every record field semantic. |
| **Observed content** | Crate recipes (6 pile shapes → toy pair), toy class IDs, weapon/vehicle stats, unit class attributes, AI perception/action thresholds, static object properties. |
| **Existing extraction method** | `teambuddies-level-editor` parsers read these tables; mission scripts reference toy IDs. |
| **Conversion target** | JSON data files in `packages/game-core/` describing crate recipes, weapon/vehicle definitions, unit classes, and world crate sets. These are authoritative game rules, not runtime assets, but they originate here. |
| **Pipeline tools** | Python table parser → JSON. The output belongs to `packages/game-core` data, not `assets/`, but the asset pipeline may seed it from the source dump. |
| **Known limitations** | - Many table semantics are undocumented; reverse engineering is needed to map every field to remake mechanics.<br>- Crate recipes are per-world/per-battle-set; the server must validate selections against a known registry derived from these tables.<br>- Engine limits (unit pool sizes, etc.) are documented but need not constrain a remake; document as fidelity reference only. |
| **Verification method** | Cross-reference converted recipes with reference gameplay videos and PC-port behaviour; assert every configured pile shape resolves to a known toy definition. |

---

### 2.8 User interface, fonts, and menu assets

| Field | Value |
|-------|-------|
| **Asset family** | UI textures, fonts, menu assets |
| **Source format** | Likely TIM textures compiled into texture pages or `BUDDIES.DAT` entries; text localisation tables are at entries 1263/1264 (EU). |
| **Confidence** | Medium for exact UI file locations; High for being TIM-based. |
| **Observed content** | Team-colour icons, weapon icons, crate icons, health bars, menu backgrounds, loading screens, font glyphs, multiplayer split-screen frames. |
| **Existing extraction method** | TIM dumpers (`tb_lod.py`/`tb_level.py` TIM reader, Noesis) once UI entries are identified. |
| **Conversion target** | PNG/WebP spritesheet + JSON atlas; font glyphs as BMFont or SDF. |
| **Pipeline tools** | TIM → PNG → spritesheet packer (`pack-sprites`). |
| **Known limitations** | - Low-resolution PS1 fonts may require remastered replacements in `assets/generated/`.<br>- Some UI (bars, counters) is drawn procedurally and has no source art.<br>- Localised text tables need parsing into string-key JSON for i18n. |
| **Verification method** | Compare sprites to reference screenshots; assert all required HUD icons are present in atlas. |

---

### 2.9 Full-motion video / captures (niche)

| Field | Value |
|-------|-------|
| **Asset family** | FMV / intro / cutscenes |
| **Source format** | If present, PlayStation STR format (MPEG-1ish video + XA-ADPCM audio). Not documented in the format references inspected so far. |
| **Confidence** | Low/unknown. |
| **Observed content** | Possible intro cinematic. |
| **Existing extraction method** | `ffmpeg` or `jPSXdec`. |
| **Conversion target** | WebM VP9 / AV1 or MP4 H.264 for browser playback. |
| **Known limitations** | FMV is lower priority for a multiplayer-first remake; authored title cards or static backgrounds are acceptable fallback. |
| **Verification method** | Play in browser; compare frames to original STR decoded via ffmpeg. |

---

## 3. Asset directory layout

Mirror the layout declared in `README.md`:

```text
assets/
├── source/          # NEVER committed (copyrighted originals).
│   ├── disc/        # Mounted ISO contents or extracted BUDDIES.DAT
│   ├── buddies.dat/ # Extracted BUDDIES.DAT entries by index
│   ├── levels/      # Per-level BIND contents (TIM, TIM.BND, MDL.BND, PLD, PND, CL2, PTH)
│   ├── tim/         # Loose TIM textures (if any)
│   ├── lod/         # Extracted .LOD model files
│   ├── pad0/        # Extracted PAD0 animation files
│   ├── vag/         # SPU ADPCM samples / VAB banks (when located)
│   ├── xa/          # XA/CD-DA streams (TEAMBUDG.XA)
│   └── exe/         # Original executable(s)
├── converted/       # First deterministic conversion output.
│   ├── gltf/        # .glb / .gltf meshes, scenes, animations
│   ├── textures/    # .png / .webp / .ktx2
│   ├── audio/       # .ogg / .opus / .wav intermediate
│   └── levels/      # .json level sidecars
├── generated/       # Newly authored or enhanced assets.
│   ├── materials/   # PBR material JSON overrides
│   ├── collision/   # Simplified collision meshes for Rapier
│   ├── ui/          # Remastered fonts, HUD spritesheets
│   └── sky/         # Author-generated skyboxes
├── manifest.json    # Runtime inventory. Schema in §4.
├── manifest.schema.json
└── .gitignore       # assets/source/ and large binaries must be ignored.
```

> **Rule:** Source assets stay in `assets/source/` and are excluded from Git. `assets/converted/` contains deterministic transcodings. `assets/generated/` contains human/algorithm-authored derivative work. The manifest references all three tiers by relative path; no copyrighted binary should be referenced from a committed path.

---

## 4. Proposed `assets/manifest.json` schema

A JSON schema file that describes every asset the pipeline produces and how the game binds it. The actual `manifest.json` is **not** populated here; this section defines the contract.

See the companion files:

- `assets/manifest.schema.json` — formal JSON Schema.
- `assets/manifest.json` — empty template instance.

### 4.1 Top-level structure

```json
{
  "$schema": "./manifest.schema.json",
  "version": "0.1.0",
  "sourceSku": {
    "region": "EU|NA|UNKNOWN",
    "discId": "SCES-02986|SLUS-00869|...",
    "sha1": "...",
    "extractedBy": "tool-name-version",
    "extractedAt": "ISO-8601"
  },
  "assetFamilies": ["models", "textures", "materials", "animations", "audio", "levels", "ui"],
  "models": [],
  "textures": [],
  "materials": [],
  "animations": [],
  "audio": [],
  "levels": [],
  "ui": []
}
```

### 4.2 Common fields

Every asset object must include:

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Stable, URL-safe identifier used by code. |
| `kind` | string | Asset-family discriminator. |
| `sourcePath` | string | Path inside `assets/source/` to the original file, or `"N/A - authored"`. |
| `sourceFormat` | string | Original format identifier, e.g. `" lod"`, `"pad0"`, `"tim"`, `"xa"`, `"spu-adpcm"`. |
| `convertedPath` | string | Path inside `assets/converted/` or `assets/generated/` to the runtime asset. |
| `tags` | string[] | e.g., `["world-1", "vehicle", "team-blue"]`. |
| `provenance` | object | `{ source: "original|remake|mixed", confidence: "high|medium|low", notes: "..." }` |
| `verified` | boolean | Set to `false` until QA passes. |
| `verification` | object | Method and evidence of last QA run. |

### 4.3 Model entry

```json
{
  "id": "buddy-blue",
  "kind": "model",
  "sourcePath": "assets/source/levels/.../MDL.BND",
  "sourceFormat": "lod",
  "convertedPath": "assets/converted/gltf/buddy-blue.glb",
  "tags": ["character", "buddy", "blue"],
  "provenance": { "source": "original", "confidence": "medium" },
  "skeletonId": "buddy-skeleton",
  "materialIds": ["buddy-skin", "buddy-limbs"],
  "defaultAnimation": "buddy-idle",
  "bounds": { "min": [-0.5, 0.0, -0.5], "max": [0.5, 1.0, 0.5] },
  "unitScale": 1.0,
  "collisionMeshId": "buddy-capsule",
  "lodIds": ["buddy-blue", "buddy-blue_lod1"],
  "verified": false
}
```

### 4.4 Texture entry

```json
{
  "id": "world-1-atlas",
  "kind": "texture",
  "sourcePath": "assets/source/levels/.../WORLD1.TIM",
  "sourceFormat": "tim",
  "convertedPath": "assets/converted/textures/world-1-atlas.webp",
  "compressedPath": "assets/converted/textures/world-1-atlas.ktx2",
  "tags": ["world-1", "albedo"],
  "provenance": { "source": "original", "confidence": "high" },
  "format": { "width": 1024, "height": 256, "channels": "rgba", "colorSpace": "srgb" },
  "teamTintRegions": [ { "name": "primary", "uvRange": [0.0, 0.0, 0.5, 0.5] } ],
  "verified": false
}
```

### 4.5 Material entry

```json
{
  "id": "buddy-skin",
  "kind": "material",
  "convertedPath": "assets/generated/materials/buddy-skin.json",
  "baseColorTextureId": "buddy-skin-atlas",
  "alphaMode": "opaque",
  "doubleSided": false,
  "pbr": { "roughness": 0.8, "metallic": 0.0 },
  "teamTint": { "enabled": true, "textureChannel": "rgb", "maskTextureId": "buddy-skin-mask" },
  "originalTimMode": "4-bit-clut",
  "verified": false
}
```

### 4.6 Animation entry

```json
{
  "id": "buddy-walk",
  "kind": "animation",
  "sourcePath": "assets/source/levels/.../AGENT0.PAD",
  "sourceFormat": "pad0",
  "convertedPath": "assets/converted/gltf/buddy-animations.glb",
  "tags": ["character", "locomotion"],
  "provenance": { "source": "original", "confidence": "medium" },
  "skeletonId": "buddy-skeleton",
  "duration": 1.0,
  "loop": true,
  "events": [ { "time": 0.25, "name": "footstep-left" }, { "time": 0.75, "name": "footstep-right" } ],
  "verified": false
}
```

### 4.7 Audio entry

```json
{
  "id": "sfx-rocket-fire",
  "kind": "audio",
  "sourcePath": "assets/source/xa/TEAMBUDG.XA",
  "sourceFormat": "xa-adpcm",
  "convertedPath": "assets/converted/audio/sfx/rocket-fire.opus",
  "tags": ["sfx", "weapon", "rocket"],
  "provenance": { "source": "original", "confidence": "medium" },
  "format": { "sampleRate": 22050, "channels": 1, "duration": 0.8 },
  "loop": false,
  "category": "sfx",
  "attenuation": { "minDistance": 5, "maxDistance": 80, "rolloff": "linear" },
  "teamVariantIds": [],
  "verified": false
}
```

### 4.8 Level entry

```json
{
  "id": "world-1-domination",
  "kind": "level",
  "sourcePath": "assets/source/buddies.dat/entry-0512.bind",
  "sourceFormat": "bind",
  "convertedPath": "assets/converted/levels/world-1-domination.json",
  "scenePath": "assets/converted/gltf/world-1.glb",
  "tags": ["world-1", "domination"],
  "provenance": { "source": "original", "confidence": "high" },
  "worldId": "world-1",
  "gameMode": "domination",
  "bounds": { "min": [-128, 0, -128], "max": [128, 64, 128] },
  "teams": { "maxTeams": 4, "spawnPoints": [], "baseZones": [] },
  "crateDropZones": [],
  "dominationPoints": [],
  "animalPens": [],
  "bomballGoals": [],
  "collisionMeshId": "world-1-collision",
  "verified": false
}
```

### 4.9 UI entry

```json
{
  "id": "hud-weapon-icons",
  "kind": "ui",
  "sourcePath": "assets/source/tim/HUD.TIM",
  "sourceFormat": "tim",
  "convertedPath": "assets/converted/ui/hud-weapon-icons.webp",
  "atlasPath": "assets/generated/ui/hud-weapon-icons.json",
  "tags": ["hud", "weapon", "icon"],
  "provenance": { "source": "original", "confidence": "medium" },
  "verified": false
}
```

---

## 5. Proposed conversion pipeline (deterministic, scripted)

### 5.1 Principles

1. **Immutable source:** No script modifies `assets/source/`.
2. **Reproducible:** Every conversion step is declared in a script with pinned tool versions and recorded in `assets/.pipeline-lock.json`.
3. **Incremental:** Scripts skip unchanged inputs by comparing content hashes.
4. **Validated:** Every output is registered in the manifest with a verification flag.
5. **No redistribution of copyrighted data.**

### 5.2 Toolchain

| Task | Tool / Library | Notes |
|------|---------------|-------|
| Mount / extract ISO | `7z`, `bchunk`, OS mount | Keep original filesystem layout. |
| Parse `BUDDIES.DAT` / `BIND` | `teambuddies-level-editor` `tools/tb_extract.py` (MIT) | Reference implementation. |
| Parse `.LOD` / `PAD0` / `PLD` / `PND` | `teambuddies-level-editor` Python modules (`tb_lod.py`, `tb_level.py`, `tb_pld.py`) | Adapt to emit glTF/JSON; do not copy GPL code. |
| TIM → PNG | `tb_lod.py::tim_to_rgba` logic or custom Pillow parser | Handles 4bpp/8bpp/CLUT. |
| PNG → WebP/KTX2 | `cwebp`, `toktx`, `basisu` | Runtime compressed textures. |
| LOD/PAD0 → glTF | Custom Python script using glTF JSON writer or `pygltflib` | Highest-risk step. |
| SPU-ADPCM / XA → WAV | `vgmstream_cli` | Industry standard for PS1 audio. |
| WAV → Opus | `opusenc` | Browser-compatible. |
| STR → WebM | `ffmpeg` | If FMV present. |
| Level composition | Custom Node/Python script | Assemble `.TIM` + `.LOD` + `.PLD` + `.PND` into glTF + JSON. |
| Manifest generation | TypeScript/JavaScript pipeline | Aggregate converted files, hashes, dependencies. |
| Verification | Vitest + Playwright screenshot diff | See §6. |

### 5.3 Pipeline stages

```text
Stage 0: Prep
  - Validate source paths exist and are excluded from Git.
  - Record source SKU hashes and asset extraction log.

Stage 1: Extract containers
  - Run tb_extract.py on BUDDIES.DAT.
  - Dump each level BIND into assets/source/levels/<id>/
    (<name>.TIM, TIM.BND, MDL.BND, <name>.PLD, <name>.PND, <name>.CL2, <name>.PTH).

Stage 2: Convert textures
  - TIM → PNG using tb_lod.py TIM reader.
  - PNG → WebP and optional KTX2.
  - Generate material JSON with team-tint metadata and original TIM mode.

Stage 3: Convert models
  - .LOD inside MDL.BND → glTF/GLB.
  - Triangulate quads, decode packed transforms, assign materials from TIM.BND.
  - Emit separate collision proxies once CL2 is parsed, or from bounding geometry.

Stage 4: Convert animations
  - PAD0 → glTF animation tracks.
  - Solve bind-pose composition before skinning; fallback to node animation if unsolved.

Stage 5: Convert audio
  - Locate SFX samples and TEAMBUDG.XA channels.
  - SPU-ADPCM / XA-ADPCM → WAV → Opus/Ogg.
  - Tag voices by team/nationality where distinguishable.

Stage 6: Compose levels
  - Assemble world glTF + JSON sidecar from PND instances, PLD spawn/base/drop data.
  - Inject gameplay metadata (crate zones, domination points, etc.).

Stage 7: Build manifest
  - Aggregate all converted assets, compute hashes, link dependencies.

Stage 8: Verify
  - Run automated checks and screenshot diff.
  - Mark verified: true only for passing assets.
```

### 5.4 Suggested package structure

Under `packages/asset-pipeline/`:

```text
packages/asset-pipeline/
├── src/
│   ├── extract/          # BUDDIES.DAT / BIND parsers
│   ├── formats/          # .LOD, PAD0, TIM, PND, PLD, CL2, SPU-ADPCM, XA readers
│   ├── convert/          # Conversion orchestrators
│   ├── manifest/         # Manifest builder and JSON Schema validator
│   └── verify/           # Automated checks and screenshot helpers
├── scripts/
│   ├── extract-source.ts
│   ├── convert-all.ts
│   └── verify-all.ts
├── tests/                # Unit tests on mocked PS1 samples
├── package.json
└── README.md
```

---

## 6. Verification strategy

### 6.1 Automated tests

1. **Format parser unit tests:** Use tiny hand-crafted TIM, BIND header, and `.LOD` geometry samples to assert parser output.
2. **Hash stability:** Re-run conversion on identical inputs; identical outputs / manifests.
3. **Manifest schema validation:** Every generated `manifest.json` passes `manifest.schema.json`.
4. **Dependency resolution:** Every `materialIds`, `textureId`, `skeletonId`, `scenePath`, `collisionMeshId` resolves to an existing file.
5. **Asset bounds:** Models and levels have finite, sensible bounding boxes.

### 6.2 Visual QA

1. Model turntable: render each glTF from 8 angles in Three.js and compare with reference from the level editor or PC port.
2. World fly-through: fixed camera path through each level; compare to emulator captures.
3. Material team-tint: render the same model for each team colour.
4. Texture atlas: assert every `64×64` cell renders without seams.

### 6.3 Gameplay QA

1. Load converted level in the client/server vertical slice.
2. Confirm crates spawn at declared PLD s3 drop zones.
3. Confirm bases are at PLD s0 transforms and match collision proxies.
4. Confirm weapon/vehicle models appear when recipes resolve.
5. Confirm sounds play at the correct events with the right team variant.

---

## 7. Legal and provenance notes

- **Original assets remain the property of their rights holders.** This project does not distribute them.
- `assets/source/` must be `.gitignore`d and never committed.
- `assets/converted/` contains deterministic transcodings of original data; whether these may be committed is a rights decision outside engineering. Until cleared, keep them out of public repositories.
- `assets/generated/` contains newly authored derivative work owned by this project.
- Reusable format knowledge from the MIT-licensed `teambuddies-level-editor` must be credited and is compatible with this project.
- Code or documentation from the GPL-licensed `team-buddies-revival-pc` must **not** be copied verbatim; only format facts and documented behaviour are used as reference.
- Any public release must replace or license original-derived assets appropriately.

---

## 8. Confidence summary and next actions

| Area | Confidence | Next action / blocker |
|------|-----------|---------------------|
| `BUDDIES.DAT` / `BIND` archive | High | None; implement using tb_extract.py reference. |
| Level file composition and `PLD`/`PND` | High | None; composer can be written. |
| TIM texture extraction | High | None. |
| `.LOD` model structure and conversion | Medium-High | Implement glTF writer; solve bind-pose composition. |
| `PAD0` animation pose composition | Medium | Experiment with bind-pose inverse; validate against reference playbacks. |
| `CL2` collision format | Low | Reverse-engineer or derive collision from heightmap/bounds as fallback. |
| SPU ADPCM SFX catalog | Low-Medium | Locate samples in disc dump; build sample-offset table. |
| XA-ADPCM music mapping | Medium | Verify `TEAMBUDG.XA` channel usage per map. |
| Crate recipes / config tables | High (structure) / Medium (semantics) | Parse tables into `packages/game-core` JSON; cross-reference gameplay. |

### 8.1 Suggested immediate work

1. Acquire a legitimate personal dump of the EU and/or NA disc for local analysis.
2. Run `tb_extract.py` and confirm entry count/level indexes match documented values.
3. Convert one representative level's TIM atlas and `.LOD` meshes to PNG/glTF as a vertical-slice proof-of-concept.
4. Investigate `PAD0` bind-pose composition with a single animated model.
5. Reconcile this document with `game-researcher`/`asset-researcher` reports once available.

---

## 9. References

1. Wikipedia — *Team Buddies* (revision 1357756412). Evidence: Wikimedia REST API response.
2. `mattiadelfranco/teambuddies-level-editor` (MIT). Cloned to `/tmp/teambuddies-level-editor`; key files: `docs/FORMATS.md`, `docs/TBMAP_FORMAT.md`, `tools/tb_extract.py`, `tools/tb_level.py`, `tools/tb_lod.py`, `tools/tb_pld.py`, `tools/tb_repack.py`, `tools/tb_rebuild.py`.
3. `mattiadelfranco/team-buddies-revival-pc` (GPL-3.0-or-later). Cloned to `/tmp/team-buddies-revival-pc`; consulted `runtime/cdrom.cpp`, `runtime/spu.cpp`, `runtime/mp3.cpp`, `docs/TBMAP_FORMAT.md`, `docs/CUSTOM_LEVELS.md` as reference only.
4. Noesis model/texture viewer — `https://www.richwhitehouse.com/index.php?content=inc_projects.php`.
5. vgmstream — `https://github.com/vgmstream/vgmstream`.
6. FFmpeg — `https://ffmpeg.org`.
7. glTF 2.0 Specification — `https://registry.khronos.org/glTF/`.
8. Khronos KTX2 / Basis Universal — `https://github.com/KhronosGroup/KTX-Software`.

---

*Document owner:* asset-pipeline / asset-researcher  
*Last updated:* 2026-06-05 (updated with `existing-projects.md` and `formats.md` findings)
