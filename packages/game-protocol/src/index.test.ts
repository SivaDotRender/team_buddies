import { describe, expect, it } from 'vitest';
import {
  AssignTeamSchema,
  BattleTypeSchema,
  ChatBroadcastSchema,
  ChatSchema,
  ClientToServerSchema,
  CloseSessionSchema,
  ConfigUpdatedSchema,
  CreateSessionSchema,
  HostMigratedSchema,
  InputActionsSchema,
  JoinSessionSchema,
  LeaveSessionSchema,
  LifecycleStateSchema,
  MatchConfigSchema,
  MatchEndedSchema,
  MatchEventMsgSchema,
  MatchEventSchema,
  MatchResultsDataSchema,
  MatchSnapshotSchema,
  MatchStartedSchema,
  MatchStartingSchema,
  PlayerInputSchema,
  PlayerJoinedSchema,
  PlayerLeftSchema,
  PROTOCOL_VERSION,
  ProtocolErrorSchema,
  ReadyChangedSchema,
  RematchRequestSchema,
  ServerRegistrySchema,
  ServerToClientSchema,
  SessionSnapshotSchema,
  SessionStateSchema,
  SetReadySchema,
  StartMatchSchema,
  TeamAssignedSchema,
  TeamIdSchema,
  UpdateConfigSchema,
  Vec3Schema,
  canStartMatch,
  isHostAction,
  validateMatchConfig,
} from './index.js';
import type { BattleType, MatchConfig, SessionState } from './index.js';

const baseConfig = {
  worldId: 'park',
  mapId: 'battle-hill',
  battleType: 'deathmatch',
  recipeSetId: 'park-area',
  padSize: 2,
  matchLimit: { kind: 'time', value: 300 },
  computerTeams: 0,
  computerDifficulty: 'normal',
  radarVisible: true,
  statsVisible: true,
} satisfies MatchConfig;

const baseSession = {
  id: 'session-1',
  code: 'ABCDE',
  visibility: 'private',
  lifecycle: 'CONFIGURING',
  hostPlayerId: 'player-1',
  players: [
    {
      id: 'player-1',
      name: 'Host',
      isHost: true,
      teamId: 0,
      status: 'connected',
      latencyMs: 0,
    },
  ],
  teams: [
    {
      id: 0,
      name: 'Red Team',
      color: 'red',
      playerId: 'player-1',
      isComputer: false,
      aiDifficulty: null,
    },
  ],
  config: baseConfig,
  readyPlayerIds: [] as string[],
  match: null,
} satisfies SessionState;

const baseRegistry = {
  protocolVersion: PROTOCOL_VERSION,
  worlds: [
    {
      id: 'park',
      name: 'Park',
      maps: [
        {
          id: 'battle-hill',
          name: 'Battle Hill',
          maxTeams: 4,
          supportedBattleTypes: ['deathmatch', 'domination'] as BattleType[],
        },
      ],
    },
  ],
  recipeSets: [{ id: 'park-area', name: 'Park Area', padSize: 2 as const }],
  battleTypes: [{ id: 'deathmatch' as const, name: 'Deathmatch' }],
};

describe('game-protocol core exports', () => {
  it('exports a protocol version', () => {
    expect(PROTOCOL_VERSION).toBe(1);
  });

  it('validates a Vec3', () => {
    expect(Vec3Schema.parse({ x: 1, y: 2, z: 3 })).toEqual({ x: 1, y: 2, z: 3 });
    expect(() => Vec3Schema.parse({ x: 1, y: 2 })).toThrow();
  });

  it('validates TeamId', () => {
    expect(TeamIdSchema.parse(0)).toBe(0);
    expect(TeamIdSchema.parse(3)).toBe(3);
    expect(() => TeamIdSchema.parse(4)).toThrow();
  });
});

