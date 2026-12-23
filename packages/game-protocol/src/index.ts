import { z } from 'zod';
import type { TeamId, Vec3 } from '@team-buddies/game-core';

export const PROTOCOL_VERSION = 1;

// ---------------------------------------------------------------------------
// Shared primitive / value types
// ---------------------------------------------------------------------------

export type WorldId = string;
export type MapId = string;
export type RecipeSetId = string;
export type EntityId = string;
export type ToyId = string;

export const BattleTypeSchema = z.enum([
  'deathmatch',
  'domination',
  'capture',
  'bombball',
]);
export type BattleType = z.infer<typeof BattleTypeSchema>;

export const TeamColorSchema = z.enum(['red', 'blue', 'green', 'yellow']);
export type TeamColor = z.infer<typeof TeamColorSchema>;

export const LifecycleStateSchema = z.enum([
  'OPEN',
  'CONFIGURING',
  'READY',
  'IN_PROGRESS',
  'FINISHED',
  'CLOSED',
]);
export type LifecycleState = z.infer<typeof LifecycleStateSchema>;

export const Vec3Schema: z.ZodType<Vec3> = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number(),
});

export const TeamIdSchema: z.ZodType<TeamId> = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

// ---------------------------------------------------------------------------
// Match configuration
// ---------------------------------------------------------------------------

export const MatchLimitSchema = z.object({
  kind: z.enum(['time', 'score']),
  value: z.number().int().positive(),
});
export type MatchLimit = z.infer<typeof MatchLimitSchema>;

export const MatchConfigSchema = z.object({
  worldId: z.string().min(1),
  mapId: z.string().min(1),
  battleType: BattleTypeSchema,
  recipeSetId: z.string().min(1),
  padSize: z.literal(2).or(z.literal(3)),
  matchLimit: MatchLimitSchema,
  computerTeams: z.number().int().min(0),
  computerDifficulty: z.enum(['easy', 'normal']),
  radarVisible: z.boolean(),
  statsVisible: z.boolean(),
});
export type MatchConfig = z.infer<typeof MatchConfigSchema>;

// Immutable copy used once a match starts.
export type LockedMatchConfig = Readonly<MatchConfig>;

// ---------------------------------------------------------------------------
// Session / lobby state
// ---------------------------------------------------------------------------

export const PlayerSchema = z.object({
  id: z.string(),
  name: z.string(),
  isHost: z.boolean(),
  teamId: TeamIdSchema.nullable(),
  status: z.enum(['connected', 'disconnected']),
  latencyMs: z.number().int().min(0),
});
export type Player = z.infer<typeof PlayerSchema>;

export const TeamSchema = z.object({
  id: TeamIdSchema,
  name: z.string(),
  color: TeamColorSchema,
  playerId: z.string().nullable(),
  isComputer: z.boolean(),
  aiDifficulty: z.enum(['easy', 'normal']).nullable(),
});
export type Team = z.infer<typeof TeamSchema>;

export const MatchRefSchema = z.object({
  matchId: z.string(),
  status: z.enum(['loading', 'running', 'completed']),
});
export type MatchRef = z.infer<typeof MatchRefSchema>;

export const SessionStateSchema = z.object({
  id: z.string(),
  code: z.string().length(5),
  visibility: z.enum(['public', 'private']),
  lifecycle: LifecycleStateSchema,
  hostPlayerId: z.string(),
  players: z.array(PlayerSchema),
  teams: z.array(TeamSchema),
  config: MatchConfigSchema,
  readyPlayerIds: z.array(z.string()),
  match: MatchRefSchema.nullable(),
});
export type SessionState = z.infer<typeof SessionStateSchema>;

// ---------------------------------------------------------------------------
// Pile shapes and quick chat
// ---------------------------------------------------------------------------

export const PileShapes = [
  'one',
  'two_side',
  'two_stack',
  'four_flat',
  'four_wall',
  'eight_cube',
] as const;
export const PileShapeSchema = z.enum(PileShapes);
export type PileShape = z.infer<typeof PileShapeSchema>;

