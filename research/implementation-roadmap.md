# Implementation Roadmap — Team Buddies Web Remake

> Dependency-aware implementation plan for the session-to-match vertical slice.  
> Covers milestones 1–6, ownership, acceptance criteria, tests, and definition of done.  
> Builds on [`product-architecture.md`](./product-architecture.md), [`multiplayer-protocol.md`](./multiplayer-protocol.md), and [`package-contract.md`](./package-contract.md).

## 0. How to read this roadmap

- Each milestone has a clear **output**, **owner**, **dependencies**, **acceptance criteria**, **automated tests**, and **out-of-scope** items.
- Milestones are ordered so that later milestones depend only on earlier completed outputs.
- The vertical-slice goal is **Milestone 6**.
- No original game assets are committed at any milestone.

## Milestone 1 — Repository, toolchain, and protocol contracts

### Goal
Set up the TypeScript monorepo, build pipeline, and the shared protocol contracts that all later milestones depend on.

### Scope

- Initialize pnpm workspace with `packages/game-core`, `packages/game-protocol`, `packages/asset-pipeline`, `apps/client`, `apps/server`, plus shared tooling (TypeScript, ESLint, Prettier, Vitest).
- Add runtime dependencies:
  - `apps/server`: `colyseus`, `@colyseus/schema`, `rapier` (Node WASM build).
  - `apps/client`: `three`, `@colyseus/schema`, colyseus client.
  - `packages/game-core`: deterministic math/geometry only; no heavy deps.
- Define the directory layout matching `README.md` and `AGENTS.md`.
- Implement `packages/game-protocol` message schemas, state shapes, and validation functions defined in [`multiplayer-protocol.md`](./multiplayer-protocol.md).
- Implement server-known registry types (`WorldMeta`, `MapMeta`, `RecipeSetMeta`).
- Add a minimal asset-pipeline scaffold that can read `assets/manifest.schema.json` and validate an empty manifest.
- Add `vitest` configuration and a single passing test per package.

### Owner

- `game-architect` — repository layout and package boundaries.
- `netcode-engineer` — `packages/game-protocol` and server tooling.
- `client-engineer` — client tooling and asset-pipeline scaffold.

### Dependencies

- This milestone has no implementation dependencies except the design documents.

### Acceptance criteria

- [ ] `pnpm install` succeeds and all workspaces are discoverable.
- [ ] `pnpm test` runs Vitest across `packages/game-protocol` and `packages/game-core` with at least one passing test each.
- [ ] `packages/game-protocol` exports the C2S/S2C message unions and `SessionState`/`MatchConfig` schemas.
- [ ] `apps/server` can import `packages/game-protocol` and start a Colyseus server stub.
- [ ] `apps/client` can import `packages/game-protocol` and build with Vite.
- [ ] No original copyrighted assets are present in the repo.

### Automated tests

- Unit test: protocol message schema validation (valid/invalid create_session, update_config, player_input).
- Unit test: `validateMatchConfig` rejects unknown world/recipe set and unsupported battle type.
- Build test: client bundle and server compile without errors.

### Out of scope

- Real gameplay simulation.
- Asset conversion.
- Multiplayer networking beyond a stub.

### Definition of done

Repository compiles, protocol contracts exist, and CI runs tests on PR.

---

## Milestone 2 — Game core: worlds, recipes, and deterministic simulation

### Goal
Build the transport-independent game rules and a minimal deterministic simulation that can run a simple match.

### Scope

- Implement `packages/game-core`:
  - Math/vector primitives, fixed-timestep accumulator.
  - Entity/component model: buddy, crate, projectile, base, pad.
  - World registry and level data loader interface (JSON sidecar).
  - Crate recipe registry and `resolveRecipe()`.
  - Simple physics integration (Rapier-backed or custom kinematic) for movement and collision.
  - Crate lifecycle: spawn, pick up, carry, drop/throw, stack on pad, build.
  - Combat: weapon definition, fire, projectile movement, damage, health, death.
  - Match rules for `deathmatch` (survival) and a placeholder score mode.
  - Deterministic RNG seeded per match.
- Create hand-authored data files in `packages/game-core/src/data/`:
  - One world with one map (e.g., `park` / `battle-hill`) containing spawn points, crate zones, base zones, bounds.
  - Two recipe sets (e.g., `park-area`, `all-flame-weapons`) with six pile-shape entries.
  - Toy definitions for light weapon, heavy weapon, buddy, and health/ammo.
