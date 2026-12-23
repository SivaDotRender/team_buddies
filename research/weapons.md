# Weapons, Vehicles, and Crate Recipes — Team Buddies Research

This document focuses on what crates build, how recipes are selected, and
what is known about the resulting weapons, vehicles, turrets, and power-ups.
Exact damage/fire-rate numbers are **not** invented; only catalogues and
behaviours documented in the available reverse-engineering sources are
included.

## Sources

- Wikipedia, *Team Buddies* — light/heavy weapon and vehicle distinction
  (`https://en.wikipedia.org/wiki/Team_Buddies`).
- `teambuddies-level-editor/docs/FORMATS.md` — `CRATECONTENTS.BIN` recipe
  layout, `TOYS.BIN` classes, `WEAPONS.BIN`/`PROJECTILES.BIN` existence,
  vehicle cap, turret/vehicle placement rules
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/docs/FORMATS.md`).
- `teambuddies-level-editor/tools/tb_toys.py` — toy classes, icon names, model
  entries, battle-set loader
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/tools/tb_toys.py`).
- `teambuddies-level-editor/tools/levelgen/extras.py` — power-up names, turret
  names
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/tools/levelgen/extras.py`).
- `teambuddies-level-editor/web/js/statics.js`, `recipes.js`, `itempicker.js`
  — pile definitions, recipe validation, toy groups
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/tree/main/web/js`).
- `team-buddies-revival-pc/docs/TBMAP_FORMAT.md` — custom-level crate recipe
  format, pad sizes, vehicle/turret limits
  (`https://github.com/mattiadelfranco/team-buddies-revival-pc/blob/main/docs/TBMAP_FORMAT.md`).

## 1. Crate recipes: the core system

### Recipe files

- Each playable area has a `N_CRATECONTENTS.BIN` file (28 bytes: `u32 6` +
  six `u16` pairs).
- In story mode, mission `M` uses `M_CRATECONTENTS.BIN`; in multiplayer,
  `BATTLE SELECT`'s TOYS row picks one of the `N_BT_*.BIN` sets.
- Custom levels can override the whole configuration with a `crates` array in
  `manifest.json` (format 2).

Evidence:
- `FORMATS.md` "Crate recipes".
- `TBMAP_FORMAT.md` `crates` field.
- Confidence: high.

### The six standard piles (2×2 pad)

The same six piles exist for every team. Each pile has a
`[normal toy, upgraded/mega toy]` pair.

| Index | Pile shape | Crate count | Output class constraints |
|---|---|---|---|
| 0 | 1 crate | 1 | weapon (light) — also team's starting weapon |
| 1 | 2 side by side | 2 | weapon |
| 2 | 2 stacked | 2 | buddy — also a starting buddy source |
| 3 | 4 flat | 4 | weapon (often heavy) |
| 4 | 4 as a wall | 4 | buddy — sometimes a starting buddy source |
| 5 | 8 cube | 8 | vehicle or turret |

Evidence:
- Wikipedia gameplay section: "a single crate... light weapon, four crates...
  heavy weapon, and filling the pad creates a vehicle."
- `recipes.js::PILES` in the level editor.
- `FORMATS.md` "The six pairs are the six piles... 1 crate; 2 side by side; 2
  stacked; 4 flat; 4 as a wall; 8 as a cube."
- Confidence: high.

### Blue (mega) crates

- Every pile's second entry is the **mega** (upgraded) toy.
- Adding **one** blue crate to a pile is sufficient to build the mega toy.
- This applies to vehicles/turrets too.

Evidence:
- `FORMATS.md`: "The first toy of a pair comes from a pile of red crates only;
  one blue (mega) crate in the pile is enough for the second."
- Confidence: high.

### 3×3 pads (PC port)

The PC port adds optional 3×3 pads with six additional piles:

| Index | Pile shape | Crate count |
|---|---|---|
| 6 | 3 side by side | 3 |
| 7 | 6 as a wall | 6 |
| 8 | 6 flat | 6 |
| 9 | 12, two layers | 12 |
| 10 | 9 flat | 9 |
| 11 | 18, two layers | 18 |

- `pad_size: 3` in a `.tbmap` or the level editor enables these piles.
- There is **no evidence** in the reviewed sources that the original PSX game
  used 3×3 pads.

