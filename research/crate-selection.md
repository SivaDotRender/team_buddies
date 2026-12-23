# Crate Selection and Configuration — Team Buddies Research

This document explains the two layers of crate rules:
1. **In-world crates** — what physically appears during a match and how it
   behaves.
2. **Pre-match crate/recipe configuration** — the host-level choice that
   decides what each crate pile *becomes*.

It is important not to conflate these layers. A lobby should configure the
recipe set; actual crate spawning belongs to live gameplay.

## Sources

- `teambuddies-level-editor/docs/FORMATS.md` — crate zones, crate recipes,
  hidden weapon crates, timed power-ups, red/blue crate streams, black crates
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/docs/FORMATS.md`).
- `teambuddies-level-editor/web/js/recipes.js` — pile definitions, pad sizes,
  recipe validation
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/web/js/recipes.js`).
- `teambuddies-level-editor/tools/tb_toys.py` — toy classes, battle set loader,
  icon list
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/tools/tb_toys.py`).
- `team-buddies-revival-pc/docs/TBMAP_FORMAT.md` — custom-level `crates`,
  `zones`, `powerups`, `hidden`, and `pad_size` fields
  (`https://github.com/mattiadelfranco/team-buddies-revival-pc/blob/main/docs/TBMAP_FORMAT.md`).
- Wikipedia, *Team Buddies* — red/blue crates, mega crates, crate stacking
  (`https://en.wikipedia.org/wiki/Team_Buddies`).

## 1. The two-layer model

| Layer | What the player sees | Who decides it | Where it lives |
|---|---|---|---|
| **Pre-match configuration** | Which toy set is active — every pile builds X or mega-X | Host / Player 1 before the battle | `BATTLE SELECT` TOYS row, `.tbmap` `crates` field, mission `N_CRATECONTENTS.BIN` |
| **In-world crates** | Red and blue crates falling, power-ups, items on the ground | Map designer + game systems | `PLD` crate zones, `LEVELS.BIN` timing rows, hidden crates, black crates |

The pre-match layer chooses the *recipes*; the in-world layer spawns the
*ingredients* of those recipes.

## 2. Pre-match recipe configuration

### BATTLE SELECT TOYS row

- The original PlayStation `BATTLE SELECT` screen has a row labeled **TOYS**.
- This row lists ~25 named recipe sets (`N_BT_*.BIN` files such as
  `PARK_AREA`, `JUNGLE_AREA`, `ALL_FLAME_WEAPONS`).
- Picking a set changes the output of the six standard crate piles for every
  team on every map.
- The **map's default** toy set is usually the one belonging to the world's
  recipes.

Evidence:
- `FORMATS.md`: "In a battle the mission's set is not used: BATTLE SELECT's
  TOYS row picks one of the `N_BT_*.BIN` sets."
- `tb_toys.py::battle_sets` parses these files.
- Confidence: high.

### Custom-level recipes

A `.tbmap` custom level (format 2) can specify its own recipes:

```json
"crates": [
  [38, 112], [39, 113], [28, 104], [40, 114], [30, 106], [2, 3]
]
```

- Six pairs `[normal, mega]` for a 2×2 pad.
- Twelve pairs if `pad_size` is `3`.
- These become the map's default toys; the host can still override them in
  the lobby.

Evidence:
- `TBMAP_FORMAT.md` "crates" field.
- Confidence: high.

### Pad size

- `pad_size` of `2` (the default) gives six piles.
- `pad_size` of `3` gives twelve piles and is documented as a PC-port
  addition.
- The host/lobby can decide whether to allow 3×3 pads if the remake supports
  them.

Evidence:
- `TBMAP_FORMAT.md` "pad_size".
- `recipes.js::PILES` (the 12-pile list).
- Confidence: high.

## 3. In-world crates and items

### Crate-zone streams

For each crate zone, `LEVELS.BIN` stores a timing row:

```
[init0, init1, start0, start1, end0, end1, rate0, rate1, max0, max1]
```

