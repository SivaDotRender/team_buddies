# Open Questions

> Unresolved research questions and proposed experiments. Each entry states the question, why it matters, the owner, and any blocker or proposed experiment.

## How to use this document

- Questions are grouped by domain.
- **Status:** `open` | `partially-answered` | `blocked`.
- **Owner:** the agent or role responsible for resolving it.
- **Confidence:** high/medium/low for any partial answer.
- New answers must cite evidence; guesses should be recorded as proposed experiments, not facts.

---

## 1. Asset pipeline and formats

### 1.1 Original disc layout and region differences
**Q:** What do the uncatalogued `BUDDIES.DAT` entries (0–511 and 557–817 on the European disc) contain, and how does the USA (`SLUS-00869`) layout differ?
- **Status:** partially-answered.
- **Why:** Models, textures, sounds, and UI assets likely live here; region differences affect extraction tooling.
- **Owner:** asset-researcher / game-researcher.
- **Proposed experiment:** Run `tb_extract.py` against a known disc dump and compare EU/NA entry names/hashes; cross-check with PC-port `runtime/cdrom.cpp` region tables.

### 1.2 `CL2` collision format
**Q:** What is the exact byte layout of `.CL2` collision files?
- **Status:** open.
- **Why:** Collision proxies for Rapier and AI walkability depend on this.
- **Owner:** asset-researcher.
- **Proposed experiment:** Inspect `.CL2` bytes alongside known collision geometry in DuckStation; correlate with `tb_walls.py` outline data and PLD s7 obstacle outlines.

### 1.3 `PAD0` bind-pose composition
**Q:** How do `PAD0` animation frames compose with the `.LOD` rest pose to produce correct world-space vertices?
- **Status:** partially-answered (frame records unpacked; composition unsolved).
- **Why:** Animation recovery is the highest-risk conversion step.
- **Owner:** asset-researcher / gameplay-analyst.
- **Proposed experiment:** Apply `PAD0` frames relative to a computed inverse of the `.LOD` part transform; compare posed vertices to emulator screenshots.

### 1.4 SFX catalog location
**Q:** Where are individual SPU ADPCM sound-effect samples stored, and how are they addressed by the engine?
- **Status:** open.
- **Why:** SFX pipeline needs sample offsets and event mapping.
- **Owner:** asset-researcher.
- **Proposed experiment:** Search `BUDDIES.DAT` entries and the executable for SPU ADPCM block signatures (loop flags, shift/filter patterns); compare with PC-port `runtime/spu.cpp` sample table.

### 1.5 XA music track mapping
**Q:** What is the exact XA channel-to-music-track mapping for each map/world?
- **Status:** open.
- **Why:** Music playback per world in the remake.
- **Owner:** asset-researcher.
- **Proposed experiment:** Decode `TEAMBUDG.XA` channels and correlate with gameplay videos; check PC-port `music` field in `.tbmap` and `TB_SIX_MUSIC` test harness for hints.

### 1.6 Team-colour texture variants
**Q:** How are team-colour variants encoded in TIM CLUTs, and what is the exact mapping per model?
- **Status:** partially-answered.
- **Why:** Runtime team tinting in the client.
- **Owner:** asset-researcher / client-engineer.
- **Proposed experiment:** Dump TIM CLUTs for blue/red/green/yellow model textures and compare indices; author tint masks in `assets/generated/` if no automatic mapping exists.

### 1.7 FMV / intro
**Q:** Are there STR/FMV files on the disc, and do they matter for a multiplayer-first remake?
- **Status:** open / low priority.
- **Why:** Title/intro presentation scope.
- **Owner:** asset-researcher.
- **Proposed experiment:** Scan disc for `*.STR` or `*.MOV` entries; decode with `ffmpeg`/`jPSXdec` only if found.

---

## 2. Gameplay mechanics

### 2.1 Exact weapon and projectile stats
**Q:** What are the per-weapon damage, fire rate, projectile speed, blast radius, ammo capacity, and reload times?
- **Status:** open.
- **Why:** Combat balance and deterministic simulation.
- **Owner:** gameplay-analyst.
- **Proposed experiment:** Extract `WEAPONS.BIN` and `PROJECTILES.BIN` from `BUDDIES.DAT` entry 953; cross-reference with emulator memory watch during firing and with observed gameplay.

### 2.2 Buddy class stats and abilities
**Q:** What are the exact attributes and special abilities of each of the eight playable Buddy classes?
- **Status:** open.
- **Why:** Class selection and AI behaviour depend on these.
- **Owner:** gameplay-analyst / ai-researcher.
- **Proposed experiment:** Dump `BUDDIES.BIN` / `ST*.BIN` records and compare with gameplay observations (e.g., MEDIC healing, STEALTH invisibility, LEGION armour).