export const QuickChat = ['GG', 'WAIT', 'GO', 'THANKS', 'NICE', 'OOPS'] as const;
export const QuickChatSchema = z.enum(QuickChat);
export type QuickChatId = z.infer<typeof QuickChatSchema>;

// ---------------------------------------------------------------------------
// Client -> Server messages (lobby + match)
// ---------------------------------------------------------------------------

export const C2SBaseSchema = z.object({
  seq: z.number().int().nonnegative(),
  type: z.string(),
});
export type C2SBase = z.infer<typeof C2SBaseSchema>;

export const CreateSessionSchema = C2SBaseSchema.extend({
  type: z.literal('create_session'),
  visibility: z.enum(['public', 'private']),
  playerName: z.string().min(1).max(32),
});
export type CreateSession = z.infer<typeof CreateSessionSchema>;

export const JoinSessionSchema = C2SBaseSchema.extend({
  type: z.literal('join_session'),
  code: z.string().length(5),
  playerName: z.string().min(1).max(32),
});
export type JoinSession = z.infer<typeof JoinSessionSchema>;

export const LeaveSessionSchema = C2SBaseSchema.extend({
  type: z.literal('leave_session'),
});
export type LeaveSession = z.infer<typeof LeaveSessionSchema>;

export const UpdateConfigSchema = C2SBaseSchema.extend({
  type: z.literal('update_config'),
  patch: MatchConfigSchema.partial(),
});
export type UpdateConfig = z.infer<typeof UpdateConfigSchema>;

export const AssignTeamSchema = C2SBaseSchema.extend({
  type: z.literal('assign_team'),
  teamId: TeamIdSchema,
});
export type AssignTeam = z.infer<typeof AssignTeamSchema>;

export const SetReadySchema = C2SBaseSchema.extend({
  type: z.literal('set_ready'),
  ready: z.boolean(),
});
export type SetReady = z.infer<typeof SetReadySchema>;

export const ChatSchema = C2SBaseSchema.extend({
  type: z.literal('chat'),
  text: QuickChatSchema,
});
export type Chat = z.infer<typeof ChatSchema>;

export const StartMatchSchema = C2SBaseSchema.extend({
  type: z.literal('start_match'),
});
export type StartMatch = z.infer<typeof StartMatchSchema>;

export const CloseSessionSchema = C2SBaseSchema.extend({
  type: z.literal('close_session'),
});
export type CloseSession = z.infer<typeof CloseSessionSchema>;

export const RematchRequestSchema = C2SBaseSchema.extend({
  type: z.literal('rematch_request'),
  action: z.enum(['rematch', 'return_to_lobby']),
});
export type RematchRequest = z.infer<typeof RematchRequestSchema>;

// In-match input
export const InputActionsSchema = z.object({
  moveX: z.number().min(-1).max(1),
  moveZ: z.number().min(-1).max(1),
  aimX: z.number(),
  aimY: z.number(),
  aimZ: z.number(),
  fire: z.boolean(),
  jump: z.boolean(),
  interact: z.boolean(),
  breakUse: z.boolean(),
  switchBuddy: z.boolean(),
  buildShape: PileShapeSchema.optional(),
});
export type InputActions = z.infer<typeof InputActionsSchema>;

export const PlayerInputSchema = C2SBaseSchema.extend({
  type: z.literal('player_input'),
  frame: z.number().int().nonnegative(),
  unitId: z.string(),
  actions: InputActionsSchema,
});
export type PlayerInput = z.infer<typeof PlayerInputSchema>;

// Canonical match command shape consumed by the simulation layer.
export interface PlayerCommand {
  frame: number;
  playerId: string;
  unitId: EntityId;
  actions: InputActions;
}

export const ClientToServerSchema = z.discriminatedUnion('type', [
  CreateSessionSchema,
  JoinSessionSchema,
  LeaveSessionSchema,
  UpdateConfigSchema,
  AssignTeamSchema,
  SetReadySchema,
  ChatSchema,
  StartMatchSchema,
  CloseSessionSchema,
  RematchRequestSchema,
  PlayerInputSchema,
]);
export type ClientToServer = z.infer<typeof ClientToServerSchema>;

