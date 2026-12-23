# Buddy AI and Squad Behaviour Research

## Scope

This document records what could be verified about Team Buddies (PSX, SCES-02986) computer-controlled Buddies, enemies, animals, and mission-scripted units. It covers squad following, class roles, combat targeting, patrols, navigation, base defence, vehicles, and interactions with crates/weapons/objectives.

## Evidence summary

| Source | What it provides | Confidence |
|---|---|---|
| `mattiadelfranco/teambuddies-level-editor` `docs/FORMATS.md` | PLD/PND/PTH/CL2 layouts, unit pools, team/base linkage, mission-script records, crate recipes | High (verified in-game and against decompilation) |
| `mattiadelfranco/teambuddies-level-editor` `tools/tb_walls.py` | Exact walkability/collision generation from terrain and bases | High |
| `mattiadelfranco/teambuddies-level-editor` `web/js/aiwalk.js` | PTH bit 16 = blocked, small values are AI hints | High (UI behaviour) |
| `mattiadelfranco/teambuddies-level-editor` `web/js/paths.js` | Routes (PLD s16) walked by s6 units; tunnels (s10) | High |
| `mattiadelfranco/team-buddies-revival-pc` `runtime/battle_mouse.cpp` | Unit memory layout: state, target, team, vehicle, facing, held buttons | High (active code) |
| `mattiadelfranco/team-buddies-revival-pc` `runtime/online_view.cpp` / `six.cpp` | Team/base addresses; unit→team→base linkage; kill rows | High |
| `mattiadelfranco/team-buddies-revival-pc` `docs/TBMAP_FORMAT.md`, `docs/CUSTOM_LEVELS.md`, `CHANGELOG.md` | Computer-team support, team-field semantics for turrets, 6-team limits | High |
| Personal knowledge of observed gameplay | Behaviour such as Buddy following, crate collection, base guarding, class roles | Medium (no direct recording captured) |
| Ghidra decompiled dumps in level editor | Raw MIPS functions; not symbolised, so specific AI decision functions could not be isolated | Low for AI specifics |

No locally existing level-editor documentation or application source was present in the project repository before this research; the analysis is based on the external reverse-engineering repositories above.

---

## 1. Buddy following and squad commands

### Directly observed behaviour

- In single-player and offline/online battles with human players, every non-human team is controlled by the engine.
- The active Buddy for a human player can give orders: observed behaviour includes a following Buddy picking up crates, building weapons, and fighting nearby enemies.
- `TB_SIX_AUTO=1` in the PC-port test harness makes "players 3 to 6 walk and fight by themselves"; `TB_SIX_AUTO=2` makes "all six chase each other" (`runtime/six.cpp`). This confirms the engine can drive any slot, not only AI teams, and that squads act as teams rather than as individual decision-makers.

### Data structures or scripts found

- Human player input is mapped to a unit controlled by the view: `links()` → view → camera → player → unit pointer (`runtime/online_view.cpp`).
- Unit struct offsets observed in `runtime/battle_mouse.cpp`:
  - `+0` unit pointer.
  - `+608` `UNIT_STATE` (flags including `STATE_STRAFE 0x0010`).
  - `+616` `UNIT_TARGET`.
  - `+792` `UNIT_TEAM`.
  - `+808` `UNIT_VEHICLE`.
- Team struct: `TEAMS = 0x800BAC58`, stride `228`; team `+216` points to its base (`runtime/online_view.cpp`).
- No explicit "squad command" packet or order list was found in the PC-port protocol; AI behaviour appears to be entirely local engine state.

### Inferred algorithm

- Each computer-controlled unit runs a per-frame behaviour update inside ENG/GAME overlays.
- A unit has a target unit at `+616`; when `R1` is conceptually held the engine locks the target and turns the unit to face it (`mouse_aim_target` logic).
- For human teammates, the game translates controller input into the same unit fields (`UNIT_DIR`, `UNIT_PAD_DIR`, `UNIT_FACING`, `UNIT_HELD` buttons) used by AI units.

### Unknowns and proposed experiments

