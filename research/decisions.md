# Approved Architecture Decisions — Team Buddies Web Remake

> This document records the approved architecture and product decisions for the session-to-match vertical slice, with rationale, trade-offs, and unresolved questions.  
> Decisions are grouped by domain. Every decision that is new to the remake (not verified original behaviour) is explicitly labelled.

## How to read

- **Original / verified**: behaviour supported by research reports.
- **Remake decision**: a new choice introduced by this project.
- **Assumption**: believed true but not fully verified; recorded as risk.
- **Trade-off**: a deliberate compromise.
- **Unresolved**: still open; see [`open-questions.md`](./open-questions.md).

---

## 1. Product and session model

### 1.1 Session-based multiplayer first

**Decision**: The product is designed as a session-based multiplayer game from the start, not as a single-player game with networking added later.

**Rationale**: `AGENTS.md` and `README.md` state this as the primary objective. The original game was split-screen multiplayer; the PC port added online rooms. A web remake naturally extends the PC-port waiting-room model.

**Status**: Project mandate.

### 1.2 Persistent session lifecycle

**Decision**: Define lifecycle states `OPEN → CONFIGURING → READY → IN_PROGRESS → FINISHED`.

**Rationale**: Separates lobby configuration from live gameplay, prevents mid-match mutations, and gives clear hooks for ready-up and rematch.

**Label**: **Remake decision**. The original game had `BATTLE SELECT → TEAM SELECT → battle` per match without a persistent session.

### 1.3 Host permissions

**Decision**: A single session host controls configuration and start; other players control only their own ready state and team request.

**Rationale**: Matches original Player-1/host behaviour and the PC-port waiting room.

**Status**: Verified from [`session-lobby.md`](./session-lobby.md).

### 1.4 Ready-state invalidation

**Decision**: Readiness is cleared for all humans when the host changes any match setting, a player joins/leaves, a player changes team, or computer-team count changes.

**Rationale**: Prevents starting with stale configuration or incomplete roster.

**Label**: **Remake decision** / common multiplayer pattern. The original simply required READY before START in TEAM SELECT.

### 1.5 Host migration

**Decision**: If the host disconnects in lobby, promote the oldest connected human. If the host disconnects during a match, the match continues to completion and then migrates host; if no humans remain, close the session.

**Rationale**: Improves reliability over the PC port, which ends the session after the current battle.

**Label**: **Remake decision**. Trade-off: extra complexity vs. better UX.

### 1.6 Rematch and return-to-lobby

**Decision**: After a match, the session returns to `CONFIGURING` with the same configuration but cleared ready states. The UI distinguishes "Rematch" (same settings) and "Return to Lobby" (same settings, can edit).

**Rationale**: PC port returns to the waiting room and the host picks the next battle; explicit rematch is a convenience.

**Label**: **Remake decision**.

### 1.7 Disconnect/reconnect window

**Decision**: Retain a disconnected player's slot for 120 seconds. Their team becomes AI-controlled until reconnect or window expiry.

**Rationale**: Tolerates flaky networks without ending the match.

**Label**: **Remake decision**. Trade-off: memory/state retention vs. player experience.

---

## 2. Match configuration

### 2.1 Configurable fields

**Decision**: The lobby configures: world/map, battle type, crate recipe set (toys), team assignments, computer teams, match limit, pad size, radar/stats visibility.

**Rationale**: Matches original `BATTLE SELECT` options plus PC-port rule options. Crate recipe sets are pre-match configuration; red/blue crate spawning is map-level.

**Status**: Verified from [`crate-selection.md`](./crate-selection.md) and [`session-lobby.md`](./session-lobby.md).

### 2.2 Pad size for vertical slice

**Decision**: Support only 2×2 pads in the vertical slice. 3×3 pads are out of scope.

**Rationale**: 2×2 is the original pad size. 3×3 is a PC-port addition. Supporting 3×3 adds UI, recipe data, and balance work.

**Label**: **Remake decision** (scope limitation).

### 2.3 Computer teams fill empty bases

**Decision**: Computer teams fill team slots up to the map’s base count. AI difficulty is selectable.

**Rationale**: Matches original computer-team support and PC-port behaviour.

**Status**: Verified from [`multiplayer.md`](./multiplayer.md).

### 2.4 Match limit

**Decision**: Support time limit for all modes and score limit where applicable. Default values are tuned for 60 Hz and labelled as remake decisions.

**Rationale**: Exact original default durations are not documented.

**Label**: **Remake decision** / assumption.

---

## 3. Technology stack

### 3.1 TypeScript monorepo with pnpm