- Implement `validateMatchConfig` against the registry.
- Implement `MatchSimulation.tick()` and `computeVictoryCondition()`.

### Owner

- `gameplay-engineer` — all `packages/game-core` code and data.
- `game-architect` — registry contracts and review.

### Dependencies

- Milestone 1 (toolchain and protocol contracts).

### Acceptance criteria

- [ ] `MatchSimulation` can be instantiated with a config, level data, and seed.
- [ ] A recorded command stream produces the same final state hash across multiple runs (determinism test).
- [ ] A buddy can move, pick up a crate, carry it to a pad, stack it, and build a weapon/buddy.
- [ ] A weapon can fire a projectile and reduce target health; death removes the buddy.
- [ ] `deathmatch` ends when only one team has living buddies.
- [ ] `validateMatchConfig` rejects unsupported team counts, battle types, and recipe sets.

### Automated tests

- Determinism test: replay a 5-second command stream and compare state hashes.
- Recipe resolution tests for all six pile shapes with and without a mega crate.
- Victory-condition tests for deathmatch (1v1, 1v2, timeout).
- Collision/physics unit tests using simple primitives.
- `validateMatchConfig` tests.

### Out of scope

- Full original worlds/maps (only one placeholder/hand-authored map).
- Vehicles, turrets, animals, Bomb Ball, Capture, Domination scoring.
- Full AI (only scripted/no-op AI).
- Rendering or networking.

### Definition of done

`packages/game-core` passes all unit tests and can simulate a deterministic deathmatch from start to finish without a client.

---

## Milestone 3 — Server sessions, lobby lifecycle, and authoritative match

### Goal
Implement the server-side session/lobby lifecycle and wire it to the game-core simulation.

### Scope

- Implement `apps/server`:
  - `LobbyRoom` with Colyseus schema for `SessionState`.
  - Handlers for `create_session`, `join_session`, `leave_session`, `update_config`, `assign_team`, `set_ready`, `start_match`, `rematch_request`, `chat`.
  - Host validation and ready-state invalidation.
  - Host migration on disconnect in lobby.
  - Session closure on last human leave.
  - `MatchRoom` spawned from locked `MatchConfig`:
    - Loads level data from `game-core` registry.
    - Runs `MatchSimulation` at 60 Hz.
    - Accepts `player_input` with frame numbers, buffers inputs, simulates with timeout.
    - Broadcasts snapshots at 20 Hz and reliable events.
    - Detects match end and returns results to `LobbyRoom`.
- Reconnect token generation and validation.
- In-match disconnect: AI takes over the team until reconnect window expires.
- HTTP endpoints: `POST /sessions`, `GET /sessions/public`, `POST /sessions/:code/join`.

### Owner

- `netcode-engineer` — server rooms, lifecycle, and network loop.
- `gameplay-engineer` — simulation integration.

### Dependencies

- Milestone 1 (protocol, toolchain).
- Milestone 2 (game-core simulation and registries).

### Acceptance criteria

- [ ] A Colyseus test client can create a session, join with a code, and receive a session snapshot.
- [ ] Host can update config; non-host receives an error.
- [ ] All players ready → lifecycle becomes `READY`; host can start.
- [ ] Starting a match spawns a `MatchRoom`, transitions lifecycle to `IN_PROGRESS`, and locks config.
- [ ] MatchRoom runs 60 Hz ticks and emits 20 Hz snapshots.
- [ ] A fake client can send inputs and observe state changes.
- [ ] Match end computes results and returns session to `FINISHED`.
- [ ] Host disconnect in lobby triggers host migration.

### Automated tests

- Server integration test: full lifecycle create → join → config → ready → start → end → rematch.
- Permission test: non-host config change rejected.
- Ready invalidation test: config change clears ready flags.
- Host migration test: disconnect host, assert new host.
- Match tick test: send inputs, assert tick advances and snapshot contains expected entities.
- Reconnect test: disconnect player, simulate, reconnect, assert state rehydrated.

### Out of scope

- Real browser client.
- Rendering or audio.
- Public room listing UI.
- Multiple maps/worlds.

### Definition of done