- Unknown: whether human squad commands (e.g. "follow", "attack", "stay") exist as explicit state bits, or whether following is purely positional/contextual.
- Unknown: the exact data that decide which Buddy is "controlled" by a player and which are AI-controlled teammates.
- Proposed experiment: dump unit struct flags across several frames while issuing squad commands in DuckStation to locate command-response fields.
- Proposed experiment: set up an offline 2-player battle with one human team and compare `UNIT_STATE`/`UNIT_TARGET` values for the human-controlled Buddy vs. the computer teammate.

---

## 2. Buddy roles and class-specific behaviour

### Directly observed behaviour

- Eight playable Buddy types exist: COMMANDO, ST, KUNGFU, MEDIC, STEALTH, SUPER, ESKIMO, LEGION (`docs/FORMATS.md`, `BIND 0958` catalog).
- Different Buddies differ visually, in starting weapon, and in special attributes (e.g. MEDIC heals, STEALTH becomes invisible, LEGION has heavy armour, KUNGFU has melee).
- Classes are stored as unit type IDs 0–7 in the 62-entry catalog.

### Data structures or scripts found

- Unit stats live in `BIND 0958` as `ST<NAME>.BIN` files, one per catalog slot. The PC port can override per-map `units/ST<NAME>.BIN` (`docs/TBMAP_FORMAT.md`).
- The level editor notes the resource IDs for buddy models are `id + 0x3ed / 0x3e5` → DAT model (`docs/EDITOR_PLAN.md`).
- Config bundle `BIND 0953` contains `BUDDIES.BIN`, `ACTION.BIN`, `PERCEPT.BIN`, `ATTITUDE.BIN`. These tables likely encode class attributes and AI thresholds, but their record layouts are **not documented** in the available source.
- `runtime/big_pad.cpp` notes `TOYS.BIN` records: `+4` class, `+8` index-in-class (24-byte records).

### Inferred algorithm

- Class identity is resolved through `TOYS.BIN` class/index and the matching `ST*.BIN` stats.
- AI behaviour differences (e.g. MEDIC seeking wounded allies) are presumably selected by the `ACTION`/`PERCEPT`/`ATTITUDE` rows associated with each unit type, but the exact mapping is unknown.
- The engine uses a fixed-capacity pool for "buddies, humans, mechs" (9 slots in vanilla, lifted to 24 by the PC-port patch). Class type does not change pool membership.

### Unknowns and proposed experiments

- Unknown: exact byte layout of `BUDDIES.BIN`, `ACTION.BIN`, `PERCEPT.BIN`, `ATTITUDE.BIN`.
- Unknown: whether class-specific AI (healing, stealth, melee charge) is hard-coded or table-driven.
- Proposed experiment: dump `BIND 0953` member files and reconstruct record sizes by cross-referencing with known unit counts (62 buddies, 84 vehicles, etc.).
- Proposed experiment: play a Battle vs Computer match with only MEDIC/LEGION/stealth units and log health changes / visibility flags to infer class mechanics.

---

## 3. Enemy target selection and combat behaviour

### Directly observed behaviour

- AI units acquire a target; `UNIT_TARGET` at offset `+616` stores a pointer/ID.
- When a target is locked and `R1`/attack is active, the unit faces the target (`runtime/battle_mouse.cpp`).
- The PC-port "aim assist" setting toggles whether the engine searches for a target (`battle_mouse.cpp`: `AIM_NO_ASSIST 0x4000` disables the search).
- `mouse_aim_target` returns the original target when locked, otherwise returns a new target if aim assist is on.

### Data structures or scripts found

- Unit memory layout from `runtime/battle_mouse.cpp`:
  - `+18` `UNIT_FACING`, `+22` `UNIT_FACING2`.
  - `+62` `UNIT_WALK`.
  - `+80` `UNIT_FLAGS`, `+264` `UNIT_FLAGS2`.
  - `+572` `UNIT_CARRIES`, `+586` `UNIT_HELD`, `+588` `UNIT_PRESSED`, `+590` `UNIT_DIR`, `+594` `UNIT_PAD_DIR`.
  - `+608` `UNIT_STATE`, `+616` `UNIT_TARGET`, `+668` `UNIT_DOWN`, `+792` `UNIT_TEAM`, `+808` `UNIT_VEHICLE`.