**Decision**: Use TypeScript, pnpm workspaces, Vite, Three.js, Rapier, Colyseus, Node.js, Vitest, Playwright.

**Rationale**:
- TypeScript: shared types across client/server.
- pnpm: fast, strict monorepo.
- Vite: modern bundler with fast HMR and easy Playwright integration.
- Three.js: mature WebGL renderer with good glTF support.
- Rapier: modern physics engine; deterministic enough for server authority.
- Colyseus: purpose-built authoritative multiplayer rooms.
- Node.js: native Colyseus target.
- Vitest: fast, Vite-native testing.
- Playwright: multi-context browser testing.

**Label**: **Remake decision**. Trade-offs discussed in [`product-architecture.md`](./product-architecture.md) §2.

### 3.2 Colyseus for session and match state

**Decision**: Use Colyseus `Room` for lobby and match rooms.

**Rationale**: Reduces netcode boilerplate; built-in state schema sync; good for authoritative rooms.

**Label**: **Remake decision**.

### 3.3 Rapier on server; optional on client

**Decision**: Run Rapier physics on the server. The client may run a lightweight prediction model; reconciliation uses server snapshots.

**Rationale**: Full client/server physics determinism is hard across browser engines. Server authority is simpler and sufficient.

**Label**: **Remake decision** / risk mitigation.

---

## 4. Multiplayer and networking

### 4.1 Server-authoritative simulation

**Decision**: The server owns all authoritative state: positions, health, damage, pickups, recipe resolution, score, and results.

**Rationale**: Prevents cheating and desync; aligns with project principles.

**Status**: Project mandate from `AGENTS.md`.

### 4.2 Client prediction and server reconciliation

**Decision**: For the local player’s controlled buddy, predict movement/actions and reconcile against server snapshots. Remote entities are interpolated from snapshots.

**Rationale**: Hides latency for the local player while keeping server authority.

**Label**: **Remake decision**.

### 4.3 Input buffering with timeout

**Decision**: Buffer player inputs by frame; simulate when all inputs arrive or after a short timeout (≈ 50 ms), treating missing input as no-op/extrapolated.

**Rationale**: Internet latency is variable; strict lockstep would stall. Timeout keeps the simulation running.

**Label**: **Remake decision**. Trade-off: slight input latency vs. robustness.

### 4.4 Snapshot rate 20 Hz, simulation tick 60 Hz

**Decision**: Simulate at 60 Hz; broadcast snapshots at 20 Hz.

**Rationale**: Smooth physics/input; bandwidth-efficient state sync.

**Label**: **Remake decision**. Original engine ran at 25/30 Hz.

### 4.5 Invite-code sessions

**Decision**: Private sessions use a 5-character invite code; public sessions are listable.

**Rationale**: Matches PC-port private rooms; web-friendly UX.

**Label**: **Remake decision** inspired by PC port.

---

## 5. Simulation and gameplay

### 5.1 Simulation independent from rendering and transport

**Decision**: `packages/game-core` contains deterministic, transport-independent rules and simulation.

**Rationale**: Allows unit testing, deterministic replays, and clean separation.

**Status**: Project mandate from `AGENTS.md`.

### 5.2 Deterministic systems

**Decision**: Keep recipe resolution, RNG, match outcomes, and AI decisions deterministic for the same seed and input stream.

**Rationale**: Supports authoritative server, replays, and debugging.

**Label**: **Remake decision**.

### 5.3 Placeholder gameplay values

**Decision**: Use placeholder weapon damage, fire rate, movement speed, and cooldowns tuned for 60 Hz until original values are extracted.

**Rationale**: Original numeric values are not yet documented (see [`open-questions.md`](./open-questions.md) 2.1, 2.2, 2.4).

**Label**: **Assumption** / temporary remake decision. Values will be replaced with researched data.

### 5.4 AI for vertical slice

**Decision**: Implement simple state-machine AI for computer teams: seek crates, return to pad, attack nearest enemy, defend base. Complex class-specific behaviours deferred.

**Rationale**: Original AI tables are undocumented; simple AI unblocks the slice.

**Label**: **Remake decision**. See [`buddy-ai.md`](./buddy-ai.md) for research gaps.

### 5.5 Battle type scope

**Decision**: Vertical slice implements Deathmatch fully. Domination, Capture, and Bomb Ball are out of scope.

**Rationale**: Deathmatch has the simplest win condition and validates the core loop.

**Label**: **Remake decision** (scope limitation).

---

## 6. Assets and pipeline

### 6.1 No original assets committed