describe('MatchConfig and SessionState schemas', () => {
  it('validates a minimal MatchConfig', () => {
    expect(MatchConfigSchema.parse(baseConfig)).toEqual(baseConfig);
  });

  it('rejects an invalid battle type', () => {
    expect(() =>
      MatchConfigSchema.parse({ ...baseConfig, battleType: 'invalid' })
    ).toThrow();
  });

  it('rejects pad sizes other than 2 or 3', () => {
    expect(() => MatchConfigSchema.parse({ ...baseConfig, padSize: 4 })).toThrow();
  });

  it('validates a minimal SessionState', () => {
    expect(SessionStateSchema.parse(baseSession)).toEqual(baseSession);
  });

  it('rejects a non-5-character session code', () => {
    expect(() => SessionStateSchema.parse({ ...baseSession, code: 'ABCD' })).toThrow();
  });
});

describe('C2S message schemas', () => {
  it('validates create_session', () => {
    const msg = { seq: 1, type: 'create_session', visibility: 'public', playerName: 'Alice' };
    expect(CreateSessionSchema.parse(msg)).toEqual(msg);
    expect(ClientToServerSchema.parse(msg)).toEqual(msg);
  });

  it('validates join_session', () => {
    const msg = { seq: 2, type: 'join_session', code: 'XZY12', playerName: 'Bob' };
    expect(JoinSessionSchema.parse(msg)).toEqual(msg);
    expect(ClientToServerSchema.parse(msg)).toEqual(msg);
  });

  it('validates leave_session', () => {
    const msg = { seq: 3, type: 'leave_session' };
    expect(LeaveSessionSchema.parse(msg)).toEqual(msg);
    expect(ClientToServerSchema.parse(msg)).toEqual(msg);
  });

  it('validates update_config', () => {
    const msg = {
      seq: 4,
      type: 'update_config',
      patch: { computerTeams: 1 },
    };
    expect(UpdateConfigSchema.parse(msg)).toEqual(msg);
    expect(ClientToServerSchema.parse(msg)).toEqual(msg);
  });

  it('validates assign_team', () => {
    const msg = { seq: 5, type: 'assign_team', teamId: 1 };
    expect(AssignTeamSchema.parse(msg)).toEqual(msg);
    expect(ClientToServerSchema.parse(msg)).toEqual(msg);
  });

  it('validates set_ready', () => {
    const msg = { seq: 6, type: 'set_ready', ready: true };
    expect(SetReadySchema.parse(msg)).toEqual(msg);
    expect(ClientToServerSchema.parse(msg)).toEqual(msg);
  });

  it('validates quick chat and rejects free-form text', () => {
    const msg = { seq: 7, type: 'chat', text: 'GG' };
    expect(ChatSchema.parse(msg)).toEqual(msg);
    expect(ClientToServerSchema.parse(msg)).toEqual(msg);
    expect(() => ChatSchema.parse({ ...msg, text: 'hello world' })).toThrow();
  });

  it('validates start_match, close_session and rematch_request', () => {
    expect(StartMatchSchema.parse({ seq: 8, type: 'start_match' })).toEqual({
      seq: 8,
      type: 'start_match',
    });
    expect(CloseSessionSchema.parse({ seq: 9, type: 'close_session' })).toEqual({
      seq: 9,
      type: 'close_session',
    });
    expect(
      RematchRequestSchema.parse({ seq: 10, type: 'rematch_request', action: 'rematch' })
    ).toEqual({ seq: 10, type: 'rematch_request', action: 'rematch' });
  });

  it('validates player_input', () => {
    const actions = {
      moveX: 0.5,
      moveZ: -0.25,
      aimX: 1,
      aimY: 2,
      aimZ: 3,
      fire: false,
      jump: true,
      interact: false,
      breakUse: false,
      switchBuddy: false,
      buildShape: 'four_flat' as const,
    };
    const msg = {
      seq: 11,
      type: 'player_input' as const,
      frame: 60,
      unitId: 'buddy-1',
      actions,
    };
    expect(InputActionsSchema.parse(actions)).toEqual(actions);
    expect(PlayerInputSchema.parse(msg)).toEqual(msg);
    expect(ClientToServerSchema.parse(msg)).toEqual(msg);
  });

  it('rejects unknown C2S message types', () => {
    expect(() => ClientToServerSchema.parse({ seq: 1, type: 'unknown' })).toThrow();
  });
});