- `UNIT_HELD` uses PlayStation button bits: `HELD_R1 = 0x0008`, `HELD_R2 = 0x0100`.

### Inferred algorithm

- Every active unit evaluates potential targets each frame (or at a fixed cadence).
- Target selection likely considers:
  - Team/alliance membership (allies excluded).
  - Distance (nearest enemy).
  - Line-of-sight (terrain/collision).
- Once a target is chosen it is written to `UNIT_TARGET`; the unit turns to face it and triggers the weapon firing logic.
- The same fields are reused for human-controlled units when aim assist or lock-on is active.

### Unknowns and proposed experiments

- Unknown: target selection priority (nearest, lowest health, attacking ally, objective carrier, etc.).
- Unknown: range thresholds, field-of-view cone, and whether target switching has hysteresis.
- Unknown: whether the engine distinguishes " Buddies" from "animals" or "mission objectives" for targeting.
- Proposed experiment: instrument the ENG overlay function at `0x80057E74` (the search-for-target function referenced in `battle_mouse.cpp`) in DuckStation to log candidates and chosen target.
- Proposed experiment: compare `UNIT_TARGET` in a 1v1 match when the player stands still vs. when another AI walks into view.

---

## 4. Patrol routes and scripted behaviour

### Directly observed behaviour

- Some levels contain placed units (PLD section 6) that are only seen in Capture and story missions (`docs/FORMATS.md`).
- Animals/civilians walk pre-defined routes (PLD section 16). These routes are listed in the editor as "Routes walked by" specific s6 units (`web/js/paths.js`).
- Routes can be looped (`open = 0`) or have an endpoint that does not connect back (`open = 1`).
- Waypoint records carry a direction vector and distance to the next point, suggesting the engine uses them for smooth following (`docs/FORMATS.md`).

### Data structures or scripts found

- PLD section 6 (`s6`) placed units: `{u8 type, u8 side|route, s16 x, s16 z}`.
  - High byte of `side|route` selects the route from PLD section 16; `0` = none.
- PLD section 16 (`s16`) routes:
  ```
  u32 n
  per route: u32 open, u32 m, then m × 12-byte waypoints
  ```
- Waypoint record (12 bytes):
  - `0–1` x, `2–3` z (world units from map centre).
  - `4–5` direction x, `6–7` direction z (mean outward normals; `4096 = 1`).
  - `8–11` distance to next point (`46340` for last point of non-loop).
- PLD section 7 obstacle outlines are used to steer units around collision (`docs/FORMATS.md`, `tools/tb_walls.py`).

### Inferred algorithm

- At load, each s6 unit reads its route index from the high byte of `side|route`.
- During gameplay the unit advances along waypoints; it computes the shorter path around a closed loop using recorded distances.
- Direction fields are used to orient the unit smoothly toward the next waypoint.
- For animals/civilians (class 1 in `TOYS.BIN`), route following is the default behaviour unless an event/script overrides it.

### Unknowns and proposed experiments

- Unknown: whether Buddies ever use s16 routes in normal multiplayer battles ( PLD `s6` is present in only 34/45 levels and used mainly for Capture/story).
- Unknown: exact speed interpolation, wait times, and reaction when the route is blocked.
- Proposed experiment: load a Capture map, identify an s6 unit, and watch its position relative to its route waypoints to measure speed and cornering.
- Proposed experiment: move an s6 unit's route far from its spawn in the level editor and rebuild the ISO; observe whether it walks to the route or teleports.

---

## 5. Navigation, walkability, and path data

### Directly observed behaviour

