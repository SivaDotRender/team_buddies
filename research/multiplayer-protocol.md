# Multiplayer Protocol Contract — Team Buddies Web Remake

> Session/lobby/match lifecycle, messages, commands, events, state schemas, and validation.  
> This design lives in `research/` for the architecture phase; the implementation will move to `packages/game-protocol/`.

## 1. Scope

This document specifies the protocol between the browser client and the authoritative Node.js/Colyseus server for the vertical slice. It covers:

- Connection and room model.
- Session/lobby messages.
- Match commands and events.
- State schemas.
- Validation and permissions.
- Ordering, deduplication, and reconnect.

It is **not** the original PlayStation or PC-port network protocol; it is a new protocol designed for the web remake.

## 2. Connection and room model

### 2.1 Transport

- Primary: WebSocket via Colyseus.
- Fallback: long-polling not required for the vertical slice.
- Protocol version sent in the handshake query string: `?protocol=1`.

### 2.2 Rooms

| Room | Purpose | Lifetime |
|------|---------|----------|
| `LobbyRoom` (`session:{id}`) | Session roster, configuration, ready states, match reference. | Created when session is created; destroyed when session closes. |
| `MatchRoom` (`match:{id}`) | Authoritative match simulation and snapshots. | Spawned on start; destroyed after teardown. |

A client is always in **exactly one** room at a time:

- Before match start: `LobbyRoom`.
- During match: `MatchRoom`.
- After match: returns to `LobbyRoom` for rematch.

### 2.3 Authentication

For the vertical slice, authentication is **session-scoped and anonymous**:

- The server assigns a `playerId` and a `reconnectToken` on join.
- The client stores the token (e.g., `sessionStorage`) and presents it on reconnect.
- No accounts or passwords.

## 3. Session/lobby messages

### 3.1 Client → Server

```ts
// Base
interface C2SBase {
  seq: number;          // monotonic per client, used for dedup/ordering
  type: string;
}

// Create a session
interface CreateSession extends C2SBase {
  type: 'create_session';
  visibility: 'public' | 'private';
  playerName: string;
}

// Join by invite code
interface JoinSession extends C2SBase {
  type: 'join_session';
  code: string;
  playerName: string;
}

// Leave / disconnect
interface LeaveSession extends C2SBase {
  type: 'leave_session';
}

// Host updates configuration
interface UpdateConfig extends C2SBase {
  type: 'update_config';
  patch: Partial<MatchConfig>;
}

// Player requests a team assignment
interface AssignTeam extends C2SBase {
  type: 'assign_team';
  teamId: TeamId;
}

// Toggle ready state
interface SetReady extends C2SBase {
  type: 'set_ready';
  ready: boolean;
}

// Quick chat
interface Chat extends C2SBase {
  type: 'chat';
  text: string;         // quick-chat id or short text
}

// Host starts the match
interface StartMatch extends C2SBase {
  type: 'start_match';
}

// Host ends / closes the session
interface CloseSession extends C2SBase {
  type: 'close_session';
}

// Host chooses rematch or return-to-lobby from FINISHED
interface RematchRequest extends C2SBase {
  type: 'rematch_request';
  action: 'rematch' | 'return_to_lobby';
}
```

### 3.2 Server → Client

