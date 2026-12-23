# Product & Architecture Design — Team Buddies Web Remake

> End-to-end multiplayer session-to-match vertical slice.  
> This document is the primary architecture reference for the first playable milestone. It synthesises findings from `AGENTS.md`, `README.md`, `SETUP.md`, `MODEL-ASSIGNMENTS.md`, and all `research/*.md` reports.

## 1. Scope and guiding principles

### 1.1 Product objective

Build a **session-based multiplayer browser game first**. The first playable milestone must let at least two browser clients:

1. Create or join a session.
2. Configure a match (world/map, crate recipe set/toys, teams, computer teams, match limit).
3. Assign players to teams and ready up.
4. Start an authoritative match.
5. Play a representative combat/crate loop.
6. View server-authoritative results.
7. Choose rematch or return to the lobby.

This is **not** a single-player arena demo with networking added later.

### 1.2 Research basis

- Original PlayStation game: split-screen, 1–4 humans, BATTLE SELECT → TEAM SELECT → battle flow ([`multiplayer.md`](./multiplayer.md), [`session-lobby.md`](./session-lobby.md)).
- PC port enhancements: online 2–6 players, waiting room, host picks type/map/limit/toys, lockstep netcode ([`existing-projects.md`](./existing-projects.md), [`multiplayer.md`](./multiplayer.md)).
- Crate mechanics: red/blue crates, six pile shapes, recipe sets (`N_BT_*.BIN`) selected before the match ([`weapons.md`](./weapons.md), [`crate-selection.md`](./crate-selection.md)).
- Worlds: eight worlds, base maps, team bases/pads, crate zones, hazards ([`worlds.md`](./worlds.md)).
- Buddy/AI: unit pools, team/base linkage, AI uses `PTH` grid and `PLD` routes/posts ([`buddy-ai.md`](./buddy-ai.md)).
- Assets: custom `BUDDIES.DAT`/`BIND`/`.LOD`/`PAD0`/`TIM` formats ([`formats.md`](./formats.md), [`assets.md`](./assets.md)).

Any behaviour not listed above and introduced by this design is explicitly labelled as a **remake decision**.

### 1.3 Guiding principles

- **Server authoritative** for session lifecycle, configuration, and match outcomes.
- **Simulation independent** from rendering and transport.
- **Research-first**: verified original mechanics are preserved; new UX is labelled.
- **Small, testable milestones** with clear ownership.
- **No original assets committed**: source assets stay local; only format knowledge and newly authored assets are in the repo.

## 2. Target stack validation

| Layer | Choice | Rationale | Risk / alternative |
|-------|--------|-----------|-------------------|
| Language | TypeScript | Shared types across client/server; strong ecosystem. | — |
| Workspace | pnpm monorepo | Matches repository layout; fast, strict. | npm workspaces, nx (overkill for slice). |
| Client bundler | Vite | Fast HMR, modern ES output, easy Playwright integration. | Webpack, esbuild (Vite uses esbuild under the hood). |
| Renderer | Three.js | Mature WebGL renderer; good glTF/GLB support. | Babylon.js (also valid; Three.js has larger asset ecosystem). |
| Physics | Rapier (WASM) on server; optional on client for prediction | Deterministic-ish rigid-body/collision; good performance. | Cannon.js, ammo.js (Rapier chosen for speed and modern API). |
| Networking | Colyseus (WebSocket rooms + state sync) | Purpose-built for authoritative multiplayer rooms; fast iteration. | Custom WebSocket + protobuf (more work). |
| Server runtime | Node.js | Same language as client; Colyseus target. | Deno/Bun (not all Colyseus features stable). |
| Unit tests | Vitest | Fast, Vite-native, supports browser-like tests. | Jest (slower). |
| E2E / multi-client | Playwright | Can run multiple independent browser contexts in one test. | Puppeteer, Selenium (Playwright is purpose-built). |

**Validation conclusion**: the proposed stack is appropriate for an early vertical slice. The main open risk is Rapier determinism across client/server architectures (WASM vs. JS engine floats); this is mitigated by keeping the server authoritative and reconciling clients to server snapshots.

## 3. Session and match lifecycle

### 3.1 Session lifecycle