### 2.3 Respawn and invulnerability rules
**Q:** What are the exact respawn timers, spawn weapon, and post-respawn invulnerability frames for each battle type?
- **Status:** partially-answered (mode-level rules known; timings unknown).
- **Why:** Match pacing and fairness.
- **Owner:** gameplay-analyst.
- **Proposed experiment:** Time respawns in DuckStation for Domination/Bomb Ball; inspect mission-script respawn rules and PC-port test harness.

### 2.4 Vehicle handling and armour
**Q:** What are the handling, speed, armour, passenger rules, and turret constraints for each vehicle/turret?
- **Status:** open.
- **Why:** Vehicle gameplay fidelity.
- **Owner:** gameplay-analyst.
- **Proposed experiment:** Extract `VEHICLES.BIN` (84 × 176-byte records) and correlate with gameplay; test cargo capacity (e.g., golf cart carries three crates).

### 2.5 Power-up durations and interactions
**Q:** What are the exact effects, durations, magnitudes, and stacking rules for power-ups?
- **Status:** open.
- **Why:** Power-ups affect combat and movement.
- **Owner:** gameplay-analyst.
- **Proposed experiment:** Log power-up pickup/expiry events in emulator; inspect `POWERUP.BIN` table if record layout can be recovered.

### 2.6 Mission-script semantics
**Q:** What is the full semantics of every mission-script record type, sensor mode, condition, and opcode?
- **Status:** partially-answered (record types known; many opcodes unknown).
- **Why:** Game modes, objectives, and victory conditions are driven by mission scripts.
- **Owner:** gameplay-analyst / game-researcher.
- **Proposed experiment:** Use `tools/tb_mission.py` to dump all 54 default scripts; compare with observed match behaviour in emulator.

---

## 3. AI behaviour

### 3.1 AI behaviour table layouts
**Q:** What are the byte/record layouts of `BUDDIES.BIN`, `ACTION.BIN`, `PERCEPT.BIN`, and `ATTITUDE.BIN`?
- **Status:** open.
- **Why:** These likely encode class-specific AI thresholds and behaviours.
- **Owner:** ai-researcher.
- **Proposed experiment:** Dump `BIND 0953` member files and reconstruct record sizes by cross-referencing with known unit counts (62 buddies, 84 vehicles, etc.).

### 3.2 Target-selection scoring
**Q:** How does the engine choose an AI unit's target (distance, health, threat, objective carrier, etc.)?
- **Status:** open.
- **Why:** AI combat believability.
- **Owner:** ai-researcher.
- **Proposed experiment:** Instrument the target-search function in DuckStation/PC port; log `UNIT_TARGET` candidates and chosen target across a full Deathmatch.

### 3.3 Squad commands
**Q:** Do explicit squad commands (follow, attack, stay) exist beyond contextual follow behaviour?
- **Status:** open.
- **Why:** Controls and UX for AI teammates.
- **Owner:** ai-researcher.
- **Proposed experiment:** Dump unit struct flags while issuing squad commands in DuckStation; compare `UNIT_STATE`/`UNIT_TARGET` for human-controlled vs. AI teammates.

### 3.4 Vehicle AI decisions
**Q:** Under what conditions do AI units enter/exit vehicles, and do they consider driver class/skill?
- **Status:** open.
- **Why:** Vehicle gameplay with AI.
- **Owner:** ai-researcher.
- **Proposed experiment:** Place empty vehicles between two AI teams in a custom map and observe claim/usage; log `UNIT_VEHICLE` transitions.

### 3.5 Pathfinding algorithm and PTH hints
**Q:** What pathfinding algorithm does the AI use, and what do the small non-zero values in `.PTH` cells mean?
- **Status:** partially-answered (bit 16 = blocked; algorithm/hints unknown).
- **Why:** Navigation fidelity and AI robustness.
- **Owner:** ai-researcher.
- **Proposed experiment:** Build a maze-level with toggled PTH blocked bits; measure rerouting/stuck behaviour. Correlate with PLD s7 outline usage.

### 3.6 AI state machine
**Q:** What are the exact triggers that switch AI between attack, defend, patrol, crate-seek, and objective-pursuit states?
- **Status:** open.
- **Why:** High-level AI behaviour in the remake.
- **Owner:** ai-researcher.
- **Proposed experiment:** Log `UNIT_TARGET`, `UNIT_STATE`, and position relative to PLD s14/s15 posts over time to classify states.

---

## 4. Multiplayer and session/lobby

### 4.1 Original lobby flow details
**Q:** What is the exact original PlayStation `BATTLE SELECT` / `TEAM SELECT` UI text, transition order, and option set?
- **Status:** partially-answered (steps known; exact UI unverified).
- **Why:** Distinguishing original from PC-port/remake UX.
- **Owner:** game-researcher / gameplay-analyst.
- **Proposed experiment:** Capture original menu flow from DuckStation with the EU/NA disc; compare with PC-port docs.

