# Worlds and Maps Research — Team Buddies

This document inventories the worlds, base maps, and map-specific mechanics
of *Team Buddies*. It uses the level editor's reverse-engineered world
membership and map-name tables, because the public documentation provides the
most complete map list available without extracting a disc.

## Sources

- `teambuddies-level-editor/tools/levelgen/kit.py` — world membership (entries
  per world)
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/tools/levelgen/kit.py`).
- `teambuddies-level-editor/web/js/statics.js::MAPS` — readable map names by
  index
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/web/js/statics.js`).
- `team-buddies-revival-pc/docs/TBMAP_FORMAT.md` — base map numbering used by
  BATTLE SELECT
  (`https://github.com/mattiadelfranco/team-buddies-revival-pc/blob/main/docs/TBMAP_FORMAT.md`).
- `teambuddies-level-editor/docs/FORMATS.md` — terrain, ground types, hazards,
  crate zones, base/pad ownership
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/docs/FORMATS.md`).
- `teambuddies-level-editor/docs/LEVELGEN.md` — world names and supported
  battle types per world
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/docs/LEVELGEN.md`).
- `teambuddies-level-editor/web/js/names.js` — friendly names for team houses,
  turrets, and objects
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/web/js/names.js`).

## 1. World definitions

The game has eight worlds. Each world has a visual theme, a set of level
entries in `BUDDIES.DAT`, and a designated **base map** that BATTLE SELECT
uses for that world's multiplayer battles.

| World | Base map (BATTLE SELECT) | Base map entry | Dat entries (level editor) |
|---|---|---|---|
| Park | Battle Hill | 512 | 512, 513, 514, 539, 552, 557 |
| Farm | Quarrelsome Quarry | 518 | 518, 515, 516, 517, 553 |
| Desert | Sphinx Jinx | 520 | 520, 519, 521, 522, 548, 554 |
| Woods | Flock Rocking Bleats | 523 | 523, 524, 525, 526, 546, 550 |
| Snow | Ice Scream | 529 | 529, 527, 528, 530, 551, 555 |
| Jungle | Chocks Wahay! | 533 | 533, 531, 532, 534, 549 |
| Temple | Temple Tantrum | 537 | 537, 535, 536, 538 |
| Space | Space City | 543 | 543, 540, 541, 542, 556 |

Evidence:
- `tools/levelgen/kit.py::WORLDS`.
- `web/js/statics.js::MAPS` for base map names.
- `TBMAP_FORMAT.md` base-map table confirms entries 0/6/8/11/17/21/25/31
  mapping to the names above.
- Confidence: high for world list and base maps; high for entry mapping.

## 2. Complete map list

The following table lists the maps by their BUDDIES.DAT entry offset
(`entry` = 512 + `m`) and their readable name from the editor's internal table
(`web/js/statics.js::MAPS`). Worlds are grouped according to
`tools/levelgen/kit.py::WORLDS`.

The "type" column is inferred from the map name table: some names are marked
`(story)` in the PC-port table; the editor distinguishes story missions by
file names. The list preserves the original order in the table.

| `m` | Entry | Name | World | Notes |
|---|---|---|---|---|
| 0 | 512 | Battle Hill | Park | Multiplayer base map |
| 1 | 513 | That's Rubbish (story) | Park | Story mission |
| 2 | 514 | Bow Wow Kapow | Park | |
| 3 | 515 | Piggy in the Middle | Farm | |
| 4 | 516 | Rong Bros | Farm | |
| 5 | 517 | Countryvile | Farm | |
| 6 | 518 | Quarrelsome Quarry | Farm | Multiplayer base map |
| 7 | 519 | A Nile-ation (story) | Desert | Story mission |
| 8 | 520 | Sphinx Jinx | Desert | Multiplayer base map |
| 9 | 521 | Camel Strain | Desert | |
| 10 | 522 | Who'ra | Desert | |
| 11 | 523 | Flock Rocking Bleats | Woods | Multiplayer base map |
| 12 | 524 | Camouflage Sabotage | Woods | |
| 13 | 525 | Nursery Crimes | Woods | |
| 14 | 526 | Ewe Fiend | Woods | |
| 15 | 527 | Sub Zero Hero | Snow | |
| 16 | 528 | Herdie Birdie | Snow | |
| 17 | 529 | Ice Scream | Snow | Multiplayer base map |
| 18 | 530 | Kill 'Em 'n' Scarpa | Snow | |
| 19 | 531 | Chinese Burn (story) | Jungle | Story mission |
| 20 | 532 | Return to Sender | Jungle | |
| 21 | 533 | Chocks Wahay! | Jungle | Multiplayer base map |
| 22 | 534 | Mad Mechs | Jungle | |
| 23 | 535 | Inflammable Cannibals | Temple | |
| 24 | 536 | Fumble in the Jungle | Temple | |
| 25 | 537 | Temple Tantrum | Temple | Multiplayer base map |
| 26 | 538 | In for a Pound | Temple | |
| 27 | 539 | On Yer Bike | Park | |
| 28 | 540 | Gangstar | Space | |
| 29 | 541 | Lava Palaver | Space | |
| 30 | 542 | Bossa Nova | Space | |
| 31 | 543 | Space City | Space | Multiplayer base map |
| 32 | 544 | Tutorial | — | |
| 33 | 545 | (empty slot) | — | |
| 34 | 546 | Footie Loose | Woods | |
| 35 | 547 | Virtual Brutality | Space?/special | |
| 36 | 548 | A Nile-ation | Desert | |
| 37 | 549 | Chinese Burn | Jungle | |
| 38 | 550 | The Running Lamb | Woods | |
| 39 | 551 | Radjy Goo Goo Choppa | Snow | |
| 40 | 552 | Hot Doggie | Park | |
| 41 | 553 | Pork Scratchin' | Farm | |
| 42 | 554 | Flog Raw | Desert | |
| 43 | 555 | Slippery Pop Shot | Snow | |
| 44 | 556 | Moon Goes Boom | Space | |
| 45 | 557 | That's Rubbish | Park | |

Evidence:
- `web/js/statics.js::MAPS` string table.
- `tools/levelgen/kit.py::WORLDS` entry sets.
- Confidence: high for names and world membership.

### Caveats

- Entries 35/41/45 (`Virtual Brutality`, `Pork Scratchin'`, `That's Rubbish`)
  appear as later/special maps; `Virtual Brutality` is listed among entries
  35–41 in the PC port's BATTLE SELECT but is grouped with the space world's
  entries in the level editor data.
- Story-only maps (marked `(story)`) are usually not offered in multiplayer
  without mods/custom maps.
- The exact original unlock order is not documented.

## 3. World-specific visuals and objects

### Team house models per world

The `BSE_*` model names correspond to worlds (`web/js/names.js::MODELS`):

- `BSE_PLAINS` — Park
- `BSE_FIELDS` — Farm
- `BSE_DESERT` — Desert
- `BSE_WOODS` — Woods
- `BSE_MOUNTAIN` — Snow
- `BSE_RUBBER` — Jungle
- `BSE_PYRAMID` — Temple
- `BSE_SPACE` — Space

Each team gets the nearest available house and a flag pole (`BASE_FLAG`).
Evidence: `FORMATS.md` "House and flag pole"; `names.js`. Confidence: high.

### Typical turrets and props

The level generator uses world-specific default turrets
(`tools/levelgen/extras.py::USUAL`):

- Park: `cannon`, `gatling`
- Farm: `cannon`
- Desert: `homing`
- Woods: `homing`, `fourpack`, `flame`
- Snow: `ice`, `flame`, `gatling`
- Jungle: `gatling`
- Temple: `homing`, `fourpack`, `gatling`
- Space: `laser`

This is **generator convention**, not necessarily a hard original rule.
Evidence: `extras.py::USUAL`. Confidence: medium.

## 4. Map layout components

### Crate zones

- Every battle map has one or more **crate zones** (`PLD` section 3) where
  crates spawn.
- A typical layout has a contested central zone and smaller zones near each team.
- Each zone's timing is configured per map in `LEVELS.BIN`.
- Evidence: `FORMATS.md` "Crate zones"; `LEVELGEN.md`. Confidence: high.

### Bases and pads

- Each team has a 2×2 stacking pad and a base building.
- Pad position defines team ownership; base ownership is the nearest base to
  each pad.
- Evidence: `FORMATS.md` "Teams". Confidence: high.

### Teleport / launch pads

- Some maps have teleport zones (`PLD` section 10) that launch a buddy in an
  arc between paired zones.
- Launch pads are world-specific visual pieces (farm, desert, woods, snow,
  jungle, space; park and temple have none).
- Evidence: `FORMATS.md` teleport section; `LEVELGEN.md` "launch pads";
  `extras.py::PADS_IN`. Confidence: high.

### Hazards

The `.PTH` surface map defines walkable and lethal terrain:

- **Water** — extinguishes fire; otherwise walkable.
- **Ice** — low grip, sliding movement.
- **Snow/sand** — slower movement.
- **Mud** — slower movement.
- **Lava / poison** — damage over time, kills in about 8 seconds.

Evidence: `FORMATS.md` "Ground types". Confidence: high.

## 5. Supported battle types per world

The level generator documents which battle types can be created for each
world (`LEVELGEN.md` plan keys):

- **Park**: Deathmatch, Domination, Capture
- **Farm**: Deathmatch, Domination, Capture
- **Desert**: Deathmatch, Domination, Bomb Ball
- **Woods**: Deathmatch, Domination, Capture, Bomb Ball
- **Snow**: Deathmatch, Domination, Capture, Bomb Ball
- **Jungle**: Deathmatch, Domination, Capture
- **Temple**: Deathmatch, Domination, Capture
- **Space**: Deathmatch, Domination, Bomb Ball

This reflects the generator's constraints; the original game may allow other
combinations on some maps.
Evidence: `LEVELGEN.md` `world`/`goal` key table. Confidence: medium.

## 6. World selection UX

### Original behaviour

- After choosing a battle type, the player sees a list of maps in
  `BATTLE SELECT`.
- Maps are ordered and partly locked by story progress.
- There is no separate "pick a world first" screen documented.

### Remake proposals

A browser remake could legitimately add:
- A world chooser that filters available maps.
- Map-info cards showing player count, supported battle types, and dominant
  hazards.
- Preview images generated from the level geometry.

These are **UX proposals**; they should not be presented as original rules.

## 7. Verified vs. assumed

| Verified | Assumed / remake proposal |
|---|---|
| Eight worlds with the base maps above | Exact original unlock order of maps |
| Map list from the editor's internal table | Which maps are playable in multiplayer by default |
| Ground-type hazards and timing data per map | Ambient/world-specific audio-visual effects not reverse engineered |
| Each team gets a base house and flag pole | Whether original BATTLE SELECT grouped maps by world |
| Crate zones/timed power-ups/teleports are map features | Any new world beyond the original eight |