```
        create / join
                │
                ▼
   ┌─────────────────────────┐
   │          OPEN           │  players can join; host not yet configuring
   └───────────┬─────────────┘
               │ host begins configuration
               ▼
   ┌─────────────────────────┐
   │       CONFIGURING       │  host changes world, crate set, teams, rules
   └───────────┬─────────────┘
               │ all humans ready
               ▼
   ┌─────────────────────────┐
   │          READY          │  configuration locked; host can start
   └───────────┬─────────────┘
               │ host starts match
               ▼
   ┌─────────────────────────┐
   │       IN_PROGRESS       │  match running; lobby config is immutable
   └───────────┬─────────────┘
               │ match ends
               ▼
   ┌─────────────────────────┐
   │        FINISHED         │  results visible; rematch or return to lobby
   └─────────────────────────┘
               │
      ┌────────┴────────┐
      │                 │
      ▼                 ▼
   CONFIGURING       CLOSED
(rematch keeps cfg) (all left / host ended)
```

**States**:

- `OPEN` — session created; players can join. The host may be the only player.
- `CONFIGURING` — host edits match settings; players may ready/unready.
- `READY` — all connected human players are ready. Any change that invalidates readiness returns the session to `CONFIGURING`.
- `IN_PROGRESS` — the authoritative match is running. Lobby settings are locked. Late joins are rejected (reconnects only).
- `FINISHED` — results are displayed. The session remains open for rematch/return decisions.
- `CLOSED` — terminal state; room is destroyed.

### 3.2 Match lifecycle (inside a session)

```
   LOADING ──► RUNNING ──► COMPLETED ──► TEARDOWN
```

- `LOADING` — server validates locked config, loads level data, spawns teams/buddies/bases/crate zones, seeds RNG.
- `RUNNING` — simulation ticks; clients receive snapshots and send inputs.
- `COMPLETED` — victory condition satisfied or time limit reached; results computed.
- `TEARDOWN` — match instance is destroyed; session transitions to `FINISHED`.

### 3.3 Lifecycle transitions and rules

| From | To | Trigger | Validation |
|------|-----|---------|------------|
| `OPEN` | `CONFIGURING` | Host opens settings / second player joins | — |
| `CONFIGURING` | `READY` | Last human player marks ready | Config valid for current roster; teams ≤ map bases |
| `READY` | `CONFIGURING` | Any config/player/team change | Clear ready flags (see §3.5) |
| `READY` | `IN_PROGRESS` | Host clicks Start | All humans ready; config locked; server spawns match |
| `IN_PROGRESS` | `FINISHED` | Match completed (win/timeout) | Server computes results |
| `FINISHED` | `CONFIGURING` | Host/host chooses Rematch / Return to lobby | Keep locked config; clear ready |
| `FINISHED` | `CLOSED` | All humans leave or host ends session | — |

### 3.4 Host permissions

The following are **host-only** actions:

- Change world / map / battle type.
- Change crate recipe set / toys.
- Change match limit (time/score).
- Change computer-team count / difficulty.
- Change optional rules (radar, stats visibility, pad size).
- Start the match.
- End / close the session.
- Rematch / return-to-lobby (host proposes; other players can leave).

Other players may:

- Join/leave the session.
- Toggle their own ready state.
- Request a team assignment (subject to capacity).
- Send quick-chat messages.

### 3.5 Ready-up semantics and invalidation

A player marks themselves **Ready** only when they agree to the current configuration.

Readiness is **cleared** for all human players when any of the following occurs:

- Host changes a match-setting field (world, battle type, recipe set, match limit, computer teams, optional rules).
- A player joins or leaves the session.
- A player changes team assignment.
- Computer-team count changes.
- Host migration occurs.

**Rationale**: prevents starting with stale configuration or an incomplete roster. This is a **remake UX decision**; the original simply required READY in TEAM SELECT before a single battle.

## 4. Multiplayer architecture

### 4.1 Roles

- **Authoritative server** (`apps/server`): owns session state, validates configuration, runs the simulation, decides results, and is the single source of truth.
- **Client** (`apps/client`): sends input intents, predicts local state, renders interpolated remote state, and never assigns authoritative values.
- **Colyseus room**: synchronises session/lobby state and routes match snapshots/events.

### 4.2 Connection model