### 4.2 Original player/team limits
**Q:** Did the original PlayStation game support any online or 5–6 player modes, or is that strictly a PC-port addition?
- **Status:** partially-answered (original = 4 local; PC port = 2–6 online).
- **Why:** Scope of remake multiplayer.
- **Owner:** game-researcher.
- **Evidence:** Wikipedia and PC-port docs. Confidence high.

### 4.3 Host migration policy
**Q:** If the session host disconnects, should the remake migrate host or end the session?
- **Status:** open (remake UX decision).
- **Why:** Session reliability.
- **Owner:** game-architect / netcode-engineer.
- **Note:** Original/PC port do not support host migration; this is a remake product decision.

### 4.4 Team-switching rules
**Q:** Should players be allowed to switch teams after readying, and what balance constraints should apply?
- **Status:** open (remake UX decision).
- **Why:** Lobby UX and fairness.
- **Owner:** game-architect.
- **Note:** No original evidence for team switching after ready.

### 4.5 Reconnect window
**Q:** How long should a disconnected player retain their slot/team, and what happens to their units in the meantime?
- **Status:** open (remake UX decision).
- **Why:** Disconnect handling.
- **Owner:** netcode-engineer.
- **Note:** PC port leaves idle units; remake can extend with reconnect window.

---

## 5. Worlds and crate recipes

### 5.1 Per-world recipe sets
**Q:** What are the exact toy outputs for each of the ~25 `N_BT_*.BIN` battle-select recipe sets, and how are they bound to worlds?
- **Status:** partially-answered (format known; full mapping unknown).
- **Why:** Lobby crate-set selection and server validation.
- **Owner:** gameplay-analyst / game-researcher.
- **Proposed experiment:** Parse all `N_BT_*.BIN` and `N_CRATECONTENTS.BIN` files with `tb_toys.py`; build a table mapping set → pile → toy ID → toy definition.

### 5.2 Map availability per battle type
**Q:** Which shipped maps support which battle types in the original game (vs. the level generator's constraints)?
- **Status:** partially-answered (generator constraints documented; original filtering unknown).
- **Why:** Lobby map selection validation.
- **Owner:** gameplay-analyst.
- **Proposed experiment:** Inspect default mission scripts (entry 558 + slot) for each map to determine supported battle types.

### 5.3 3×3 pad support
**Q:** Should the remake support 3×3 pads (PC-port feature) or stick to 2×2 pads (original)?
- **Status:** open (product decision).
- **Why:** Crate recipe UX and map design.
- **Owner:** game-architect.
- **Note:** 3×3 expands recipes but is not original; decision belongs to product scope.

---

## 6. Legal and provenance

### 6.1 Redistribution of converted assets
**Q:** What is the redistribution policy for deterministic transcodings (e.g., glTF/Opus extracted from original data)?
- **Status:** open / blocked.
- **Why:** Decides whether `assets/converted/` can be committed or must remain local.
- **Owner:** game-architect / project owner.
- **Blocker:** Requires legal review, not engineering.

### 6.2 GPL/MIT boundary
**Q:** How do we use the GPL PC port as a behavioural reference without contaminating the remake with GPL-licensed code?
- **Status:** partially-answered.
- **Why:** License compliance.
- **Owner:** game-architect.
- **Proposed policy:** Use MIT level-editor parsers and documented format facts only; do not read recompiler/networking code while writing equivalent remake systems. Document in `research/decisions.md`.

### 6.3 `.tbmap` interoperability
**Q:** Do we want to load or play with `.tbmap` custom levels from the PC-port community?
- **Status:** open (product decision).
- **Why:** Affects supported level package format and legal/commercial scope.
- **Owner:** game-architect.

---

## 7. Integration and architecture

### 7.1 Server-known world/crate registry
**Q:** Should the asset pipeline emit a server-known registry of world/crate/asset IDs, and where does that schema live?
- **Status:** partially-answered (manifest schema proposed; registry binding open).
- **Why:** `apps/server` must validate client world/crate selections against a trusted registry.
- **Owner:** game-architect / netcode-engineer.
- **Proposed experiment:** Define registry schema in `packages/game-protocol/` and import manifest IDs at build time.

### 7.2 Deterministic simulation boundaries
**Q:** Which systems must be deterministic across server and clients (physics, RNG, crate drops, AI), and which can be interpolated?
- **Status:** open.
- **Why:** Authoritative server design and desync mitigation.
- **Owner:** game-architect / netcode-engineer.

### 7.3 Tick and update rates
**Q:** What simulation tick rate and network state-update rate should the remake use?
- **Status:** open.
- **Why:** Latency, bandwidth, and physics stability.
- **Owner:** netcode-engineer.
- **Note:** PC port uses 25/30 fps engine tick with lockstep; remake can choose higher rates with authoritative server.

---

*Last updated after the first research pass. This document should be revisited before each milestone's design and implementation.*
