# Proposed Package / API Contract — Team Buddies Web Remake

> This document defines the package boundaries, ownership, and public contracts for the vertical-slice architecture. It is a design proposal; implementation will refine the exact TypeScript signatures.

## 1. Dependency graph

```text
                         ┌─────────────────────┐
                         │ packages/asset-pipeline│
                         │  (extract, convert,   │
                         │   manifest, verify)   │
                         └──────────┬──────────┘
                                    │ produces
                                    ▼
┌──────────────────────┐     ┌─────────────────────┐     ┌──────────────────────┐
│   packages/game-core  │◄────│ packages/game-protocol │────►│      apps/server      │
│ (deterministic rules, │     │  (messages, schemas,   │     │ (Colyseus rooms,     │
│  simulation, worlds,  │     │   validation, registry)│     │  authoritative sim)  │
│  crates, recipes, AI) │     └─────────────────────┘     └──────────┬───────────┘
└──────────┬───────────┘                                            │
           │                                                         │
           │ consumed by                                             │ transports
           ▼                                                         ▼
┌──────────────────────┐                                  ┌──────────────────────┐
│     apps/client       │◄────────────────────────────────►│  WebSocket / HTTP    │
│ (menus, lobby, render,│                                  │  (Colyseus + custom) │
│  input, HUD, results) │                                  └──────────────────────┘
└──────────────────────┘
```

### Edge rules

- `packages/game-core` has **no dependencies** on `apps/client`, `apps/server`, `packages/asset-pipeline`, or `packages/game-protocol`. It may depend only on generic math/utility libraries.
- `packages/game-protocol` depends on `packages/game-core` for shared value types (`Vec3`, `TeamId`, `ToyId`, `WorldId`, etc.) but must not contain simulation logic.
- `apps/server` owns transport (Colyseus rooms) and authoritative orchestration; it imports both `game-core` and `game-protocol`.
- `apps/client` owns rendering/input and imports `game-core`, `game-protocol`, and runtime assets via the generated manifest.
- `packages/asset-pipeline` produces the manifest and converted assets consumed by `apps/client` and validated by `apps/server` at build time.

## 2. Package ownership

| Package / App | Primary owner | What it owns |
|---------------|---------------|--------------|
| `packages/game-core` | `gameplay-engineer` | Deterministic rules: movement, physics integration, crate handling, recipe resolution, combat, damage, match rules, AI behaviour trees/strategies, world/crate registries. |
| `packages/game-protocol` | `netcode-engineer` | Message/command/event schemas, session/lobby/match state shapes, validation functions, serialization helpers, registry contracts. |
| `packages/asset-pipeline` | `client-engineer` / `gameplay-engineer` | Extracting source assets, converting to glTF/WebP/Opus/JSON, generating and validating `assets/manifest.json`, producing server-known world/crate data. |
| `apps/server` | `netcode-engineer` | Colyseus room definitions, session lifecycle, match orchestration, authoritative simulation driver, disconnect/reconnect handling, results/rematch orchestration. |
| `apps/client` | `client-engineer` | Browser menus, session join flow, lobby UI, Three.js rendering, input, camera, audio, match HUD, results screen, client-side prediction presentation. |
| `tests/e2e` | `qa-engineer` | Playwright multi-browser acceptance tests, QA reports, performance/network regression tests. |

Cross-package changes must be coordinated with the architect and the owning agent.

## 3. Public API by package

### 3.1 `packages/game-core`

Exports a **pure, transport-independent** API. No side effects on network, DOM, or rendering.

```ts
// Simulation driver
export class MatchSimulation {
  constructor(config: MatchConfig, level: LevelData, seed: number);
  tick(dtMs: number, commands: PlayerCommand[]): SimulationOutput;
  readonly state: MatchState;
}

// Rules and registries
export const WorldRegistry: Record<WorldId, WorldDef>;
export const RecipeRegistry: Record<RecipeSetId, RecipeSet>;
export const ToyRegistry: Record<ToyId, ToyDef>;

// Validation
export function validateMatchConfig(
  cfg: MatchConfig,
  opts: ValidationContext
): ConfigValidationResult;

// Helpers
export function resolveRecipe(
  recipeSet: RecipeSet,
  pileShape: PileShape,
  hasMega: boolean
): ToyId;

export function computeVictoryCondition(
  mode: BattleType,
  state: MatchState,
  elapsedMs: number
): MatchEndResult | null;
```

Key invariants:

- `MatchSimulation.tick` must be callable with a fixed `dtMs` and produce deterministic output for the same initial state, seed, and command stream.
- All randomness is seeded and advanced through a deterministic PRNG (`xoroshiro128+` or similar) held inside `MatchSimulation`.
- `validateMatchConfig` is used by `apps/server` and can be mirrored by `apps/client` for local UX feedback.

### 3.2 `packages/game-protocol`

Exports **schemas, messages, and validation**, not runtime logic.

