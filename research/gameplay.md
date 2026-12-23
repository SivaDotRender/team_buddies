# Gameplay Research — Team Buddies

This document reconstructs the in-match gameplay loop of the original
PlayStation *Team Buddies* and separates verified original behaviour from
proposed remake UX. Exact numeric values (speed, damage, cooldowns, HP) are
omitted unless they come from the reverse-engineering sources referenced here.

## Sources

- Wikipedia, *Team Buddies* article — high-level description of modes and
  core mechanics (`https://en.wikipedia.org/wiki/Team_Buddies`).
- `teambuddies-level-editor/docs/FORMATS.md` — reverse-engineered level
  formats, crate recipes, ground types, base/pad ownership, unit pools, and
  mission scripts
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/docs/FORMATS.md`).
- `teambuddies-level-editor/tools/tb_level.py` — unit catalog and map index
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/tools/tb_level.py`).
- `teambuddies-level-editor/web/js/statics.js`, `names.js` — readable names
  for maps, turrets, objects
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/tree/main/web/js`).
- `team-buddies-revival-pc/docs/PLAYING.md` — PC-port controls, online flow,
  menu flow, and rule options
  (`https://github.com/mattiadelfranco/team-buddies-revival-pc/blob/main/docs/PLAYING.md`).
- `team-buddies-revival-pc/docs/TBMAP_FORMAT.md` — custom-level format that
  exposes crate recipes, power-ups, pad sizes, and battle rules
  (`https://github.com/mattiadelfranco/team-buddies-revival-pc/blob/main/docs/TBMAP_FORMAT.md`).