```ts
interface S2CBase {
  seq?: number;         // server sequence when relevant
  type: string;
}

// Full or incremental session snapshot
interface SessionSnapshot extends S2CBase {
  type: 'session_snapshot';
  session: SessionState;
}

// Configuration changed by host
interface ConfigUpdated extends S2CBase {
  type: 'config_updated';
  patch: Partial<MatchConfig>;
  invalidatedReady: boolean;
}

// Player joined
interface PlayerJoined extends S2CBase {
  type: 'player_joined';
  player: Player;
}

// Player left
interface PlayerLeft extends S2CBase {
  type: 'player_left';
  playerId: string;
}

// Team assignment result
interface TeamAssigned extends S2CBase {
  type: 'team_assigned';
  playerId: string;
  teamId: TeamId | null;
}

// Ready state changed
interface ReadyChanged extends S2CBase {
  type: 'ready_changed';
  playerId: string;
  ready: boolean;
}

// Host migrated
interface HostMigrated extends S2CBase {
  type: 'host_migrated';
  newHostPlayerId: string;
}

// Match is starting; client should load map and join MatchRoom
interface MatchStarting extends S2CBase {
  type: 'match_starting';
  matchId: string;
  lockedConfig: MatchConfig;
}

// Match start confirmed (after all clients loaded)
interface MatchStarted extends S2CBase {
  type: 'match_started';
  matchId: string;
  startTick: number;
}

// Chat message broadcast
interface ChatBroadcast extends S2CBase {
  type: 'chat';
  playerId: string;
  text: string;
}

// Error / rejection
interface ProtocolError extends S2CBase {
  type: 'error';
  code: string;         // e.g., 'not_host', 'invalid_config', 'session_full'
  message: string;
}

// Match results
interface MatchResults extends S2CBase {
  type: 'match_results';
  results: MatchResultsData;
}
```

### 3.3 State schemas

```ts
// Lifecycle

type LifecycleState =
  | 'OPEN'
  | 'CONFIGURING'
  | 'READY'
  | 'IN_PROGRESS'
  | 'FINISHED'
  | 'CLOSED';

// Identifiers
type WorldId = string;        // e.g. 'park', 'farm', 'desert'
type MapId = string;          // e.g. 'battle-hill'
type TeamId = 0 | 1 | 2 | 3;  // maps to team colour
type RecipeSetId = string;    // e.g. 'park-area', 'all-flame-weapons'

// Session state (server authoritative)
interface SessionState {
  id: string;
  code: string;                // 5-character invite code
  visibility: 'public' | 'private';
  lifecycle: LifecycleState;
  hostPlayerId: string;
  players: Player[];
  teams: Team[];
  config: MatchConfig;
  readyPlayerIds: string[];
  match: MatchRef | null;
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
  color: TeamColor;            // 'red' | 'blue' | 'green' | 'yellow'
  playerId: string | null;     // null if computer team
  isComputer: boolean;
  aiDifficulty: 'easy' | 'normal' | null;
}

interface MatchConfig {
  worldId: WorldId;
  mapId: MapId;
  battleType: 'deathmatch' | 'domination' | 'capture' | 'bombball';
  recipeSetId: RecipeSetId;
  padSize: 2 | 3;
  matchLimit: MatchLimit;
  computerTeams: number;       // 0..(maxTeams - humanTeams)
  computerDifficulty: 'easy' | 'normal';
  radarVisible: boolean;
  statsVisible: boolean;
}

interface MatchLimit {
  kind: 'time' | 'score';
  value: number;               // seconds or points
}

interface MatchRef {
  matchId: string;
  status: 'loading' | 'running' | 'completed';
}
```

## 4. Match commands and events

### 4.1 Client → Server: player input

Sent over the `MatchRoom` connection.

```ts
interface PlayerInput {
  type: 'player_input';
  seq: number;                 // input sequence number
  frame: number;               // simulation frame this input is for
  unitId: EntityId;            // controlled buddy
  actions: InputActions;
}

interface InputActions {
  moveX: number;               // -1..1
  moveZ: number;               // -1..1
  aimX: number;                // world-space look target
  aimY: number;
  aimZ: number;
  fire: boolean;
  jump: boolean;
  interact: boolean;           // pick up / drop / throw / enter vehicle
  breakUse: boolean;           // break crate / exit vehicle / taunt
  switchBuddy: boolean;
  buildShape?: PileShape;      // optional: which pile to build next
}

const PileShapes = [
  'single',           // 1 crate
  'two_side',         // 2 side-by-side
  'two_stack',        // 2 stacked
  'four_flat',        // 4 flat
  'four_wall',        // 4 wall
  'eight_cube',       // 8 cube
] as const;
```

### 4.2 Server → Client: snapshots and events