- A `LobbyRoom` is created per session. It persists the roster, configuration, ready states, and match reference.
- A `MatchRoom` is spawned on match start. Players are migrated from `LobbyRoom` to `MatchRoom`. The `LobbyRoom` remains alive in the background to receive results and rematch decisions.
- Reconnects rejoin the same `LobbyRoom` / `MatchRoom` using a session-scoped reconnect token.

### 4.3 Host departure and migration

| Phase | Host leaves | Behaviour |
|-------|-------------|-----------|
| `OPEN` / `CONFIGURING` / `READY` | Host disconnects | Promote oldest connected human to host; session remains in current state; readiness cleared. |
| `IN_PROGRESS` | Host disconnects | Match continues to completion; AI takes over host’s units; on `FINISHED`, promote next human or close if none. |
| `FINISHED` | Host leaves | Promote next human; if none, close session. |
| No humans remain | Any state | Transition to `CLOSED`; destroy rooms. |

This is a **remake decision**. The PC port ends the session after the current battle if the host leaves; host migration improves reliability.

### 4.4 Disconnect / reconnect

- On unexpected disconnect, the player’s slot is retained for **120 seconds** (configurable). Their controlled team becomes AI-driven.
- Reconnect within the window restores control and re-synchronises state.
- After the window, the player is removed, the team becomes a permanent computer team, and readiness is cleared if in lobby.

## 5. Gameplay architecture

### 5.1 Simulation boundaries

The simulation lives in `packages/game-core` and is **independent of rendering and transport**.

- Accepts commands and ticks deterministically.
- Outputs a `MatchState` snapshot and a list of authoritative `MatchEvent`s.
- Knows nothing about WebSocket, DOM, Three.js, or audio.

### 5.2 Entity, command, event, and state contracts

Representative TypeScript contracts (full schemas live in [`multiplayer-protocol.md`](./multiplayer-protocol.md)):

```ts
// Session / lobby
interface SessionState {
  id: string;
  code: string;
  visibility: 'public' | 'private';
  lifecycle: LifecycleState;
  hostPlayerId: string;
  players: Player[];
  teams: Team[];
  config: MatchConfig;
  readyPlayerIds: string[];
  match: MatchRef | null;
}

interface MatchConfig {
  worldId: WorldId;
  mapId: MapId;
  battleType: 'deathmatch' | 'domination' | 'capture' | 'bombball';
  recipeSetId: RecipeSetId;
  padSize: 2 | 3;              // 2 = original; 3 = PC-port addition
  matchLimit: { kind: 'time' | 'score'; value: number };
  computerTeams: number;
  computerDifficulty: 'easy' | 'normal';
  radarVisible: boolean;
  statsVisible: boolean;
}

interface Player {
  id: string;
  name: string;
  isHost: boolean;
  teamId: TeamId | null;
  status: 'connected' | 'disconnected';
  latencyMs: number;
}

interface Team {
  id: TeamId;
  name: string;
  color: TeamColor;
  playerId: string | null;      // null = computer team
  isComputer: boolean;
  score: number;
}

// Match
interface MatchState {
  tick: number;
  phase: 'loading' | 'running' | 'completed';
  elapsedMs: number;
  timeLimitMs: number;
  teams: Record<TeamId, TeamState>;
  entities: Entity[];
  events: MatchEvent[];
}

interface Entity {
  id: EntityId;
  kind: 'buddy' | 'crate' | 'projectile' | 'vehicle' | 'base' | 'turret' | 'powerup';
  teamId?: TeamId;
  position: Vec3;
  velocity: Vec3;
  health: number;
  // ... kind-specific components
}

// Commands
interface PlayerCommand {
  frame: number;
  playerId: string;
  unitId: EntityId;
  actions: {
    move: Vec2;          // x/z input axis
    aim: Vec3;           // look/target point
    fire: boolean;
    jump: boolean;
    interact: boolean;   // pick up / drop / throw / enter vehicle
    breakUse: boolean;   // break crate / exit vehicle
    switchBuddy: boolean;
    buildShape?: PileShape;
  };
}

// Events
interface MatchEvent {
  tick: number;
  type:
    | 'entity_spawned'
    | 'entity_destroyed'
    | 'damage_dealt'
    | 'crate_picked_up'
    | 'crate_dropped'
    | 'recipe_built'
    | 'score_changed'
    | 'match_ended';
  payload: unknown;
}
```

### 5.3 Crate/weapon recipe representation