`apps/server` integration tests pass and the server can run a complete authoritative match driven by test clients.

---

## Milestone 4 — Client lobby, session join flow, and match loading

### Goal
Build the browser client menus, session join/create UI, lobby screen, and the transition into a match.

### Scope

- Implement `apps/client`:
  - Main menu: Create Session, Join by Code, Public Sessions (list stub), Settings.
  - Create-session flow: name input, visibility choice, request server, display invite code.
  - Join-session flow: enter code, request server, show error if invalid.
  - Lobby screen:
    - Player roster with ready state.
    - Team assignment UI (only assignable teams, respecting map capacity).
    - Configuration panel for host only.
    - Ready toggle and Start Match button.
    - Chat/quick-chat panel.
  - Match loading screen: map preview / loading spinner.
  - Colyseus client integration: connect to `LobbyRoom`, send/receive protocol messages.
  - Basic styling and responsive layout (no final art required).

### Owner

- `client-engineer` — all client UI and Colyseus client integration.

### Dependencies

- Milestone 1 (protocol, build toolchain).
- Milestone 3 (server endpoints and room behaviour).

### Acceptance criteria

- [ ] A browser can open the client, create a session, and see an invite code.
- [ ] A second browser can join with the code and see both players in the lobby.
- [ ] Host sees editable config; non-host sees read-only config.
- [ ] Players can toggle ready; ready-state invalidation works across browsers.
- [ ] Host start transitions both browsers to a match-loading screen.
- [ ] Invalid join code shows a clear error.

### Automated tests

- Playwright: one browser creates a session; a second joins via code.
- Playwright: host changes config; non-host cannot change config.
- Playwright: ready-up flow invalidates on config change.
- Playwright: start match shows loading screen.
- Vitest: lobby UI components render with mock session state.

### Out of scope

- In-match rendering.
- Results screen.
- Public session list (UI stub only).
- Three.js scene loading.

### Definition of done

Two browser clients can create/join a session, configure a match, and start loading a match.

---

## Milestone 5 — Match gameplay, rendering, AI teammates/opponents

### Goal
Render the match, handle local/remote input, and add enough AI to fill computer teams.

### Scope

- Implement `apps/client` match layer:
  - Three.js scene loader from `assets/converted/` glTF/JSON.
  - Camera following the local player’s active buddy.
  - Input mapping (WASD + mouse or gamepad) to `InputActions`.
  - Local prediction for the controlled buddy.
  - Snapshot interpolation for remote buddies, crates, projectiles.
  - Reconciliation when server snapshot diverges from prediction.
  - HUD: health, ammo, team score, minimap/radar (optional), chat log.
  - Match event effects: spawn, death, build, fire, explosion (placeholder particles).
- Implement basic AI in `packages/game-core`:
  - AI controller interface.
  - Computer teammates: follow player, collect nearby crates, return to pad, attack nearest enemy.
  - Computer opponents: seek crates, build weapons, attack nearest enemy/base.
  - AI respects PTH walkability hints if available; otherwise simple obstacle avoidance.
  - AI fills empty team slots and takes over disconnected human teams.
- Wire client input to server and server snapshots/events to client presenter.

### Owner

- `client-engineer` — rendering, input, prediction, HUD.
- `gameplay-engineer` — AI controllers and simulation integration.
- `netcode-engineer` — input/snapshot wiring and reconciliation support.

### Dependencies

- Milestone 2 (simulation).
- Milestone 3 (server match loop).
- Milestone 4 (client lobby and Colyseus connection).

### Acceptance criteria

- [ ] Two browser clients can play in the same match and see each other’s buddies.
- [ ] Local player can move, pick up a crate, stack it, build a weapon, and fire.
- [ ] Server-authoritative damage and death are visible on both clients.
- [ ] Computer teammates follow/collect crates and fight.
- [ ] Computer opponents exist and engage players.
- [ ] Deathmatch ends with a clear winner; results are shown.

### Automated tests

- Playwright (2 clients): play a short deathmatch; assert results screen appears and winner is correct.
- Playwright (1 client + AI): single human with AI teammate vs. AI opponent; assert match completes.
- Vitest: AI controller decision tests (seek crate, attack enemy).
- Vitest: client prediction reconciliation test with mock snapshots.

### Out of scope

