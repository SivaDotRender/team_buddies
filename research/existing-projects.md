# Existing Team Buddies reverse-engineering projects

## Scope

This document inventories publicly documented reverse-engineering work, native ports, gameplay references and reusable tooling for *Team Buddies* (PlayStation, Psygnosis 2000). It focuses on work that can inform the web remake's discovery phase: original formats, session/lobby expectations, game modes, and asset handling.

**Sources inspected:**
- `mattiadelfranco/teambuddies-level-editor` (cloned to `/tmp/teambuddies-level-editor`)
- `mattiadelfranco/team-buddies-revival-pc` (cloned to `/tmp/team-buddies-revival-pc`)
- GitHub search API for additional repositories
- README, LICENSE, `docs/FORMATS.md`, `docs/TBMAP_FORMAT.md`, `docs/PLAYING.md`, `docs/CUSTOM_LEVELS.md`, `tools/README.md` and selected tool/runtime source files

**Rule followed:** No original game assets were copied; findings are derived from documentation and tooling source only.

---

## 1. Team Buddies Level Editor

| | |
|---|---|
| URL | https://github.com/mattiadelfranco/teambuddies-level-editor |
| Author | Mattia Del Franco |
| License | MIT (confirmed in `/tmp/teambuddies-level-editor/LICENSE`) |
| Language | Python 3 (toolchain), plain ES modules (web UI) |
| Status | Active; latest commit 2026-12-23 at time of investigation |

### What it is

A browser-based level editor and modding toolchain for the original PSX game (Europe, SCES-02986). It does **not** ship game assets: the user supplies a `.bin/.cue` dump of their own disc, and `tools/setup.py` extracts/initialises the working data. It can:

- Parse and edit levels: terrain, object placement, spawn points, capture pads, crate zones, AI paths, teams, turrets, static objects, teleport zones, power-ups, hidden weapons, vehicles, mission scripts and crate recipes.
- Repack modified levels into `BUDDIES.DAT` in-place or relocated, and rebuild a runnable PSX ISO with `mkpsxiso`.
- Apply optional engine patches (ENG/GAME/SYS) to the European disc: bigger unit pools, team-owned turrets, team count from the level.
- Generate new levels procedurally (`tools/levelgen/`) and export them as `.tbmap` packages for the PC port.
- Provide AI-assisted map creation (Claude API via `tb_aichat.py`, or MCP server `tb_mcp.py`).

### Reverse-engineering artifacts

The repository is the richest single source of documented formats. Key files:

- `docs/FORMATS.md` — the main format reference (BUDDIES.DAT, BIND, PLD, PND, LOD, TIM, PAD0, config BINs, mission scripts, crate recipes, patching).
- `docs/TBMAP_FORMAT.md` — the `.tbmap` custom-level package used by the PC port.
- `docs/LEVELGEN.md` — how procedural maps are generated from the disc's own art.
- `docs/PATCH_GUIDE.md` — what the engine patches change.
- `tools/tb_lod.py`, `tools/tb_pld.py`, `tools/tb_level.py`, `tools/tb_extract.py`, `tools/tb_repack.py`, `tools/tb_rebuild.py`, `tools/tb_statics.py`, `tools/tb_toys.py`, `tools/tb_padart.py`, `tools/tb_mission.py`, `tools/tb_patch_eng.py` — working parsers and repackers.
- `ghidra/` — decompiled engine excerpts, helper scripts, and overlay/function notes used during reversing.

### Reusability for this project

The MIT license permits reuse of the format parsers, geometry/texture decoding helpers, and documentation with attribution. The tools are designed around modifying the original PSX disc, so they cannot be used directly for a browser runtime, but their format knowledge is directly reusable. The Python parsers can serve as a reference implementation for an asset pipeline.

### Confidence

**High** for documented formats and toolchain behaviour; first-hand engine references (function addresses, struct layouts) are included in `docs/FORMATS.md`.

### Open questions / limitations