- Recipe sets are stored in `packages/game-core/src/data/recipe-sets/` as JSON derived from original `N_BT_*.BIN` mappings where known; otherwise hand-authored and labelled as remake.
- Each recipe set contains six pile-shape entries for 2×2 pads, each with `normalToyId` and `megaToyId`.
- A `ToyRegistry` maps toy IDs to class (`weapon`, `buddy`, `vehicle`, `turret`, `powerup`) and definition (stats, model, effects).
- Build resolution happens **server-side** in `MatchSimulation`. The client only requests `interact` on a pad; the server resolves the pile shape and produces the output.

### 5.4 World registry and loading boundaries

- `WorldRegistry` in `game-core` contains metadata for each world/map: ID, display name, supported battle types, number of bases/pads, crate zones, spawn points, base zones, bounds, collision source path, scene path.
- The server validates that a selected `worldId`/`mapId` exists in the registry and supports the chosen battle type and team count.
- The client loads the glTF scene and JSON sidecar from `assets/converted/` using the registry entry.
- World data is loaded once at match start and passed to `MatchSimulation` as `LevelData`. The simulation does not load assets directly.

## 6. Client architecture

### 6.1 Layers

```
┌────────────────────────────────────────────┐
│  UI (React/Vue/Vanilla + Vite HMR)         │  menus, lobby, HUD, results
├────────────────────────────────────────────┤
│  Input (keyboard/mouse/gamepad)            │  sampled at 60 Hz
├────────────────────────────────────────────┤
│  Match Presenter                           │  prediction, reconciliation,
│                                            │  interpolation
├────────────────────────────────────────────┤
│  Three.js Renderer                         │  scenes, cameras, lighting,
│                                            │  animation, audio triggers
├────────────────────────────────────────────┤
│  Network (Colyseus client)                 │  WebSocket, snapshots
└────────────────────────────────────────────┘
```

### 6.2 Prediction, interpolation, and reconciliation

| Concern | Controlled buddy (local player) | Remote players / AI / objects |
|---------|--------------------------------|-------------------------------|
| Input | Sampled locally at 60 Hz; sent to server with frame number. | — |
| Simulation | Client predicts ahead using same `game-core` tick logic. | Interpolate between last two snapshots. |
| Server correction | On snapshot, reconcile if predicted state diverges beyond threshold; rewind and replay local inputs. | Snap to server if divergence is large (e.g., teleport). |
| Rendering | Render predicted pose. | Render interpolated pose (position + rotation). |

- For the vertical slice, **client-side physics** is optional; the simplest path is to predict movement/cooldowns and rely on server snapshots for positions. Rapier may run on the client later for smoother prediction.
- Crate/projectile positions are always interpolated from snapshots; the client does not author them.

## 7. Server/client responsibilities

| Responsibility | Server | Client |
|----------------|--------|--------|
| Session lifecycle | Owns state machine | Renders and sends intent |
| Configuration validation | Source of truth | Local preview / error hints |
| Team assignment | Enforces capacity/balance | Requests assignment |
| Ready state | Aggregates and invalidates | Toggles own flag |
| Match start | Spawns authoritative match | Receives start event, loads map |
| Simulation tick | 60 Hz authoritative | Predicts local, interpolates remote |
| Command acceptance | Validates frame, player, unit | Sends commands with frame number |
| Damage/hits | Computes and broadcasts | Plays effects |
| Crate spawning | Computes timing and positions | Renders falling/landed crates |
| Recipe build | Resolves and spawns output | Plays build animation/sound |
| Results | Computes winner | Displays screen |

## 8. Simulation tick and network update rates

| Rate | Value | Rationale |
|------|-------|-----------|
| Simulation tick | 60 Hz (fixed `dt = 16.667 ms`) | Smooth physics, matches common display refresh, easy to scale from original 25/30 Hz. |
| Input sampling | 60 Hz | Same as simulation; input buffered per frame. |
| Network state snapshot | 20 Hz | Balanced bandwidth and responsiveness; clients interpolate. |
| Input packet send | 20 Hz (or every frame if low latency) | Aggregate inputs into a single packet; include frame numbers. |
| AI update | 20–30 Hz | Run inside simulation tick; no separate thread. |
| Reconnect window | 120 s | Gives players time to reconnect without disrupting match. |