- The `.PTH` file is a 128×128 half-tile AI walkability grid. Bit `0x10` marks a cell as blocked for the AI (`tools/tb_level.py`, `web/js/aiwalk.js`).
- The player ignores the PTH grid; movement uses real terrain. This explains why edited terrain can feel fine for the player but break AI pathfinding (`docs/EDITOR_PLAN.md`).
- The level editor regenerates PTH blocked cells from steep slopes using the same algorithm as the PC port (`tools/tb_walls.py`).

### Data structures or scripts found

- `.PTH` layout (`tools/tb_level.py`):
  - 16 384 bytes: 128×128 `u8` cells.
  - Bit `0x10` = no-go for AI.
  - Trailing 32 bytes (112 bytes on entry `0543`) are an unknown footer.
- PLD section 7 obstacle outlines are built as follows (`tools/tb_walls.py`):
  - Start from seeds (bases' half-cells) or every walkable cell if no seeds.
  - Flood-fill with 4-neighbour connectivity to determine reachable cells.
  - Trace the border between reachable and blocked cells.
  - Emit a wall 64 units inside the obstacle (CL2) and an avoidance outline 384 units out on the free side (PLD s7).
- `.CL2` stores per-obstacle vertex rings with normals and spatial sector lists.
- `web/js/aiwalk.js` notes that small non-zero values (`2`, `3`, `5`) in PTH cells are "vanilla AI hints (preferred lanes/POIs)" but the encoding is unknown.

### Inferred algorithm

- AI pathfinding is grid-based on the 128×128 half-tile PTH.
- A unit can only enter cells whose blocked bit is clear.
- Obstacle outlines (PLD s7) provide steering vectors: the unit walks around objects by following the 384-unit-offset outline.
- Collision walls (CL2) physically block movement for all entities; the AI outline is a softer steering guide.
- The engine likely uses a simple A* or flood-fill with the PTH grid, possibly with small hint values biasing lane/POI preference.

### Unknowns and proposed experiments

- Unknown: exact pathfinding algorithm (A*, Dijkstra, waypoints-only, etc.).
- Unknown: semantics of PTH values other than bit 16; the editor preserves them untouched.
- Unknown: how units navigate toward moving targets (crate zones, enemies, vehicles) vs. static waypoints.
- Proposed experiment: instrument FUN_80081ddc (the s7 consumer referenced in `docs/FORMATS.md`) in DuckStation to log when a unit queries an outline and which waypoint it chooses next.
- Proposed experiment: create a custom map with a narrow corridor whose PTH blocked bit is toggled; measure whether AI units reroute or get stuck.

---

## 6. Base defence and team alliances

### Directly observed behaviour

- Each team owns a base. The base→team link is dynamic: a base takes the team of the nearest PLD s0 spawn/capture pad, and a spawn's team owns the nearest base (`docs/FORMATS.md`).
- Automatic turrets placed on the map fire at enemies but spare their own team and that team's allies. Before the ENG patch, turrets were always assigned to an AI base because player bases were not owned at load time (`docs/FORMATS.md`, PC-port changelog).
- The mission script type 8 record encodes alliances: lists of enemies and allies per team.
- Computer teams set up defences around their pad; the PC-port changelog notes "computer's teams set theirs around their pad, three at most".

### Data structures or scripts found

- Team struct (`runtime/online_view.cpp`): `TEAMS = 0x800BAC58`, stride `228`; `+216` = base pointer.
- Base struct (`runtime/online_view.cpp`): `BASE = 0x801166A0`, stride `328`; `+320` = last-hit clock.
- Base ownership update (`docs/FORMATS.md`): nearest s0 spawn wins.
- Turret extra-list records get team from the high nibble of rotation (ENG patch) or nearest base in vanilla.
- Mission script type 8 (`docs/FORMATS.md`): alliances record — `n enemies`, `n allies`, team, flags, and lists.
- Team capacity: 6 roster members per team, 9 (vanilla) / 24 (patched) pool slots for buddy/human/mech units.

### Inferred algorithm

- Defence behaviour: AI teammates return to or remain near their base (`home posts`, PLD s15) when no enemy is near; they advance to `forward posts` (PLD s14) to engage.
- The engine computes distance to nearest home/forward post and assigns waiting Buddies to unclaimed posts (`docs/FORMATS.md`).
- Alliance table from the mission script excludes allied teams from damage and target selection.
- Base-attack detection in the PC port checks `NOW - base[320] < 200` ticks to turn the radar red (`runtime/online_view.cpp`).

### Unknowns and proposed experiments

- Unknown: exact triggers that switch AI between "attack", "defend", and "patrol".
- Unknown: how `forward posts` and `home posts` interact with crate collection and objective pursuit.
- Unknown: whether AI will retreat when wounded or when outnumbered.
- Proposed experiment: create a custom map with a single base and watch AI Buddy distribution around the base vs. enemy base over time.
- Proposed experiment: log `UNIT_TARGET` and position relative to PLD s14/s15 posts to classify states.

---

## 7. Vehicle behaviour

### Directly observed behaviour

- Vehicles appear from crate recipes, from hidden weapon crates, or placed on the map via the PND extra list.
- A unit enters a vehicle by walking up to it; `UNIT_VEHICLE` at offset `+808` stores the vehicle pointer.
- Vehicles have their own physics and firing logic; mounted units are not targetable as infantry.
- The PC-port test harness can spawn "a tank that follows the toys" from a placed record (`placed_tank.cpp`).

### Data structures or scripts found

- Vehicle pool: 16 slots (`runtime/six.cpp` / `docs/FORMATS.md`).
- `VEHICLES.BIN` (84 × 176-byte records), model pointer at `+72` (`docs/FORMATS.md`).
- PND extra-list vehicles/turrets are 20-byte records; the last `u16` selects either the recipe vehicle (`1`), a vehicle index (`256 + n`), or the nearest-base team (`0`) (`docs/TBMAP_FORMAT.md`).
- At most 8 vehicles/turrets can load in a battle; the ninth causes the game to stay on the battle screen (`docs/FORMATS.md`).
- Unit struct `UNIT_VEHICLE = 808` (`runtime/battle_mouse.cpp`).

### Inferred algorithm

- When a unit enters a vehicle, its infantry update is suspended and the vehicle's update drives movement/projectiles.
- AI can enter nearby vehicles; a computer team will drive vehicles it obtains toward enemies or objectives.
- Vehicle selection for placed "tank follows toys" records is resolved after crate recipes are known so the model matches the current battle toys.

### Unknowns and proposed experiments

- Unknown: exact AI decision to enter/exit a vehicle and whether it considers driver class/skill.
- Unknown: whether AI passengers use mounted weapons or only drivers do.
- Unknown: pathfinding for vehicles — whether they use PTH, CL2, or a coarser grid.
- Proposed experiment: place an empty vehicle between two AI teams in a custom map and observe which team claims it and how it is used.
- Proposed experiment: log `UNIT_VEHICLE` transitions and correlate with distance to nearest enemy vehicle.

---

## 8. Interaction with crates, weapons, and objectives

### Directly observed behaviour

- Crate zones (PLD s3) define where crates fall; the nearest zone with crates attracts AI Buddies (`docs/FORMATS.md`).
- Crates stack on pads; recipes produce weapons, Buddies, vehicles, or power-ups depending on `TOYS.BIN` class.
- Hidden weapon crates (PLD s2) and black crates dropped by mission rules contain specific toys.
- AI Buddies collect crates, carry stacked crates, and build the resulting recipe at their team's pad.

### Data structures or scripts found

- Crate struct offsets (`runtime/battle_mouse.cpp`):
  - `+80` flags, `+108/112` position, `+184` state, `+192` kind (`21` = crate), `+196` stacking pad (`NO_PAD = 0xFACEFACE`), `+232` holder.
- Pad struct: 328 bytes; a team's pad pointer is at `team + 216`.
- Crate recipes: `M_CRATECONTENTS.BIN` / `*_BT_*.BIN` (6 pairs of `u16` normal/mega toy IDs) (`docs/FORMATS.md`).
- Crate zone rows in `LEVELS.BIN`: `[init0, init1, start0, start1, end0, end1, rate0, rate1, max0, max1]` per zone.
- Mission script rules can start/stop zones, drop crates, send units, change ownership, etc. (`docs/FORMATS.md`).
- `TOYS.BIN` record: `+0` class, `+4` index-in-class, used by `big_pad.cpp`/`hidden_toys.cpp`.

### Inferred algorithm

- AI evaluates crate attraction:
  - Walk to nearest PLD s3 zone with available crates.
  - Pick up crates; if carrying enough/stack matches a recipe, return to own pad.
  - Place crates on pad; the recipe resolves via the battle's current `*_BT_*.BIN` table.
- When the resulting toy is a weapon/power-up and inventory is full, it leaves health/ammo instead.
- When the toy is a Buddy and team has fewer than 6 members, it spawns a new team member.
- Mission-scripted objectives use sensors (mode 6 for capture pens/bomb-ball goals) and conditions to track progress.

### Unknowns and proposed experiments

- Unknown: the exact AI priority between collecting crates, attacking enemies, defending base, and pursuing objectives.
- Unknown: whether AI plans multi-crate recipes ahead or only reacts to immediate pad contents.
- Unknown: how AI handles contested crate zones (wait, fight, or switch zones).
- Proposed experiment: set up a 2-team custom map with one central crate zone and log unit positions to compare AI crate-seeking vs. combat engagement.
- Proposed experiment: modify a `*_BT_*.BIN` recipe to build a vehicle and watch whether AI prioritises building it over weapons.

---

## Overall confidence and gaps

**High confidence:**
- Unit, team, base, crate, and vehicle memory layouts.
- PLD sections 0, 3, 6, 7, 10, 14, 15, 16 and their relationships.
- PTH grid semantics (bit 16 blocked, small values are hints).
- Collision/walkability regeneration algorithm in `tb_walls.py`.
- Team/base ownership and mission-script alliances.

**Medium confidence:**
- Exact meaning of unit state bits beyond the documented `STATE_STRAFE` and button bits.
- Class-specific behaviour being table-driven through `BUDDIES`/`ACTION`/`PERCEPT`/`ATTITUDE` tables.
- AI crate-seeking and base-defence logic using `forward/home` posts.

**Low confidence / unknown:**
- Specific byte layouts of `BUDDIES.BIN`, `ACTION.BIN`, `PERCEPT.BIN`, `ATTITUDE.BIN`.
- Exact target-selection scoring function (distance, health, threat, objective).
- Pathfinding algorithm and use of PTH hint values.
- Conditions for AI to enter/exit vehicles.
- Whether explicit squad commands exist beyond contextual follow behaviour.

## Proposed next experiments (ordered)

1. **Dump BIND 0953 AI tables.** Use the level-editor setup with a real disc to extract `BUDDIES.BIN`, `ACTION.BIN`, `PERCEPT.BIN`, `ATTITUDE.BIN` and reconstruct their record layouts by cross-referencing with the 62 unit types.
2. **Memory watch on `UNIT_TARGET`.** In DuckStation or the PC port, log `UNIT_TARGET` and `UNIT_STATE` for every AI unit across a full Death Match to build a target-acquisition state machine.
3. **Custom PTH experiment.** Build a level with a maze whose PTH blocked bits are toggled; observe AI routing and measure stuck/incorrect behaviour.
4. **Class-only battle.** Run a battle where each team is limited to one class (e.g. all MEDIC) and record health/behaviour to isolate class-specific AI.
5. **Vehicle claim test.** Place neutral vehicles at varying distances from two AI teams and record which units enter them and under what conditions.
6. **Forward/home post tracking.** Correlate unit positions with PLD s14/s15 posts to determine when AI uses each post.

## Notes on remake implementation

- The remake should not hard-code AI behaviour before the AI tables are understood.
- A reasonable interim implementation can use the documented unit/team/base/crate structures and emulate the observed high-level behaviours (follow, seek crates, attack nearest enemy, return to base) while clearly flagging them as remake decisions rather than verified original algorithms.
- Any class-specific behaviours introduced by the remake should be documented in `research/decisions.md`.