describe('S2C message schemas', () => {
  it('validates session_snapshot', () => {
    const msg = { type: 'session_snapshot', session: baseSession };
    expect(SessionSnapshotSchema.parse(msg)).toEqual(msg);
    expect(ServerToClientSchema.parse(msg)).toEqual(msg);
  });

  it('validates config_updated', () => {
    const msg = { type: 'config_updated', patch: { computerTeams: 1 }, invalidatedReady: true };
    expect(ConfigUpdatedSchema.parse(msg)).toEqual(msg);
    expect(ServerToClientSchema.parse(msg)).toEqual(msg);
  });

  it('validates player_joined and player_left', () => {
    const player = baseSession.players[0];
    expect(PlayerJoinedSchema.parse({ type: 'player_joined', player })).toEqual({
      type: 'player_joined',
      player,
    });
    expect(PlayerLeftSchema.parse({ type: 'player_left', playerId: 'p2' })).toEqual({
      type: 'player_left',
      playerId: 'p2',
    });
  });

  it('validates team_assigned and ready_changed', () => {
    expect(TeamAssignedSchema.parse({ type: 'team_assigned', playerId: 'p2', teamId: 2 })).toEqual({
      type: 'team_assigned',
      playerId: 'p2',
      teamId: 2,
    });
    expect(ReadyChangedSchema.parse({ type: 'ready_changed', playerId: 'p2', ready: true })).toEqual(
      { type: 'ready_changed', playerId: 'p2', ready: true }
    );
  });

  it('validates host_migrated, match_starting, match_started', () => {
    expect(HostMigratedSchema.parse({ type: 'host_migrated', newHostPlayerId: 'p2' })).toEqual({
      type: 'host_migrated',
      newHostPlayerId: 'p2',
    });
    expect(
      MatchStartingSchema.parse({ type: 'match_starting', matchId: 'm1', lockedConfig: baseConfig })
    ).toEqual({ type: 'match_starting', matchId: 'm1', lockedConfig: baseConfig });
    expect(MatchStartedSchema.parse({ type: 'match_started', matchId: 'm1', startTick: 0 })).toEqual(
      { type: 'match_started', matchId: 'm1', startTick: 0 }
    );
  });

  it('validates chat broadcast and error', () => {
    expect(ChatBroadcastSchema.parse({ type: 'chat', playerId: 'p1', text: 'GG' })).toEqual({
      type: 'chat',
      playerId: 'p1',
      text: 'GG',
    });
    expect(
      ProtocolErrorSchema.parse({ type: 'error', code: 'not_host', message: 'Not the host' })
    ).toEqual({ type: 'error', code: 'not_host', message: 'Not the host' });
  });

  it('rejects unknown S2C message types', () => {
    expect(() => ServerToClientSchema.parse({ type: 'unknown' })).toThrow();
  });
});

describe('Match snapshots and events', () => {
  it('validates a match_snapshot', () => {
    const snapshot = {
      type: 'match_snapshot',
      tick: 120,
      elapsedMs: 2000,
      teams: {
        0: { id: 0, score: 0, kills: 1, deaths: 0, eliminated: false },
        1: { id: 1, score: 0, kills: 0, deaths: 1, eliminated: false },
      },
      entities: [
        {
          id: 'buddy-1',
          kind: 'buddy',
          teamId: 0,
          position: { x: 0, y: 0, z: 0 },
          velocity: { x: 0, y: 0, z: 0 },
          health: 100,
        },
      ],
    };
    expect(MatchSnapshotSchema.parse(snapshot)).toEqual(snapshot);
  });

  it('validates match_event and match_ended', () => {
    const event = { tick: 60, type: 'damage_dealt', payload: { targetId: 'b2', sourceId: 'b1', amount: 25, lethal: false } };
    expect(MatchEventSchema.parse(event)).toEqual(event);
    expect(MatchEventMsgSchema.parse({ type: 'match_event', event })).toEqual({
      type: 'match_event',
      event,
    });

    const results = {
      winningTeamId: 0,
      teamResults: [
        { teamId: 0, score: 10, kills: 5, deaths: 2, eliminated: false },
        { teamId: 1, score: 2, kills: 2, deaths: 5, eliminated: true },
      ],
      durationMs: 120000,
      reason: 'Victory',
    };
    expect(MatchResultsDataSchema.parse(results)).toEqual(results);
    expect(
      MatchEndedSchema.parse({ type: 'match_ended', reason: 'victory', results })
    ).toEqual({ type: 'match_ended', reason: 'victory', results });
  });
});