Original engine ran at 25 Hz (EU) / 30 Hz (USA). 60 Hz is a **remake decision** to improve feel; game rules are adapted accordingly (speeds, cooldowns, crate timers).

## 9. Deterministic systems and test strategy

### 9.1 Deterministic systems

The following must be deterministic given the same initial state and command stream:

- Crate recipe resolution.
- RNG seed and sequence (crate drops, minor hit variance if any).
- Match outcomes (winner, score).
- AI decisions (same seed and inputs → same actions).
- Physics is **best-effort deterministic** on the server; clients do not rely on local physics determinism.

### 9.2 Test pyramid

| Level | Tool | Examples |
|-------|------|----------|
| Unit | Vitest | `resolveRecipe`, `validateMatchConfig`, victory conditions, AI scoring. |
| Simulation | Vitest + `game-core` | Run 10 s of gameplay from recorded commands; assert deterministic state hash. |
| Server integration | Vitest + Colyseus test driver | Full session lifecycle: create → join → config → ready → start → end → rematch. |
| Rendering | Playwright + Three.js screenshots | Load a map; compare camera capture to reference. |
| Multi-client E2E | Playwright (2+ contexts) | Two browsers create/join, configure, ready, play, view results. |
| Network stress | tc / Colyseus latency injection | 100 ms latency, 1% packet loss; assert no desync or crash. |

### 9.3 Multi-client browser tests

- Use Playwright to launch at least two independent `chromium` contexts.
- Each context loads the client, creates or joins a session, and performs the full vertical-slice flow.
- Tests assert on DOM text (session code, ready states, results) and, where possible, on rendered canvas state via screenshots.
- Network throttling and disconnect are simulated by closing/reattaching browser contexts or using a proxy.

## 10. Package boundaries and ownership

See [`package-contract.md`](./package-contract.md) for the full package/API contract. Summary:

| Package | Owner | Responsibility |
|---------|-------|----------------|
| `packages/game-core` | `gameplay-engineer` | Deterministic simulation, rules, world/recipe registries. |
| `packages/game-protocol` | `netcode-engineer` | Message schemas, state shapes, validation, registry contracts. |
| `packages/asset-pipeline` | `client-engineer` | Convert original formats to runtime assets; emit manifest. |
| `apps/server` | `netcode-engineer` | Session/lobby rooms, authoritative match loop, reconnects. |
| `apps/client` | `client-engineer` | Menus, lobby, rendering, input, HUD, results. |
| `tests/e2e` | `qa-engineer` | Playwright multi-client acceptance tests and reports. |

## 11. Security and compliance notes

- The server validates all configuration against a server-known registry. Clients cannot load arbitrary asset paths or rule definitions.
- Original assets are not committed. `assets/source/` is `.gitignore`d.
- GPL-licensed PC port code is used only as behavioural reference; no GPL code is copied into the remake.
- MIT-licensed level-editor format knowledge is credited and reused for parsing.

## 12. Open questions and risks

Unresolved questions from [`open-questions.md`](./open-questions.md) that directly affect architecture:

- Exact per-weapon/projectile stats and power-up durations (affects balance).
- `CL2` collision format (collision proxies may need to be derived from heightmap/bounds initially).
- `PAD0` bind-pose composition (animations may start as simple transforms or authored placeholders).
- Redistribution policy for converted assets (affects whether `assets/converted/` can be committed).
- Whether the vertical slice supports 3×3 pads (decision: **2×2 only for slice**; 3×3 is out-of-scope).
- Host migration exact timing and tie-breaker rules.

These are tracked and will be resolved or scoped out before implementation of the relevant milestone.

## 13. New decisions summary

- Persistent online session with lifecycle states `OPEN → CONFIGURING → READY → IN_PROGRESS → FINISHED`.
- Host migration on disconnect during lobby; continue match on host disconnect during gameplay.
- Ready-state invalidation on configuration, roster, or team changes.
- 60 Hz simulation, 20 Hz snapshots.
- Server-authoritative with client prediction for local buddy and snapshot interpolation for everything else.
- Computer teams fill empty base slots; AI takes over disconnected players’ teams.
- Explicit rematch and return-to-lobby buttons (PC port returns to waiting room; explicit rematch is a convenience).
- 2×2 pads only for the vertical slice; 3×3 pads deferred.
- Match state separated from lobby state; `MatchRoom` spawned from locked configuration.