- Full original classes/vehicles/turrets.
- Domination, Capture, Bomb Ball modes.
- Audio.
- Cosmetic polish.

### Definition of done

A representative combat/crate loop is playable across two browser clients with AI teams.

---

## Milestone 6 — End-to-end vertical slice, QA, and acceptance

### Goal
Harden the full session-to-results loop, run multi-client acceptance tests, and produce a QA report.

### Scope

- Implement results screen and rematch/return-to-lobby flow in the client.
- Implement host migration during match and rematch handling.
- Add disconnect/reconnect flows:
  - Mid-lobby disconnect and reconnect.
  - Mid-match disconnect: AI takes over; reconnect restores control.
  - Host disconnect mid-match: match continues, host migrates at end.
- Add public session listing (backend already supports; client list).
- Performance pass: 60 FPS on target hardware, stable 20 Hz snapshots.
- Full QA workflow per `AGENTS.md`:
  - Run unit/integration tests.
  - Run Playwright multi-client acceptance suite.
  - Capture screenshots, console logs, network traces.
  - Save report to `reports/qa/`.
- Update `research/decisions.md` with any architecture changes.

### Owner

- `qa-engineer` — acceptance tests, QA report, regression testing.
- `netcode-engineer` — disconnect/reconnect and host migration.
- `client-engineer` — results/rematch UI and performance.
- `gameplay-engineer` — AI polish and deterministic replay tests.

### Dependencies

- Milestones 1–5.

### Acceptance criteria

- [ ] Two browser clients can create/join a session, configure, ready, start, play, and view results.
- [ ] Host can choose rematch with same settings; both clients return to lobby.
- [ ] Host can choose return to lobby; configuration preserved, ready cleared.
- [ ] Invalid join code is rejected.
- [ ] Non-host cannot change config or start match.
- [ ] Ready state clears on config change, player join/leave, team change.
- [ ] A player disconnecting mid-match is replaced by AI and can reconnect.
- [ ] Host disconnecting mid-match does not crash the match.
- [ ] QA report saved under `reports/qa/` with all checks marked PASS/FAIL/BLOCKED.

### Automated tests

- Playwright E2E suite (minimum 4 scenarios, see [`acceptance-test-plan.md`](./acceptance-test-plan.md)):
  1. Session creation/join and configuration.
  2. Ready-up/start and combat/crate loop.
  3. AI teammates/opponents and server-authoritative results.
  4. Disconnect/reconnect and rematch/return-to-lobby.
- Network stress test: simulate 100 ms latency and 1% packet loss; assert no crash and match completes.
- Deterministic replay test: record a match command stream and verify identical results.

### Out of scope

- Public matchmaking beyond listing.
- Account system or persistent stats.
- Additional worlds/maps beyond the one hand-authored slice map.
- Vehicles, turrets, Domination, Capture, Bomb Ball.
- Final art/audio.

### Definition of done

All automated tests pass, the QA report is complete, and the orchestrator/architect approves the milestone.

---

## Dependency summary diagram

```text
M1: Repo + Protocol
 │
 ▼
M2: Game Core
 │
 ▼
M3: Server Sessions + Match
 │
 ▼
M4: Client Lobby + Join
 │
 ▼
M5: Match Rendering + AI
 │
 ▼
M6: E2E Acceptance + QA
```

## Cross-milestone risks and mitigations

| Risk | Mitigation |
|------|------------|
| Rapier determinism issues | Keep server authoritative; client prediction is cosmetic/reconcilable. |
| No converted assets | Hand-author a placeholder glTF map and toy models for the slice. |
| Complex AI delays slice | Start with simple state-machine AI; advanced behaviours come later. |
| Network latency breaks feel | Use input buffer + timeout and client prediction; test early. |
| Open gameplay stats unresolved | Use placeholder values tuned for 60 Hz; document as remake decision. |

## Definition of done for the whole vertical slice

The first end-to-end playable milestone is done when:

1. Two independent browser clients can complete the full create/join → configure → ready → start → play → results → rematch/lobby loop.
2. Server is authoritative for configuration, simulation, and results.
3. All acceptance tests in [`acceptance-test-plan.md`](./acceptance-test-plan.md) pass.
4. QA report exists in `reports/qa/`.
5. No original copyrighted assets are in the repository.
6. All new product decisions are documented in [`decisions.md`](./decisions.md).