Evidence:
- `TBMAP_FORMAT.md` "pad_size".
- `recipes.js::PILES`.
- Confidence: high for PC port; medium that it did not exist in the original.

## 2. Recipe selection: before the match vs. in-world crates

### Pre-match recipe selection

- The **TOYS row** in `BATTLE SELECT` (or the launcher's waiting room) chooses
  one of ~25 named recipe sets (`N_BT_*.BIN` files).
- The host of an online room or player 1 on a single PC picks the recipe set.
- Custom maps can declare their own default recipes (`crates` field) and/or
  restrict to specific battle types.

Evidence:
- `FORMATS.md`: "In a battle the mission's set is not used: BATTLE SELECT's
  TOYS row picks one of the `N_BT_*.BIN` sets."
- `TBMAP_FORMAT.md` `crates` and `battles` fields.
- PC port `PLAYING.md`: "the host picks the type, map, limit and toys."
- Confidence: high.

### In-world crate availability

- What physically appears on the map are red and blue **small crates** falling
  from crate zones.
- The blue crate simply makes the output of the *currently selected* recipe
  set mega.
- Other in-world items: hidden weapon crates, timed power-ups, map objects
  that drop health/ammo, and Bomb Ball items.
- The **type of crate in the world** (red vs. blue) is not a separate
  pre-match choice; it is decided by the map's crate-zone streams.

Evidence:
- `FORMATS.md` "Crate zones" and "s2 — hidden weapon crates".
- Confidence: high.

### Important distinction

| Pre-match configuration | In-world object |
|---|---|
| TOYS row / `crates` array — decides what each pile *becomes* | Red/blue crates, power-ups, hidden crates, destroyed-object drops |
| Host-level choice | Map-level spawn rules |
| All teams share one recipe set | Individual pickups exist per object/crate |

This separation is central to the lobby design; see `crate-selection.md`.

## 3. Toy classes and what a recipe produces

`TOYS.BIN` defines 180 toys. Each toy has a class:

- `0` — power-up
- `2` — weapon
- `3` — buddy
- vehicle/turret (special handling via `VEHICLES.BIN` and `STATICS.BIN`)

When a pile is broken:
- **Weapon/power-up** → drops on the ground for pickup.
- **Buddy** → joins the team. If the team already has the maximum number of
  buddies, it drops health and ammo instead.
- **Vehicle/turret** → appears near the pad. If too many vehicles/turrets are
  already on the map, it drops health/ammo instead.

Evidence:
- `tb_toys.py` `POWERUP_CLASS`, `WEAPON_CLASS`, `BUDDY_CLASS` and `_group`.
- `FORMATS.md` "What comes out goes by the toy's class..."
- Confidence: high.

## 4. Weapons

### Verified weapon examples

The available sources name a few specific weapons but not a complete catalog:

- `ARMAGEDDON BARREL` — a per-mission hidden weapon (toy 61).
- `4-PACK MISSILE` — a per-mission hidden weapon (toy 57).
- `Pistol` — referenced in the editor docs as a toy with no model that stops
  loading if placed.
- `Bazooka` — referenced in the level generator as a Bomb Ball starting item.
- `Shotgun` — referenced in level-editor test data (mission script example).
- `Plane` and `Motorbike` — mentioned as hidden toys on Sphinx Jinx.

Evidence:
- `FORMATS.md` hidden-crates section.
- `LEVELGEN.md` and `tools/levelgen/extras.py`.
- `tools/tests/test_mission_script.py`.
- Confidence: medium for named examples; low for completeness.

### Weapon categories

From gameplay observation and the Wikipedia description:

| Category | Typical source | Notes |
|---|---|---|
| Light weapon | 1-crate pile | Starting weapon of every team |
| Heavy weapon | 4-flat pile | Higher damage / splash / rate of fire |
| Explosive/special | 8-cube vehicle/turret or hidden crate | Tanks, planes, rocket launchers, etc. |

- The distinction between "light" and "heavy" is qualitative; exact values are
  unverified.
- Confidence: high for categories; low for per-weapon stats.

### Ammo / reload

- Weapons consume ammo; ammo pickups exist.
- There is no public documentation of per-weapon clip sizes or reload timings.
- Confidence in ammo system: high. Confidence in values: low.

## 5. Vehicles and turrets

### Vehicle/turret load cap

- A battle can load at most **8 vehicle/turret kinds** total.
- This count includes:
  - every crate pile that builds a vehicle or turret,
  - the map's two special hidden toys if they are vehicles,
  - every placed vehicle/turret on the map.
- With 9 kinds the battle will not start (European disc measurement).

Evidence:
- `FORMATS.md`: "A battle has room for 8 vehicles in all... with 9 it never
  starts."
- `statics.js::MAX_VEHICLES`.
- Confidence: high.

### Known turret types

From the level generator (`tools/levelgen/extras.py::TURRETS`):

| Name | Manual type | Auto type |
|---|---|---|
| cannon | 113 | 115 |
| gatling | 116 | 117 |
| homing | 133 | 121 |
| flame | 122 | 123 |
| ice | 124 | 125 |
| laser | 126 | 127 |
| fourpack | 128 | 129 |
| deathray | 131 | 132 |

Evidence:
- `extras.py::TURRETS`.
- `LEVELGEN.md` turret list.
- Confidence: high.

### Known vehicle examples

The sources do not enumerate all 84 vehicle entries, but examples include:

- `baby tank` / `baby tandem tank`
- `laser bike`
- `baby ice tank with a flame thrower`
- `golf cart` (carries three crates)
- `jeep`, `tank from the toys`

Evidence:
- `FORMATS.md` extra-list types table.
- Wikipedia mention of golf-cart capacity.
- `LEVELGEN.md` vehicle examples.
- Confidence: medium.

### Turret team assignment

- On disc, placed turrets have no team field; the engine assigns them to the
  nearest owned base (often enemy to the player).
- A community engine patch repurposes an unused record field to force a team.
- The PC port reads an explicit team field.
- Evidence: `FORMATS.md` "The ENG.BIN team patch". Confidence: high.

## 6. Power-ups

### Power-up names

`tools/levelgen/extras.py::POWERS` (starting at toy 64) lists the following
names. Some entries are `None`, indicating unused or unlocalised slots:

1. `speed up`
2. `gun frenzy`
3. `pumped up`
4. `ammo cache`
5. `shield`
6. `jet pack`
7. `rocket boots`
8. `big slap`
9. `base repair`
10. `teleporter`
11. `super vision`
12. `floater`
13. `break weapon`
14. `freeze`
15. `phreak`
16. `fishy`
17. `heavy boots`
18. `random`

The icon list in `tb_toys.py::ICONS` maps to a subset: ammo, base repair,
bullets, jet pack, power-up, pump-up, random, rocket boots, shield, bullet
spikes, teleport, vision, weapon upgrade, power-up ammo, power-up heart,
rubbish.

Evidence:
- `extras.py::POWERS` and `tb_toys.py::ICONS`.
- Confidence: high for names; medium/low for exact effects.

### Effects

- Most effects are self-explanatory from the names (e.g., `speed up`, `shield`,
  `jet pack`, `freeze`).
- `base repair` repairs the team's base.
- `rubbish` / `break weapon` likely degrades or removes a carried weapon.
- Exact durations, magnitudes, and stacking behaviour are unverified.

## 7. Crate recipes and session design

### What the lobby configures

- The *recipe set* (TOYS row / `crates` field).
- Pad size (2×2 original, 3×3 PC-port optional).
- Whether certain map-specific hidden items are used.

### What belongs to live gameplay

- Actual red/blue crate spawning from crate zones.
- Picking up, carrying, throwing, stacking, and breaking crates.
- Building buddies/weapons/vehicles on the pad according to the locked recipe
  set.

See `crate-selection.md` and `session-lobby.md` for the UX implications.

## 8. Verified vs. assumed

| Verified | Assumed / remake proposal |
|---|---|
| 6 standard piles; blue crate = mega output | Exact normal/mega toy for every recipe set |
| Weapon/buddy/vehicle/turret classes from `TOYS.BIN` | Per-weapon damage, fire rate, projectile speed |
| Vehicle/turret cap of 8 kinds | Vehicle handling, armour, passenger rules |
| Named turret/power-up catalogues | Power-up durations and interactions |
| Pre-match recipe set selection | Any new weapon/recipe not from original disc |
| 3×3 pads documented as PC-port addition | Using 3×3 pads in a remake is a product decision |