- Only SCES-02986 (Europe En/Es/It) is fully supported; other regions are untested or unsupported.
- The editor documents *multiplayer* rules mostly through the lens of level editing and `.tbmap` export; the original in-game lobby/session flow is described in the PC port's docs instead.
- Many documented engine limits (pool sizes, preload counts, roster sizes) are hard limits from decompiled PSX code and may not be required constraints for a remake, but they are useful fidelity references.

---

## 2. Team Buddies Online (native PC port)

| | |
|---|---|
| URL | https://github.com/mattiadelfranco/team-buddies-revival-pc |
| Author | Fork by Mattia Del Franco; original work by LostTheCodeInside |
| License | GPL-3.0-or-later (confirmed in `/tmp/team-buddies-revival-pc/LICENSE`) |
| Languages | C++17, HLSL, SPIR-V, Python helpers |
| Status | Active; USA and European (SCES-02986, SCES-01923) builds supported |

### What it is

A native 64-bit Windows/Linux/macOS port of the PSX game. It statically recompiles the original MIPS executables to C++ and replaces PlayStation hardware with native renderers (D3D11 on Windows, Vulkan via SDL3 on Linux/macOS). It intentionally contains **no game data**; the player supplies a disc image.

### Relevance to the remake

This is the only public project that documents and implements *Team Buddies* multiplayer and session flow in detail:

- Online rooms: public, private (5-letter code), Quick Match, direct connect.
- Waiting room, ready state, host picks battle type/map/limit/toys.
- 2–6 players online; up to 4 offline on one PC; up to 6 on custom maps with enough bases.
- Input-delayed lockstep netcode; server referee; optional direct play.
- Battle types: Death Match, Capture, Domination, Bomb Ball.
- Custom levels via `.tbmap`, downloaded from host to clients before match start.
- Controls: WASD+mouse, controllers, modern/classic presets.

### Key documents

- `docs/PLAYING.md` — full players' guide including controls, offline/online play, waiting room, battle select, team select, and desync handling.
- `docs/CUSTOM_LEVELS.md` — how `.tbmap` custom levels integrate with the base game.
- `docs/TBMAP_FORMAT.md` (same file referenced by the level editor) — package format, manifest, level BIND, texture replacements, format-2 extensions.
- `docs/BUILDING.md` — build process from the disc image; shows that it depends on the original executables and region tables.
- `README.md`, `CHANGELOG.md`, `CONTEXT.md`, `CLAUDE.md`, `AGENTS.md`.

### Source availability

Full source is available under GPL-3.0-or-later. The runtime includes `runtime/cdrom.cpp`, `runtime/online_*.cpp`, `runtime/launcher_link.cpp`, `runtime/tbmap.cpp`, etc. The recompiler (`recomp/`) and server (`server/tbmatch.cpp`) are also open. However, **the game itself (recompiled output) is not in the repository**; it is generated from the user's disc.

### Reusability

GPL-3.0-or-later allows reuse, modification, and distribution of derivative works, but only under the same license. That is incompatible with an MIT/closed-source commercial remake, so code cannot be copied verbatim. Format and protocol documentation can be read as a reference (facts about formats and protocols are not copyrightable), but direct code reuse would require relicensing to GPL-3.0-or-later. This project's planned permissive/unspecified license must avoid copying GPL code.

### Confidence

**High** that the PC port exists, supports online play, and uses the documented session model; **high** that its license is GPL-3.0-or-later. The gameplay and networking claims are those of the project's documentation, not independently verified by us.

### Open questions / limitations

- License compatibility: cannot reuse GPL code in a non-GPL remake.
- Network protocol is not documented as a standalone spec; understanding it would require reading `runtime/online_*.cpp` and `server/tbmatch.cpp`, which are GPL.
- The port supports 2–6 players, but the original PSX supported up to 4 on one multitap; the 5–6 extension is a port feature, not original-game behaviour.
- Does the remake need to interoperate with this port? If yes, reverse-engineering the protocol from GPL sources would be legally risky; if no, we can treat the port as behavioural reference only.

---

## 3. Upstream PC port (LostTheCodeInside)