**Decision**: Original disc assets remain in local `assets/source/` and are not committed. Only format knowledge and newly authored assets live in the repo.

**Rationale**: Copyright compliance and project rules.

**Status**: Project mandate.

### 6.2 Hand-authored placeholder map for the slice

**Decision**: Create a minimal hand-authored glTF map and simple placeholder models for the vertical slice rather than waiting for the full asset pipeline.

**Rationale**: Asset conversion is high-risk and separate from the multiplayer loop.

**Label**: **Remake decision** / risk mitigation.

### 6.3 Asset pipeline uses MIT level-editor knowledge only

**Decision**: Use format facts and parsers from the MIT-licensed `teambuddies-level-editor` for the asset pipeline. Do not copy GPL code from `team-buddies-revival-pc`.

**Rationale**: License compliance. The PC port is GPL-3.0-or-later and incompatible with a permissive/closed-source remake.

**Status**: Verified from [`existing-projects.md`](./existing-projects.md).

---

## 7. Testing and QA

### 7.1 Mandatory QA workflow

**Decision**: Every significant PR requires unit/integration tests, browser launch, at least two independent browser contexts, screenshots/traces, and a QA report under `reports/qa/`.

**Rationale**: `AGENTS.md` mandates this for a multiplayer-first product.

**Status**: Project mandate.

### 7.2 Playwright for multi-client acceptance

**Decision**: Use Playwright to drive two or more browser contexts through the full session-to-results loop.

**Rationale**: Best tool for the job; supports isolated contexts, network control, and screenshot capture.

**Label**: **Remake decision**.

### 7.3 Headless rendering performance smoke test

**Decision**: Replace the 10-second average-FPS assertion in `tests/e2e/specs/performance-smoke.spec.ts` with a time-to-N-frames measurement: the match scene must render 60 frames within 20 seconds. Keep the anti-throttling Chromium launch flags.

**Rationale**: In headless mode the browser context uses software rendering and Chromium throttles `requestAnimationFrame`, so the average FPS on a functional match scene varied between ~4 FPS and ~12 FPS depending on system load and thermal state. A fixed FPS floor was too flaky. Measuring how long it takes to render a fixed number of frames is more stable: it still exercises the full render loop and catches severe stalls or freezes, but it is not sensitive to the absolute frame rate.

**Label**: **Remake decision**. Trade-off: the test no longer asserts a real-time frame-rate target, but it reliably guards against rendering regressions in CI.

### 7.4 Latency/packet-loss injection must snapshot WebSocket payloads

**Decision**: The `installWsThrottle` helper in `tests/e2e/specs/network-stress.spec.ts` copies the outgoing `ArrayBuffer`/`ArrayBufferView` payload before deferring the `send`, and skips sends once the socket is no longer `OPEN`.

**Rationale**: The Colyseus client reuses its outbound buffer between sends. The original throttle deferred `super.send(data)` using the caller's buffer reference, so by the time the simulated 100 ms delay elapsed the buffer had been overwritten by later messages. The server rejected the corrupted frames (`Error: Data read, but end of buffer not reached {"type":"update_config",...}`) and closed the host's lobby socket, after which the client returned to the menu. This masqueraded as a "ready-checkbox detached" flake but was protocol corruption in the test harness, not a product bug. Snapshotting the payload preserves message order and integrity while still injecting 100 ms latency and dropping 1% of sends.

**Label**: **Remake decision** (test infrastructure).

### 7.5 Lobby helpers must tolerate full DOM re-renders

**Decision**: `setReady` and `assignTeam` in `tests/e2e/specs/helpers.ts` wrap their read → click → verify sequence in `expect(...).toPass()` and use `force: true` clicks, so a lobby `innerHTML` re-render between the read and the click retries against a freshly resolved locator.

**Rationale**: `LobbyScreen.render()` replaces the whole lobby DOM on every authoritative session update. Under injected latency a second state broadcast can arrive between `isChecked()`/`isDisabled()` and the click, detaching the node. `toPass` re-resolves the locator on each attempt; for `assignTeam`, a disabled team button is treated as "already assigned".

**Label**: **Remake decision** (test infrastructure).

---

## 8. Trade-offs summary