```ts
// Schemas (Zod-like or plain TypeScript)
export const SessionStateSchema = z.object({ ... });
export const PlayerSchema = z.object({ ... });
export const MatchConfigSchema = z.object({ ... });
export const PlayerCommandSchema = z.object({ ... });
export const MatchSnapshotSchema = z.object({ ... });

// Message unions
export type ClientToServer =
  | CreateSession
  | JoinSession
  | LeaveSession
  | UpdateConfig
  | AssignTeam
  | SetReady
  | Chat
  | PlayerInput;

export type ServerToClient =
  | SessionSnapshot
  | ConfigUpdated
  | TeamAssigned
  | ReadyChanged
  | MatchStarted
  | MatchSnapshot
  | MatchEvent
  | MatchEnded
  | PlayerDisconnected
  | HostMigrated;

// Registry contracts
export interface ServerRegistry {
  worlds: WorldDef[];
  recipeSets: RecipeSetMeta[];
  maps: MapMeta[];
}

// Validation
export function isHostAction(action: C2SAction, session: SessionState): boolean;
export function canStartMatch(session: SessionState): ConfigValidationResult;
```

Key invariants:

- Protocol messages are JSON-serializable. Binary frames (e.g., input bitmasks) may be added later behind an opt-in codec.
- Every message carries a `seq` number for ordering and duplicate detection.
- Server-enforced validation is the source of truth; client-side validation is UX-only.

### 3.3 `packages/asset-pipeline`

Build-time package. Consumes source assets from a local `assets/source/` directory and emits:

- `assets/converted/` — runtime assets.
- `assets/manifest.json` — runtime inventory.
- `packages/game-core/src/data/` — generated world/crate/registry JSON (optional; hand-curated overrides win).

```ts
// Scripts (executed via pnpm exec)
export async function extractSource(discPath: string): Promise<ExtractionLog>;
export async function convertAll(): Promise<ConversionReport>;
export async function verifyAll(): Promise<VerificationReport>;

// Library helpers
export function parseBind(buffer: ArrayBuffer): BindArchive;
export function parseTim(buffer: ArrayBuffer): TimTexture;
export function parseLod(buffer: ArrayBuffer): LodModel;
export function parsePld(buffer: ArrayBuffer): PlacementData;
export function parsePnd(buffer: ArrayBuffer): TerrainData;
```

### 3.4 `apps/server`

Colyseus-based application. Public API surface is the room types and HTTP endpoints.

```ts
// Colyseus rooms
export class LobbyRoom extends Room<SessionState> {
  // create/join/leave, config, ready, start
}

export class MatchRoom extends Room<MatchState> {
  // authoritative match loop
}

// HTTP endpoints
// POST /sessions         -> { sessionId, code }
// GET  /sessions/public  -> PublicSessionInfo[]
// POST /sessions/:code/join -> SessionState
```

Implementation notes:

- `LobbyRoom` owns the `OPEN → CONFIGURING → READY → IN_PROGRESS → FINISHED` lifecycle.
- `MatchRoom` is spawned from a validated, locked `MatchConfig` and a snapshot of the player roster.
- Input messages are accepted only for the player’s currently controlled unit(s).

### 3.5 `apps/client`

Browser application with two high-level layers:

```ts
// Network layer
export class SessionClient extends EventTarget {
  connect(url: string, sessionId?: string, code?: string): Promise<void>;
  send(command: ClientToServer): void;
  readonly session: SessionState | null;
}

// Match presentation layer
export class MatchPresenter {
  constructor(renderer: ThreeRenderer, client: SessionClient);
  applySnapshot(snapshot: MatchSnapshot): void;
  applyLocalInput(input: LocalInput, predictedTick: number): void;
  reconcile(serverTick: number, serverState: MatchState): void;
}
```

The client is not allowed to mutate authoritative session or match state directly.

## 4. Data ownership matrix

| State | Authoritative source | Client role | Server role |
|-------|---------------------|-------------|-------------|
| Session roster / host / lifecycle | Server room state | Render, send intent | Enforce transitions |
| Match configuration | Server (host proposes) | Render, validate locally | Validate against registry, lock on start |
| Team assignments | Server | Render, request change | Enforce capacity/balance |
| Ready states | Server | Render, toggle | Aggregate, invalidate on changes |
| Buddy / crate / projectile positions | Server simulation | Predict + interpolate | Authoritative tick |
| Inventory / health / score | Server simulation | Display | Compute, broadcast events |
| Match results | Server | Display | Compute, persist briefly |

## 5. Versioning and compatibility

- `packages/game-protocol` exports a `PROTOCOL_VERSION` integer. The server rejects clients with mismatched major versions.
- `assets/manifest.json` exports a `version` string. The server validates that client `worldId`/`recipeSetId` values exist in the server’s copy of the registry.
- Breaking changes to `game-core` simulation rules require coordinated client/server updates because both run prediction.

## 6. Build and test contract

- `packages/game-core` and `packages/game-protocol` must be unit-testable with Vitest in Node.js (no browser/server required).
- `apps/server` integration tests run a local Colyseus room and exercise the full session lifecycle.
- `apps/client` unit tests use `vitest` + `happy-dom` or `jsdom` for UI; rendering tests use Playwright.
- `tests/e2e` use Playwright to drive at least two independent browser contexts through the session-to-results loop.

## 7. New decisions vs. original mechanics

- **Package split between `game-core` and `game-protocol`**: a remake decision to keep simulation and transport contracts separate.
- **Colyseus rooms**: chosen for rapid session-state sync; the original game had no online rooms.
- **Generated `assets/manifest.json`**: new pipeline artifact required by the browser runtime.
- **Deterministic `MatchSimulation` API**: new abstraction; the original engine was monolithic.