- `teambuddies-level-editor/tools/levelgen/extras.py` — power-up names,
  turret names used by the generator
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/tools/levelgen/extras.py`).

## Executive summary

*Team Buddies* is a squad-based arena action game. Each human player controls
one team (a colour). A team owns a base building and a stacking pad. Crates
fall from the sky into crate zones; buddies collect crates, carry them to their
pad, and stack them in specific shapes to build weapons, additional buddies,
vehicles, or turrets. The goal depends on the battle type: eliminate enemies
(Deathmatch), hold capture points (Domination), steal animals (Capture), or
score with an exploding ball (Bomb Ball).

## 1. Player controls

### Original PlayStation mapping (from PC-port players' guide)

The PC port documents the original PlayStation buttons and provides a modern
keyboard fallback.

| Action | PlayStation | PC *Modern* keys | PC mouse |
|---|---|---|---|
| Move | D-pad | `W` `A` `S` `D` / arrows | — |
| Fire / pick up / drop or throw crate | `□` | `F` | Left button |
| Break crate / get in or out of vehicle / taunt | `○` | Left Shift | Double right-click, back button |
| Lock on / walk without turning (hold) | `R1` | `E` | Right button |
| Jump | `✕` | Space | — |
| Switch buddy | `△` | `Q` | Wheel turn or press |
| Give orders | `L1` | `R` | Forward side button |
| Build (tap = choose, hold = free build) | `L2` | `B` | Build boxes |
| Binoculars | `R2` | `V` | — |
| Rotate view (camera) | `Select` | `C` | — |
| Pause | `Start` | `Esc`/`Enter` | — |

Evidence:
- PC port `docs/PLAYING.md` "Controls" section.
- Confidence: high for PlayStation mapping; high for PC-port mapping.

### Build/menu controls

- `L2` (or the on-screen build boxes in the PC port) cycles through the
  available crate-pile recipes and toggles "free build" so the AI teammates
  build on their own.
- `R` (orders) gives context-sensitive commands to AI-controlled buddies.
- Evidence: PC port docs; confidence: high.

## 2. Movement, movement states, and terrain

### Ground types and movement modifiers

The `.PTH` file stores a 128×128 surface-type grid. The engine reads the type
under each unit. Measured speeds on the European disc:

| Type | Ground | Walk speed (tiles / 10 ticks) | Effect |
|---|---|---|---|
| 0 | plain | 2.0 | normal |
| 1 | ice | — | buddy starts slowly, then slides |
| 2 | snow / sand | 1.4 | slower |
| 3 | water | 2.0 (plain) | puts out a burning unit |
| 4 | lava | — | burns: dead in about 8 seconds |
| 5 | mud | 0.96 | slower |
| 6 | — | — | hardly any grip; no level uses it |
| 7 | poison | — | behaves like lava |
| 8 | — | ~plain | a few cells in some maps |

Evidence:
- `FORMATS.md` "Ground types" table.
- Confidence: high for measured speeds on plain/snow/mud; medium for lava
  duration (measured, not derived from a formula).

### Known player states

- **Standing / walking** — D-pad/stick movement.
- **Carrying a crate** — movement may be reduced; crate can be dropped or
  thrown.
- **Jumping** — `✕` / `Space`.
- **Lock-on walking** — holding lock-on lets the buddy walk without turning
  toward the camera/aim.
- **In a vehicle** — vehicle controls apply; some vehicles have a mounted
  weapon and a separate turret rotation (e.g., tanks).
- **Aiming / firing a weapon** — the current weapon is held and fired with
  `□` / `F`; some weapons have a reload or cooldown period.
- **Dead / respawning** — see section 7.

Evidence for state list: control mapping plus observational gameplay records.
Confidence in state names: high. Confidence in exact transition rules:
medium/low for states not explicitly documented.

### Crate interaction while moving

A crate can be:
- **Picked up** when empty-handed and near it.
- **Carried** one at a time.
- **Dropped** or **thrown** toward the facing direction.
- **Stacked** on the team's pad in a specific arrangement.
- **Broken in place** with the Break button to release its content immediately.

Evidence: Wikipedia and PC-port controls; confidence: high.

## 3. Buddy classes, attributes, and abilities

### Unit catalog (s6 types 0–7)

The first eight entries of the 62-entry unit catalog are the playable buddy
classes (`tools/tb_level.py::S6_NAMES`):

1. `Commando`
2. `Trooper`
3. `Kung Fu`
4. `Medic`
5. `Stealth`
6. `Super Buddy`
7. `Eskimo`
8. `Legionnaire`

There are also "super" variants for some classes that reuse the same model.
The `SUPER_BUDDIES` table maps super toy IDs back to plain IDs
(`tools/tb_toys.py`: `{36:0, 37:33, 38:31, 39:5, 40:4, 41:3, 42:1, 43:2}`).

### Attributes / abilities

- The unit catalog gives names and model references; **stat differences and
  special abilities are not documented** in the public reverse-engineering
  sources.
- Community gameplay suggests classes differ in health/speed and that some
  classes (e.g., `Medic`) may carry support functions, but this has not been
  verified from `ST*.BIN` stat files.

Evidence:
- Names/model entries: `tools/tb_level.py`, `FORMATS.md` "Units".
- Confidence in names: high. Confidence in stats/abilities: low.

## 4. Crate collection, carrying, placement, and stacking

### Crate sources in a battle

- **Crate zones** (`PLD` section 3, `LEVELS.BIN` rows) are map regions where
  crates fall from the sky.
- Each zone has two streams: stream 0 = **red** (normal) crates, stream 1 =
  **blue** (mega) crates.
- Zones have per-map timers: initial drop count, first drop time, interval,
  end time, and max crates waiting in the zone.
- **Timed power-ups** (`PLD` section 12, `LEVELS.BIN`) drop fixed or random
  power-up toys on a timer.
- **Hidden weapon crates** (`PLD` section 2) place vehicles/weapons on the map
  at start.
- **Black crates** can be dropped by mission-script rules; they are oversized
  and contain pre-chosen toys.
- Objects (trees, buildings) can be destroyed and may leave health or ammo.

Evidence:
- `FORMATS.md` sections "Crate zones", "s2 — hidden weapon crates", "s12 —
  timed power-ups", "Static objects".
- Confidence: high.

### Red vs. blue crates

- Most crates are red-bordered.
- A blue-bordered crate is the **mega** crate.
- Adding **one** blue crate to a pile is enough to build the upgraded toy for
  that pile.

Evidence:
- `FORMATS.md` "Crate recipes": "one blue (mega) crate in the pile is enough
  for the second."
- Confidence: high.

### Stacking on the pad

- Each team has a 2×2 stacking pad by default.
- The PC port supports optional 3×3 pads (`TBMAP_FORMAT.md` `pad_size`).
- Placing crates in specific shapes on the pad builds the corresponding item:

| Pile shape | Approx. crate count | Usual output class |
|---|---|---|
| 1 crate | 1 | light weapon |
| 2 side by side | 2 | weapon |
| 2 stacked | 2 | buddy |
| 4 flat | 4 | heavy weapon |
| 4 as a wall | 4 | buddy |
| 8 cube | 8 | vehicle / turret |

Evidence:
- Wikipedia gameplay description.
- `FORMATS.md` "Crate recipes".
- `recipes.js::PILES` in the level editor.
- Confidence: high.

### Starting equipment

At the start of a battle, teams are equipped from the crate recipes themselves:
- **1-crate recipe** gives the team's starting weapon.
- **2-stacked recipe** (and sometimes 4-wall recipe) gives starting buddies.
- Evidence: `FORMATS.md` "The red toy of some piles is also what a battle's
  teams start with..." Confidence: high.

## 5. Crate build recipes (intermediate)

A full treatment is in `weapons.md`. In short:
- Recipes are stored per area/mission in `N_CRATECONTENTS.BIN` / `BT_*_AREA.BIN`
  files and are selected before the battle (`BATTLE SELECT`'s TOYS row or a
  custom map's `crates` field).
- Each pile returns either a **normal** toy or an **upgraded/mega** toy if the
  pile contains a blue crate.
- Recipes produce weapons, buddies, vehicles/turrets, or power-ups depending
  on the toy class.

## 6. Weapon firing, projectiles, damage, and reload

Verified facts:
- Weapons and projectiles are authored in `WEAPONS.BIN` and `PROJECTILES.BIN`
  (`FORMATS.md`).
- Different weapons have different ammo, fire modes, and some are explosive.
- Tanks can fire shells that destroy trees and drop health pickups (Wikipedia
  screenshot caption).
- Lock-on aims at a target and some weapons (e.g., rocket launchers) may
  home or arc.

Unknowns:
- Exact damage values, fire rates, projectile speeds, blast radii, and reload
  times are not documented in the public reverse-engineering work reviewed.
- Evidence: `WEAPONS.BIN` existence and observational gameplay. Confidence in
  existence: high. Confidence in values: low.

## 7. Vehicles and their controls

### Vehicle availability

- A battle has a hard internal load cap of **8 vehicle/turret kinds**.
- Each crate-pile recipe that builds a vehicle/turret, each placed vehicle on
  the map, and each hidden-crate toy that is a vehicle consumes one of those
  slots. Beyond 8 the battle will not load (European disc measurement).
- Vehicle models are DAT entries `1120 + vehicle index`.

Evidence:
- `FORMATS.md` "Crate recipes" and "Static objects".
- `statics.js::MAX_VEHICLES`.
- Confidence: high.

### Vehicle controls

- Get in/out uses the "Break / use" button (`○` on PlayStation, `Left Shift`
  on PC).
- Directional movement is vehicle-specific; some vehicles have a turret that
  can be aimed independently (tanks: `R1` + left/right turns the turret, per
  PC port docs).
- Some vehicles can carry crates; most carry two, larger vehicles and the golf
  cart carry three (Wikipedia).
- Confidence: high for get-in/out button; medium for cargo capacity; low for
  detailed handling differences.

### Turrets vs. vehicles

- Turrets are placed on the map; a buddy can climb on and manually operate a
  turret, or the turret can be set to fire automatically (`auto`).
- Known turret types from the level generator: `cannon`, `gatling`, `homing`,
  `flame`, `ice`, `laser`, `fourpack`, `deathray`
  (`tools/levelgen/extras.py::TURRETS`).
- Auto-turrets belong to the nearest team's base and spare allies.
- Evidence: `LEVELGEN.md`, `extras.py::TURRETS`; confidence: high.

## 8. Health, death, respawning, and invulnerability

### Health and pickups

- Buddies have a health bar (pods drawn at the HUD).
- **Health** and **ammo** pickups exist as toys 62 (`SUGAR`) and 63 (`AMMO`).
- Destroying trees or other objects can leave health or ammo (`STATICS.BIN`
  drops).
- Power-up toys include `shield`, `base repair`, `jet pack`, `rocket boots`,
  `teleporter`, `super vision`, etc.

Evidence:
- `tools/tb_toys.py::ICONS` and `tools/levelgen/extras.py::POWERS`.
- `FORMATS.md` "Static objects".
- Confidence: high in names; medium in exact effects.

### Death and respawning

- Buddies die when their health reaches zero.
- In **Deathmatch**, a team is eliminated when all its members are destroyed.
- In **Domination**, a team cannot be eliminated; if all members are
  destroyed, a new lowest-tier unit spawns at the team's stacking pad, armed
  with the lowest weapon if the pad is deactivated.
- In **Bomb Ball**, each team starts with three armed members and respawns a
  replacement shortly after death.
- Destroying a team's **base building** disables its stacking pad so the team
  cannot create new weapons or members. Whether it also blocks auto-respawns
  depends on the mode (see Domination note above).

Evidence:
- Wikipedia "Deathmatch", "Domination", "Bomball" sections.
- `FORMATS.md` base/pad notes.
- Confidence: high for modes with respawn; medium for exact Domination respawn
  weapon rules.

### Invulnerability

- No direct evidence was found for post-respawn invulnerability frames.
- Common in arena games but should be treated as **unverified**.

## 9. Base construction, defence, and destruction

### Base and pad relationship

- Each team starts with a base building (`BSE_*`) and a stacking pad.
- The base-building instance and the pad are owned by the nearest team
  (`FORMATS.md` "Base ownership → team").
- Pads are recoloured at runtime; blue means unowned.

### Effects of base destruction

- The stacking pad can no longer be used.
- New team members cannot be created via crate stacking.
- A team without a base must rely on dropped weapons/crates or can steal from an
  enemy pad while it is opening.
- Destroying the enemy base is therefore a high-priority objective.

Evidence:
- Wikipedia gameplay section.
- `FORMATS.md` "Base ownership → team".
- Confidence: high.

### Defence options

- **Turrets** can defend a base (placed manually or auto).
- **Auto-turrets** must be far enough from enemy bases to be fair; the level
  generator rejects them within 14 tiles of an enemy base
  (`extras.py::NEAR`).
- Evidence: `LEVELGEN.md` and `extras.py`; confidence: high.

## 10. Game modes, teams, objectives, and victory conditions

### Battle types

| Mode | Objective | Win condition | Teams/respawn notes |
|---|---|---|---|
| **Deathmatch** | Eliminate all enemy members | Last team with any member alive wins | No auto-respawn; team eliminated when all members dead |
| **Domination** | Capture and hold domination points (ankhs, trees, etc.) | First to required points, or highest score when time runs out | Teams cannot be eliminated; members respawn |
| **Capture** | Steal enemy animals and return them to your pen | Points per capture (10 points + 5 bonus if your animal remains) | Animals must be stunned first; respawn rules apply |
| **Bomb Ball** | Carry an explosive grey ball through enemy goalposts | Points for throwing through goalposts; bonus for explosion in goal area | Each team has three armed members that respawn |

Evidence:
- Wikipedia "Multiplayer" section.
- PC port `PLAYING.md` "Picking the battle".
- `TBMAP_FORMAT.md` battle-types list.
- Confidence: high.

### Optional rules

- The PC port exposes host options for **radar visibility**, **enemy health/
  buddy visibility**, and **match duration/score limit**. These are presented
  as launch/waiting-room choices.
- Original PlayStation options are not fully documented but likely include time
  limit and score limit selected in `BATTLE SELECT`.
- Confidence: high for PC port; medium for original.

## 11. Multiplayer-specific rules

See `multiplayer.md` for player counts, team sizes, join/start flow, map
selection, and end-of-match behaviour.

## 12. What is verified vs. proposed

### Verified
- Squad + base + crates + recipes core loop.
- PlayStation and PC-port control mappings.
- Ground-type movement modifiers.
- Eight buddy-class names.
- Crate zones, red/blue crates, stacking shapes, and build outputs.
- Four battle types and their victory conditions.
- Base destruction disables the stacking pad.
- Vehicle/turret cap of 8 kinds per battle.

### Unverified / remake proposals
- Exact weapon/projectile stats.
- Exact class stats and unique abilities.
- Post-respawn invulnerability timing.
- Whether the original game supported 3×3 pads (PC-port addition).
- Whether post-match rematch flow existed in the original.
- Modern UX proposals (lobby state machine, host migration, session codes, etc.)
  belong in `session-lobby.md`.