export type C2SAction = ClientToServer['type'];

// ---------------------------------------------------------------------------
// Server -> Client messages (lobby + match)
// ---------------------------------------------------------------------------

export const S2CBaseSchema = z.object({
  seq: z.number().int().nonnegative().optional(),
  type: z.string(),
});
export type S2CBase = z.infer<typeof S2CBaseSchema>;

export const SessionSnapshotSchema = S2CBaseSchema.extend({
  type: z.literal('session_snapshot'),
  session: SessionStateSchema,
});
export type SessionSnapshot = z.infer<typeof SessionSnapshotSchema>;

export const ConfigUpdatedSchema = S2CBaseSchema.extend({
  type: z.literal('config_updated'),
  patch: MatchConfigSchema.partial(),
  invalidatedReady: z.boolean(),
});
export type ConfigUpdated = z.infer<typeof ConfigUpdatedSchema>;

export const PlayerJoinedSchema = S2CBaseSchema.extend({
  type: z.literal('player_joined'),
  player: PlayerSchema,
});
export type PlayerJoined = z.infer<typeof PlayerJoinedSchema>;

export const PlayerLeftSchema = S2CBaseSchema.extend({
  type: z.literal('player_left'),
  playerId: z.string(),
});
export type PlayerLeft = z.infer<typeof PlayerLeftSchema>;

export const TeamAssignedSchema = S2CBaseSchema.extend({
  type: z.literal('team_assigned'),
  playerId: z.string(),
  teamId: TeamIdSchema.nullable(),
});
export type TeamAssigned = z.infer<typeof TeamAssignedSchema>;

export const ReadyChangedSchema = S2CBaseSchema.extend({
  type: z.literal('ready_changed'),
  playerId: z.string(),
  ready: z.boolean(),
});
export type ReadyChanged = z.infer<typeof ReadyChangedSchema>;

export const HostMigratedSchema = S2CBaseSchema.extend({
  type: z.literal('host_migrated'),
  newHostPlayerId: z.string(),
});
export type HostMigrated = z.infer<typeof HostMigratedSchema>;

export const MatchStartingSchema = S2CBaseSchema.extend({
  type: z.literal('match_starting'),
  matchId: z.string(),
  lockedConfig: MatchConfigSchema,
});
export type MatchStarting = z.infer<typeof MatchStartingSchema>;

export const MatchStartedSchema = S2CBaseSchema.extend({
  type: z.literal('match_started'),
  matchId: z.string(),
  startTick: z.number().int().nonnegative(),
});
export type MatchStarted = z.infer<typeof MatchStartedSchema>;

export const ChatBroadcastSchema = S2CBaseSchema.extend({
  type: z.literal('chat'),
  playerId: z.string(),
  text: z.string(),
});
export type ChatBroadcast = z.infer<typeof ChatBroadcastSchema>;

export const ProtocolErrorSchema = S2CBaseSchema.extend({
  type: z.literal('error'),
  code: z.string(),
  message: z.string(),
});
export type ProtocolError = z.infer<typeof ProtocolErrorSchema>;

export const ServerToClientSchema = z.discriminatedUnion('type', [
  SessionSnapshotSchema,
  ConfigUpdatedSchema,
  PlayerJoinedSchema,
  PlayerLeftSchema,
  TeamAssignedSchema,
  ReadyChangedSchema,
  HostMigratedSchema,
  MatchStartingSchema,
  MatchStartedSchema,
  ChatBroadcastSchema,
  ProtocolErrorSchema,
]);
export type ServerToClient = z.infer<typeof ServerToClientSchema>;

// ---------------------------------------------------------------------------
// Match snapshots and events
// ---------------------------------------------------------------------------

export const TeamStateSchema = z.object({
  id: TeamIdSchema,
  score: z.number().int().min(0),
  kills: z.number().int().min(0),
  deaths: z.number().int().min(0),
  eliminated: z.boolean(),
});
export type TeamState = z.infer<typeof TeamStateSchema>;