| Decision | Pros | Cons |
|----------|------|------|
| Colyseus rooms | Fast iteration, built-in sync | Couples transport to library; less flexible than custom protocol |
| 60 Hz simulation / 20 Hz snapshots | Smooth feel, low bandwidth | Snapshot interpolation adds ~50 ms perceived latency for remote entities |
| Server-authoritative with client prediction | Cheat-resistant, simple authority | Prediction/reconciliation code is complex |
| Input buffer + timeout | Robust to jitter | Adds small input delay; may miss rapid inputs if timeout too long |
| Hand-authored placeholder map | Unblocks gameplay early | Does not validate full asset pipeline |
| 2×2 pads only | Matches original, smaller scope | No PC-port 3×3 convenience |
| Deathmatch only for slice | Simplest win condition | Does not test Domination/Capture/Bomb Ball |
| Simple state-machine AI | Unblocks slice | Not faithful to original class-specific behaviours |

---

## 9. Unresolved questions

The following remain open and are tracked in [`open-questions.md`](./open-questions.md):

- Exact weapon/projectile stats, class stats, and power-up durations.
- `CL2` collision format; may need heightmap-derived proxies initially.
- `PAD0` bind-pose composition; placeholder animations may be needed.
- Redistribution policy for converted original assets.
- Full AI behaviour tables (`BUDDIES.BIN`, `ACTION.BIN`, etc.).
- Whether to support `.tbmap` custom levels from the PC-port community.
- Optimal input-buffer timeout length (will be tuned with real latency tests).

---

## 10. Decision log

| Date | Decision | Owner | Notes |
|------|----------|-------|-------|
| Architecture phase | Approved stack, lifecycle, and package boundaries | game-architect | Documented in this file, product-architecture.md, package-contract.md |
| Architecture phase | 2×2 pads, Deathmatch-only slice | game-architect | Scope limitation for first playable |
| Architecture phase | 60 Hz / 20 Hz rates | netcode-engineer / game-architect | Tuned for web play |
| Architecture phase | Input buffer + timeout | netcode-engineer | Avoids strict lockstep stalls |
| 2026-12-23 | E2E WS throttle snapshots payloads; `setReady`/`assignTeam` retry across lobby re-renders; widened `network-stress`/`scenario-g` timeouts | qa-engineer | Fixes `network-stress`; documented in `reports/qa/2026-12-23-e2e-stability.md` |

---

## 7. Client match rendering and input

### 7.1 Third-person over-the-shoulder camera

**Decision**: The local player's active buddy is followed by a third-person camera positioned behind and above the unit.

**Rationale**: The original PlayStation game used split-screen top-down views. A single full-screen client needs a more readable action view without losing awareness of the arena. A third-person camera keeps the player's buddy visible while showing nearby crates, buddies, and bases.

**Label**: **Remake decision**.

### 7.2 Keyboard/mouse control scheme

**Decision**: For the vertical slice the default controls are:

- `WASD` / arrow keys: move.
- Mouse pointer: aim (world-space target approximated from screen position).
- Left mouse button or `F`: fire.
- `F` or right mouse button: interact (pick up / drop / throw crate).
- `Space`: jump.
- `Shift`: break / use (drop carried crate or clear pad stack).
- `Q`: switch active buddy.
- `B` + number key (1–6): request a build shape for the current pad pile.

**Rationale**: Combines original controller feel with PC shooter conventions. `F` doubles as fire and interact for keyboard-only play; LMB is provided for mouse-driven shooting.

**Label**: **Remake decision**.

### 7.3 Placeholder geometry for the slice map

**Decision**: While the asset pipeline is incomplete, `park/battle-hill` is rendered with hand-authored Three.js primitives: a ground plane, four cylindrical base platforms, coloured crate boxes, and capsule/buddy bodies.

**Rationale**: Unblocks match rendering and multiplayer flow without depending on converted original assets. All placeholder colours are derived from the team colours defined in `packages/game-core`.

**Label**: **Remake decision**.

### 7.4 Prediction, interpolation, and reconciliation

**Decision**: The client predicts movement and weapon cooldowns only for the local controlled buddy. Remote entities (other players, AI buddies, crates, projectiles) are interpolated between the last two server snapshots. If the predicted local pose diverges from the server by more than a threshold, the client snaps to the server pose and replays unprocessed inputs.

**Rationale**: Gives responsive local control while keeping the server authoritative and bandwidth low. Full client physics is deferred until determinism can be validated.

**Label**: **Remake decision**.

### 7.5 DOM-based HUD

**Decision**: Heads-up display elements (health, cooldown, team scores, timer, chat, event log, and minimap/radar stub) are rendered with plain DOM/CSS overlaid on the Three.js canvas.

**Rationale**: Faster iteration and accessibility; no need for canvas text rendering in the vertical slice. Revisit a canvas/WebGL HUD later if performance or visual fidelity require it.

**Label**: **Remake decision**.

---

*This document should be updated whenever an approved decision changes or a new decision is made.*
