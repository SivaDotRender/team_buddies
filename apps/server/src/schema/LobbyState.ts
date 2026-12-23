import { schema } from '@colyseus/schema';
import type { SchemaType } from '@colyseus/schema';

export const MatchLimitState = schema({
  kind: 'string',
  value: 'number',
});
export type MatchLimitState = SchemaType<typeof MatchLimitState>;

export const MatchConfigState = schema({
  worldId: 'string',
  mapId: 'string',
  battleType: 'string',
  recipeSetId: 'string',
  padSize: 'number',
  matchLimit: MatchLimitState,
  computerTeams: 'number',
  computerDifficulty: 'string',
  radarVisible: 'boolean',
  statsVisible: 'boolean',
});
export type MatchConfigState = SchemaType<typeof MatchConfigState>;

export const PlayerState = schema({
  id: 'string',
  name: 'string',
  isHost: 'boolean',
  teamId: 'number',
  status: 'string',
  latencyMs: 'number',
});
export type PlayerState = SchemaType<typeof PlayerState>;

export const TeamState = schema({
  id: 'number',
  name: 'string',
  color: 'string',
  playerId: 'string',
  isComputer: 'boolean',
  aiDifficulty: 'string',
});
export type TeamState = SchemaType<typeof TeamState>;

export const MatchRefState = schema({
  matchId: 'string',
  status: 'string',
});
export type MatchRefState = SchemaType<typeof MatchRefState>;

export const LobbyState = schema({
  id: 'string',
  code: 'string',
  visibility: 'string',
  lifecycle: 'string',
  hostPlayerId: 'string',
  players: { array: PlayerState },
  teams: { array: TeamState },
  config: MatchConfigState,
  readyPlayerIds: { array: 'string' },
  match: MatchRefState,
});
export type LobbyState = SchemaType<typeof LobbyState>;