```ts
// Periodic authoritative snapshot (20 Hz)
interface MatchSnapshot {
  type: 'match_snapshot';
  tick: number;
  elapsedMs: number;
  teams: Record<TeamId, TeamState>;
  entities: EntitySnapshot[];
}

// Authoritative event (reliable delivery)
interface MatchEventMsg {
  type: 'match_event';
  event: MatchEvent;
}

interface MatchEndedMsg {
  type: 'match_ended';
  reason: 'victory' | 'time_limit' | 'score_limit' | 'forfeit';
  results: MatchResultsData;
}
```

### 4.3 Match event schema

```ts
interface MatchEvent {
  tick: number;
  type: MatchEventType;
  payload: unknown;
}

type MatchEventType =
  | 'entity_spawned'
  | 'entity_destroyed'
  | 'damage_dealt'
  | 'crate_picked_up'
  | 'crate_dropped'
  | 'crate_spawned'
  | 'recipe_built'
  | 'weapon_fired'
  | 'projectile_spawned'
  | 'projectile_impact'
  | 'score_changed'
  | 'base_destroyed'
  | 'buddy_died'
  | 'buddy_respawned'
  | 'match_ended';

interface DamageDealtPayload {
  targetId: EntityId;
  sourceId: EntityId;
  amount: number;
  lethal: boolean;
}

interface RecipeBuiltPayload {
  teamId: TeamId;
  padId: EntityId;
  pileShape: PileShape;
  isMega: boolean;
  toyId: ToyId;
}

interface ScoreChangedPayload {
  teamId: TeamId;
  delta: number;
  total: number;
  reason: string;
}

interface MatchResultsData {
  winningTeamId: TeamId | null;   // null for draw / forfeit
  teamResults: TeamResult[];
  durationMs: number;
  reason: string;
}

interface TeamResult {
  teamId: TeamId;
  score: number;
  kills: number;
  deaths: number;
  eliminated: boolean;
}
```

## 5. Validation and permissions

### 5.1 Server-side validation

Every C2S message is validated on the server:

- `seq` must be monotonic (duplicates ignored).
- `playerId` must match the authenticated room session.
- For host-only messages, `playerId === session.hostPlayerId`.
- `UpdateConfig.patch` is validated against the server-known registry:
  - `worldId` and `mapId` must exist.
  - `battleType` must be supported by the map.
  - `recipeSetId` must exist.
  - `padSize` must be supported (vertical slice: only `2`).
  - `matchLimit` must be within allowed range.
  - `computerTeams` must not exceed `maxTeams - humanPlayers`.
- `AssignTeam.teamId` must be within map capacity and not already assigned to another human.
- `StartMatch` requires `session.lifecycle === 'READY'` and `canStartMatch()` passes.

### 5.2 Client-side validation

Client validation is **UX-only**. The client mirrors registry data and highlights invalid choices, but the server is the source of truth.

### 5.3 Invalid input handling

- Malformed messages: log and drop; optionally disconnect after repeated violations.
- Stale inputs (frame older than server tick window): drop.
- Inputs for a unit not controlled by the player: drop and flag.
- Commands sent while session is `IN_PROGRESS` on `LobbyRoom`: error.

## 6. Lifecycle transitions and message flows

### 6.1 Create / join

```
Client A                                 Server
  │ create_session { name, visibility }     │
  │───────────────────────────────────────►│
  │          session_snapshot { session }   │
  │◄───────────────────────────────────────│
  │                                         │
  │ join_session { code, name }             │
  │───────────────────────────────────────►│ (Client B)
  │          session_snapshot { session }   │
  │◄───────────────────────────────────────│
  │            player_joined { player }     │
  │◄───────────────────────────────────────│ (broadcast to A)
```

### 6.2 Configure / ready / start

```
Host                                    Server
  │ update_config { patch }               │
  │─────────────────────────────────────►│
  │   config_updated { patch, invalidatedReady } │
  │◄─────────────────────────────────────│ (broadcast)
  │                                         │
  │ set_ready { true }                      │
  │─────────────────────────────────────►│
  │   ready_changed { playerId, true }    │
  │◄─────────────────────────────────────│ (broadcast)
  │                                         │
  │ start_match                             │
  │─────────────────────────────────────►│
  │   match_starting { matchId, lockedConfig } │
  │◄─────────────────────────────────────│ (broadcast)
```