export const EntitySnapshotSchema = z.object({
  id: z.string(),
  kind: z.enum(['buddy', 'crate', 'projectile', 'vehicle', 'base', 'pad', 'turret', 'powerup']),
  teamId: TeamIdSchema.optional(),
  position: Vec3Schema,
  velocity: Vec3Schema,
  health: z.number(),
});
export type EntitySnapshot = z.infer<typeof EntitySnapshotSchema>;

export const MatchSnapshotSchema = S2CBaseSchema.extend({
  type: z.literal('match_snapshot'),
  tick: z.number().int().nonnegative(),
  elapsedMs: z.number(),
  teams: z.record(z.string(), TeamStateSchema),
  entities: z.array(EntitySnapshotSchema),
});
export type MatchSnapshot = z.infer<typeof MatchSnapshotSchema>;

export const MatchEventTypeSchema = z.enum([
  'entity_spawned',
  'entity_destroyed',
  'damage_dealt',
  'crate_picked_up',
  'crate_dropped',
  'crate_spawned',
  'crate_stacked',
  'recipe_built',
  'weapon_fired',
  'projectile_spawned',
  'projectile_impact',
  'score_changed',
  'base_destroyed',
  'buddy_died',
  'buddy_respawned',
  'match_ended',
]);
export type MatchEventType = z.infer<typeof MatchEventTypeSchema>;

export const MatchEventSchema = z.object({
  tick: z.number().int().nonnegative(),
  type: MatchEventTypeSchema,
  payload: z.unknown(),
});
export type MatchEvent = z.infer<typeof MatchEventSchema>;

export const MatchEventMsgSchema = S2CBaseSchema.extend({
  type: z.literal('match_event'),
  event: MatchEventSchema,
});
export type MatchEventMsg = z.infer<typeof MatchEventMsgSchema>;

export const DamageDealtPayloadSchema = z.object({
  targetId: z.string(),
  sourceId: z.string(),
  amount: z.number(),
  lethal: z.boolean(),
});
export type DamageDealtPayload = z.infer<typeof DamageDealtPayloadSchema>;

export const RecipeBuiltPayloadSchema = z.object({
  teamId: TeamIdSchema,
  padId: z.string(),
  pileShape: PileShapeSchema,
  isMega: z.boolean(),
  toyId: z.string(),
});
export type RecipeBuiltPayload = z.infer<typeof RecipeBuiltPayloadSchema>;

export const ScoreChangedPayloadSchema = z.object({
  teamId: TeamIdSchema,
  delta: z.number(),
  total: z.number(),
  reason: z.string(),
});
export type ScoreChangedPayload = z.infer<typeof ScoreChangedPayloadSchema>;

export const TeamResultSchema = z.object({
  teamId: TeamIdSchema,
  score: z.number().int().min(0),
  kills: z.number().int().min(0),
  deaths: z.number().int().min(0),
  eliminated: z.boolean(),
});
export type TeamResult = z.infer<typeof TeamResultSchema>;

export const MatchResultsDataSchema = z.object({
  winningTeamId: TeamIdSchema.nullable(),
  teamResults: z.array(TeamResultSchema),
  durationMs: z.number(),
  reason: z.string(),
});
export type MatchResultsData = z.infer<typeof MatchResultsDataSchema>;

export const MatchEndedSchema = S2CBaseSchema.extend({
  type: z.literal('match_ended'),
  reason: z.enum(['victory', 'time_limit', 'score_limit', 'forfeit']),
  results: MatchResultsDataSchema,
});
export type MatchEnded = z.infer<typeof MatchEndedSchema>;

export const MatchServerToClientSchema = z.discriminatedUnion('type', [
  MatchSnapshotSchema,
  MatchEventMsgSchema,
  MatchEndedSchema,
]);
export type MatchServerToClient = z.infer<typeof MatchServerToClientSchema>;

// ---------------------------------------------------------------------------
// Registry contracts used for server-side config validation
// ---------------------------------------------------------------------------