- Stream 0 = **red** crates.
- Stream 1 = **blue** (mega) crates.
- `init` crates of that colour fall at the start.
- `start` = first timed drop tick.
- `rate` = interval between drops (in ticks; European disc uses 25 ticks/sec).
- `end` = when the stream stops (`< 0` never, `0` no timed drops, `> 0`
  absolute end tick).
- `max` = maximum crates of that stream waiting in the zone.

Evidence:
- `FORMATS.md` "Crate zones (s3 and LEVELS.BIN)".
- Confidence: high.

### Red vs. blue crates in the world

- **Red crates** build the normal toy of the active recipe.
- **Blue crates** upgrade the *entire pile* to the mega toy if at least one
  blue crate is part of the pile.
- A blue crate is not a different recipe; it is the same recipe's upgraded
  output.

Evidence:
- Wikipedia: "yellow crates with blue borders ... Adding one of these to a
  crate formation causes the object or unit created by it to have increased
  abilities."
- `FORMATS.md`: "one blue (mega) crate in the pile is enough for the second
  [toy]."
- Confidence: high.

### Hidden weapon crates / items at the start

- `PLD` section 2 records place vehicles, weapons, or power-ups on the map at
  start.
- In multiplayer, these usually pull from the active crate recipes.
- In missions/story, they can place per-mission special toys (`LEVELS.BIN`
  `+0x7c`/`+0x7e`).

Evidence:
- `FORMATS.md` "s2 — hidden weapon crates".
- Confidence: high.

### Timed power-ups

- `PLD` section 12 stores points; `LEVELS.BIN` stores timers.
- Timers define `once`, `every`, `start`, `end`, and a list of possible toys.
- If the mission script turns them off (`+0x34 = 0`), nothing drops.

Evidence:
- `FORMATS.md` "s12 — timed power-ups".
- Confidence: high.

### Black crates (rule-driven)

- Mission-script rules can drop oversized **black crates** at runtime.
- These crates are not picked up; they break open to release a chosen toy.
- They are used for map-specific scripted events (e.g., Sphinx Jinx green
  squares dropping a plane/motorbike).

Evidence:
- `FORMATS.md` mission-script "rule" section.
- Confidence: high.

### Object drops

- Trees, rocks, buildings, and other objects can be destroyed and leave
  health/ammo/power-ups according to `STATICS.BIN`.
- Evidence: `FORMATS.md` "Static objects"; confidence: high.

## 4. What the remake's lobby must configure

Based on the two-layer model, the lobby should configure the **pre-match**
layer only:

1. **World / map** — which set of crate-zone timings and object drops are
   used.
2. **Battle type** — which victory condition and spawn rules are active.
3. **Crate recipe set (toys)** — which `N_BT_*.BIN` set or custom `crates`
   array is active.
4. **Pad size** — if the remake supports 3×3 pads (PC-port feature).
5. **Match duration / score limit** — standard play options.
6. **Computer teams** — fill empty team slots.
7. **Optional host rules** — radar visibility, stats visibility, etc.

### What belongs to live gameplay

These are configured by the map data and should not be lobby choices:

- Crate-zone spawn rates and red/blue mix.
- Hidden items at the start.
- Timed power-up points and schedules.
- Object drop tables.
- Black crates placed by mission scripts.

A custom-level editor can author these; a pre-match lobby should not change
map timing data.

## 5. Verified vs. assumed / remake proposals

### Verified
- Two layers exist: recipe set vs. in-world crates.
- TOYS row / custom `crates` selects the recipe set.
- Red crate = normal toy; blue crate = mega toy.
- Crate-zone timing rows are per-map data.
- Hidden crates, timed power-ups, and black crates are in-world features.

### Assumed / remake proposals
- A lobby "loadout" screen that lets players pick per-player weapons before
  the match — **no evidence** in the original; crate recipes are shared by
  all teams.
- Allowing the host to change crate-zone spawn rates — this is a map-design
  decision, not an original lobby option.
- Defaulting to 3×3 pads — original used 2×2; 3×3 is a PC-port convenience.