describe('Validation helpers', () => {
  it('isHostAction returns true only for host-only actions', () => {
    expect(isHostAction('update_config')).toBe(true);
    expect(isHostAction('start_match')).toBe(true);
    expect(isHostAction('close_session')).toBe(true);
    expect(isHostAction('rematch_request')).toBe(true);
    expect(isHostAction('set_ready')).toBe(false);
    expect(isHostAction('assign_team')).toBe(false);
    expect(isHostAction('chat')).toBe(false);
  });

  it('validateMatchConfig accepts a valid config', () => {
    const result = validateMatchConfig(baseConfig, baseRegistry);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('validateMatchConfig rejects unknown world, map, recipe set and unsupported battle type', () => {
    const badConfig = {
      ...baseConfig,
      worldId: 'desert',
      mapId: 'dunes',
      battleType: 'bombball' as const,
      recipeSetId: 'desert-area',
    };
    const result = validateMatchConfig(badConfig, baseRegistry);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Unknown world: desert');
    expect(result.errors).toContain('Unknown map: dunes');
    expect(result.errors).toContain('Unknown recipe set: desert-area');
  });

  it('validateMatchConfig rejects mismatched recipe set pad size', () => {
    const registry = {
      ...baseRegistry,
      recipeSets: [{ id: 'park-area', name: 'Park Area', padSize: 3 as const }],
    };
    const result = validateMatchConfig(baseConfig, registry);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Recipe set park-area requires pad size 3');
  });

  it('canStartMatch accepts a READY session with all humans ready', () => {
    const session = {
      ...baseSession,
      lifecycle: 'READY' as const,
      readyPlayerIds: ['player-1'],
    };
    const result = canStartMatch(session, baseRegistry);
    expect(result.valid).toBe(true);
  });

  it('canStartMatch rejects a non-READY session', () => {
    const result = canStartMatch(baseSession, baseRegistry);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Session is not READY (current: CONFIGURING)');
  });

  it('canStartMatch rejects when not all humans are ready', () => {
    const session = {
      ...baseSession,
      lifecycle: 'READY' as const,
      readyPlayerIds: [] as string[],
    };
    const result = canStartMatch(session, baseRegistry);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Not all human players are ready');
  });

  it('canStartMatch rejects an invalid config', () => {
    const session = {
      ...baseSession,
      lifecycle: 'READY' as const,
      readyPlayerIds: ['player-1'],
      config: { ...baseConfig, worldId: 'unknown' },
    };
    const result = canStartMatch(session, baseRegistry);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Unknown world: unknown');
  });

  it('canStartMatch respects minPlayers option', () => {
    const session = {
      ...baseSession,
      lifecycle: 'READY' as const,
      readyPlayerIds: ['player-1'],
    };
    expect(canStartMatch(session, baseRegistry, { minPlayers: 2 }).valid).toBe(false);
  });
});

describe('Server registry schema', () => {
  it('validates the example registry', () => {
    expect(ServerRegistrySchema.parse(baseRegistry)).toEqual(baseRegistry);
  });

  it('rejects unsupported battle types', () => {
    expect(() => BattleTypeSchema.parse('racing')).toThrow();
  });

  it('rejects invalid lifecycle states', () => {
    expect(() => LifecycleStateSchema.parse('PAUSED')).toThrow();
  });
});