export const MapMetaSchema = z.object({
  id: z.string(),
  name: z.string(),
  maxTeams: z.number().int().min(2).max(4),
  supportedBattleTypes: z.array(BattleTypeSchema),
  previewImageUrl: z.string().optional(),
});
export type MapMeta = z.infer<typeof MapMetaSchema>;

export const WorldMetaSchema = z.object({
  id: z.string(),
  name: z.string(),
  maps: z.array(MapMetaSchema),
});
export type WorldMeta = z.infer<typeof WorldMetaSchema>;

export const RecipeSetMetaSchema = z.object({
  id: z.string(),
  name: z.string(),
  padSize: z.literal(2).or(z.literal(3)),
});
export type RecipeSetMeta = z.infer<typeof RecipeSetMetaSchema>;

export const BattleTypeMetaSchema = z.object({
  id: BattleTypeSchema,
  name: z.string(),
});
export type BattleTypeMeta = z.infer<typeof BattleTypeMetaSchema>;

export const ServerRegistrySchema = z.object({
  protocolVersion: z.number().int().positive(),
  worlds: z.array(WorldMetaSchema),
  recipeSets: z.array(RecipeSetMetaSchema),
  battleTypes: z.array(BattleTypeMetaSchema),
});
export type ServerRegistry = z.infer<typeof ServerRegistrySchema>;

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

export interface ConfigValidationResult {
  valid: boolean;
  errors: string[];
}

export const HOST_ACTIONS: ReadonlySet<C2SAction> = new Set([
  'update_config',
  'start_match',
  'close_session',
  'rematch_request',
]);

export function isHostAction(action: C2SAction): boolean {
  return HOST_ACTIONS.has(action);
}

export function validateMatchConfig(
  cfg: MatchConfig,
  registry: ServerRegistry
): ConfigValidationResult {
  const errors: string[] = [];

  const world = registry.worlds.find((w) => w.id === cfg.worldId);
  if (!world) {
    errors.push(`Unknown world: ${cfg.worldId}`);
  }

  const map = world?.maps.find((m) => m.id === cfg.mapId);
  if (!map) {
    errors.push(`Unknown map: ${cfg.mapId}`);
  }

  if (map && !map.supportedBattleTypes.includes(cfg.battleType)) {
    errors.push(`Battle type ${cfg.battleType} is not supported by map ${cfg.mapId}`);
  }

  if (!registry.recipeSets.some((rs) => rs.id === cfg.recipeSetId)) {
    errors.push(`Unknown recipe set: ${cfg.recipeSetId}`);
  }

  if (![2, 3].includes(cfg.padSize)) {
    errors.push(`Invalid pad size: ${cfg.padSize}`);
  }

  const recipeSet = registry.recipeSets.find((rs) => rs.id === cfg.recipeSetId);
  if (recipeSet && recipeSet.padSize !== cfg.padSize) {
    errors.push(`Recipe set ${cfg.recipeSetId} requires pad size ${recipeSet.padSize}`);
  }

  if (cfg.matchLimit.value <= 0) {
    errors.push('Match limit value must be positive');
  }

  if (cfg.computerTeams < 0) {
    errors.push('computerTeams cannot be negative');
  }

  return { valid: errors.length === 0, errors };
}

export interface CanStartMatchOptions {
  minPlayers?: number;
}

export function canStartMatch(
  session: SessionState,
  registry: ServerRegistry,
  opts: CanStartMatchOptions = {}
): ConfigValidationResult {
  const errors: string[] = [];

  if (session.lifecycle !== 'READY') {
    errors.push(`Session is not READY (current: ${session.lifecycle})`);
  }

  const humanPlayers = session.players;
  const minPlayers = opts.minPlayers ?? 1;
  if (humanPlayers.length < minPlayers) {
    errors.push(`Need at least ${minPlayers} human player(s)`);
  }

  const unreadyHumans = humanPlayers.filter((p) => !session.readyPlayerIds.includes(p.id));
  if (unreadyHumans.length > 0) {
    errors.push('Not all human players are ready');
  }

  const configValidation = validateMatchConfig(session.config, registry);
  errors.push(...configValidation.errors);

  return { valid: errors.length === 0, errors };
}