| | |
|---|---|
| URL | https://github.com/LostTheCodeInside/team-buddies-revival-pc |
| Author | LostTheCodeInside |
| License | GPL-3.0-or-later (stated in downstream README; repository not cloned locally) |

The Mattia Del Franco fork starts from upstream release 0.13.0 and adds SCES-02986 support, online improvements, modern HUD, mouse controls, custom levels, and the level editor integration. The same license caveats apply. No separate local inspection was done; all claims come from the fork's README and credits.

**Confidence:** Medium (license and fork origin from downstream README; no first-hand inspection).

---

## 4. Other public repositories found

A GitHub search for `teambuddies` returned mostly unrelated or placeholder repositories. None document formats or gameplay in depth:

- `robinallainmkg/teambuddies` — small Python project, no relevant documentation.
- `ApreaKosasih/TeamBuddiesRemake` — a Mathematica project from 2023 with no visible reverse-engineering documentation.
- `zenaki/teambuddies-multiplayer` — JavaScript project from late 2026, no local inspection, purpose unclear.
- `vibecodecamp/TeamBuddies` — empty Replit-linked repository.
- Several unrelated repositories with `TeamBuddy`/`teambuddy` naming.

No dedicated gameplay wiki, GameFAQs dump, or open crate-recipe database was found during this pass.

**Confidence:** Medium (search was limited by GitHub API rate limiting; absence of evidence is not evidence of absence).

### Open questions

- Are there private Discord archives, TCRF (The Cutting Room Floor) pages, or PSX development forums with additional format notes?
- Is there an original-game strategy guide or official manual scanned somewhere with authoritative mode descriptions?

---

## 5. Gameplay reference material

The following gameplay information is derived from PC-port documentation and level-editor format notes:

- **Battle types:** Death Match, Capture, Domination, Bomb Ball.
- **Teams:** up to 4 in original; port supports up to 6 on custom maps.
- **Buddies per team:** 4 in original; patched original/engine allows 5; port supports up to 4 visible but may allow more in custom levels.
- **Crate recipes:** 6 pile shapes per set, normal + mega (blue) variants; recipes are per-mission and per-battle-select set.
- **Match lifecycle:** host configures → players ready → match starts → results → rematch or return.
- **Controls:** original PSX controller; port adds WASD/mouse.

All of the above should be treated as **documented reference**, not verified original-game requirements, unless cross-referenced with direct gameplay capture.

**Confidence:** Medium to high for PC-port behaviour; medium for original PSX behaviour where the port may have extended it.

---

## 6. Summary table

| Project | License | Source available | Reusable code | Primary value for remake | License risk |
|---|---|---|---|---|---|
| Level Editor | MIT | Yes | Yes (with attribution) | Format parsers, level format docs, config tables | Low |
| Team Buddies Online | GPL-3.0-or-later | Yes | Only under GPL | Multiplayer session/lobby reference, `.tbmap`, renderer approach | High if code copied |
| LostTheCodeInside upstream | GPL-3.0-or-later | Yes | Only under GPL | Origin of recompiler and port | High if code copied |
| Other GitHub repos | Varies | Partial | Not documented | None identified yet | — |

---

## 7. Unresolved questions (to own)

1. **License strategy:** Given that the richest implementation reference is GPL-licensed, how do we keep the remake's permissive license while using documented format facts? Owner: game-architect / project legal reviewer.
2. **Interoperability:** Do we want to load or play with `.tbmap` custom levels from the PC port/community? If yes, what API/format surface should we implement independently? Owner: game-architect.
3. **Original-source verification:** Which of the port's behavioural claims (5–6 players, modern controls, online flow) are remake-appropriate versus original-only? Owner: game-researcher / gameplay-analyst.
4. **Additional communities:** Are there Discord logs, TCRF pages, or Japanese/European fan sites with more crate recipes or unit stats? Owner: game-researcher.
5. **Audio assets:** What is the exact original disc audio layout (XA channels, track order) beyond the PC port's `TEAMBUDG.XA` reference? Owner: asset-researcher.

---

*Last updated after inspecting repositories cloned to `/tmp/teambuddies-level-editor` and `/tmp/team-buddies-revival-pc`.*