### 6.3 In-match input flow

```
Client (every 16 ms)              MatchRoom (server)
  │ player_input { frame, actions } │
  │───────────────────────────────►│ buffered per frame
  │                                 │
  │◄──── match_snapshot (20 Hz) ────│
  │◄──── match_event (reliable) ────│
```

### 6.4 Match end / rematch

```
Server (MatchRoom)
  │ match_ended { results }
  │────────────────────────► Clients
  │
  ▼
LobbyRoom transitions to FINISHED
  │ match_results { results }
  │────────────────────────► Clients
  │
  ◄── rematch_request { action } from host
  │
  ▼
If 'rematch': clear ready, config preserved, lifecycle → CONFIGURING
If 'return_to_lobby': same transition (UI label differs)
```

## 7. Ordering, deduplication, and reconnect

### 7.1 Sequence numbers

- Each client maintains a monotonic `seq` for C2S messages.
- The server acknowledges the highest processed `seq` in snapshots.
- Duplicate or out-of-order C2S messages are ignored.

### 7.2 Input buffering

- The server buffers `PlayerInput` by `frame`.
- A frame is simulated when either:
  - all human players have provided input for that frame, or
  - a short timeout (e.g., 3 frames / 50 ms) has elapsed, in which case the missing input is treated as a no-op or extrapolated.
- This is an **input-delay + timeout** model, not lockstep; AI fills empty slots.

### 7.3 Reconnect

```
Client reconnects with reconnectToken
  │ join_or_create(sessionId, { token })
  │────────────────────────────────────► Server
  │  session_snapshot + (if IN_PROGRESS) match snapshot
  │◄────────────────────────────────────│
```

- On reconnect, the server re-sends the full session state and, if a match is running, the latest match snapshot.
- The client replays local inputs since the last acknowledged frame and reconciles.

## 8. Match configuration lock

When `StartMatch` succeeds, the server:

1. Validates `MatchConfig` against the registry.
2. Copies the config into an immutable `LockedMatchConfig`.
3. Spawns a `MatchRoom` with the locked config and a snapshot of teams/players.
4. Transitions `LobbyRoom` to `IN_PROGRESS`.

No lobby configuration changes are allowed while `lifecycle === 'IN_PROGRESS'`.

## 9. Registry contracts

The server exposes a read-only registry that the client caches:

```ts
interface ServerRegistry {
  protocolVersion: number;
  worlds: WorldMeta[];
  recipeSets: RecipeSetMeta[];
  battleTypes: BattleTypeMeta[];
}

interface WorldMeta {
  id: WorldId;
  name: string;
  maps: MapMeta[];
}

interface MapMeta {
  id: MapId;
  name: string;
  maxTeams: number;
  supportedBattleTypes: BattleType[];
  previewImageUrl?: string;
}

interface RecipeSetMeta {
  id: RecipeSetId;
  name: string;
  padSize: 2 | 3;
}
```

The client uses the registry to populate dropdowns. The server uses it to validate every `UpdateConfig` and `StartMatch`.

## 10. Quick-chat

For the vertical slice, chat is restricted to a small set of quick-chat strings to reduce moderation risk:

```ts
const QuickChat = [
  'GG',
  'WAIT',
  'GO',
  'THANKS',
  'NICE',
  'OOPS',
] as const;
```

Free-form text is rejected.

## 11. New protocol decisions vs. original

- **WebSocket/Colyseus rooms**: original was local split-screen; PC port uses a native lockstep protocol. This is a new web-native protocol.
- **Session invite codes and public/private visibility**: PC-port inspired; web-specific.
- **Input frame numbers and input-buffer timeout**: chosen for variable-latency internet play instead of deterministic lockstep.
- **Match snapshot at 20 Hz + events**: new interpolation-friendly model.
- **Reconnect token**: new reliability feature.
- **Quick-chat only**: moderation simplification.
- **Explicit rematch / return-to-lobby messages**: UX convenience not present in original.
