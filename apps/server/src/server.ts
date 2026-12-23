import { createServer } from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server, matchMaker } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { monitor } from '@colyseus/monitor';
import { PROTOCOL_VERSION } from '@team-buddies/game-protocol';
import type { ServerRegistry } from '@team-buddies/game-protocol';
import { LobbyRoom } from './rooms/LobbyRoom.js';
import { MatchRoom } from './rooms/MatchRoom.js';
import { findLobbyRoomId, lobbyByCode } from './sessionRegistry.js';

export interface ServerApp {
  app: express.Express;
  gameServer: Server;
  start: (port?: number) => Promise<void>;
}

// Stub server-known registry. In a full build this is loaded from
// packages/game-core data files.
export const registry: ServerRegistry = {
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
          supportedBattleTypes: ['deathmatch', 'domination'],
        },
      ],
    },
  ],
  recipeSets: [{ id: 'park-area', name: 'Park Area', padSize: 2 }],
  battleTypes: [
    { id: 'deathmatch', name: 'Deathmatch' },
    { id: 'domination', name: 'Domination' },
    { id: 'capture', name: 'Capture' },
    { id: 'bombball', name: 'Bomb Ball' },
  ],
};

export function createServerApp(): ServerApp {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const server = createServer(app);
  const gameServer = new Server({
    transport: new WebSocketTransport({ server }),
  });

  // Register Colyseus rooms.
  gameServer.define('lobby', LobbyRoom);
  gameServer.define('match', MatchRoom);

  // Health/readiness endpoint.
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', protocolVersion: PROTOCOL_VERSION });
  });

  function makePlayerId(): string {
    return `player_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  // Create a new session. The caller becomes the host.
  app.post('/sessions', async (req, res) => {
    const visibility = req.body?.visibility ?? 'private';
    const playerName = String(req.body?.playerName || 'Host');
    const playerId = makePlayerId();
    const sessionId = `session_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const code = String(req.body?.code ?? '').toUpperCase() || undefined;

    try {
      await matchMaker.createRoom('lobby', {
        id: sessionId,
        code,
        visibility,
        playerName,
        playerId,
        registry,
      });

      return res.status(201).json({
        sessionId,
        code: code ?? findCodeForRoom(sessionId),
        playerId,
      });
    } catch (err) {
      console.error('Failed to create session:', err);
      return res.status(500).json({ error: 'failed_to_create_session' });
    }
  });

  // List public sessions (stub).
  app.get('/sessions/public', async (_req, res) => {
    const rooms = (await matchMaker.query({ name: 'lobby' })) as Array<{
      roomId: string;
      clients: number;
      maxClients: number;
      metadata?: { visibility?: string; code?: string };
    }>;
    const publicRooms = rooms
      .filter((room) => room.metadata?.visibility === 'public')
      .map((room) => ({
        id: room.roomId,
        code: room.metadata?.code,
        players: room.clients,
        maxPlayers: room.maxClients,
      }));
    return res.json({ sessions: publicRooms });
  });

  // Join a session by invite code.
  app.post('/sessions/:code/join', async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const playerName = String(req.body?.playerName || 'Player');
    const reconnectToken = req.body?.reconnectToken;
    const roomId = findLobbyRoomId(code);

    if (!roomId) {
      return res.status(404).json({ error: 'session_not_found' });
    }

    try {
      const reservation = await matchMaker.joinById(roomId, {
        playerName,
        ...(typeof reconnectToken === 'string' && { reconnectToken }),
      });
      return res.status(200).json({
        roomId,
        sessionId: reservation.room.roomId,
        seat: reservation,
      });
    } catch (err) {
      console.error('Failed to join session:', err);
      return res.status(500).json({ error: 'failed_to_join_session' });
    }
  });

  // Colyseus monitoring panel (development only).
  if (process.env.NODE_ENV !== 'production') {
    app.use('/colyseus', monitor());
  }

  async function start(port = 2567) {
    await gameServer.listen(port);
    console.log(`Team Buddies server listening on port ${port}`);
    console.log(`Protocol version: ${PROTOCOL_VERSION}`);
  }

  return { app, gameServer, start };
}

function findCodeForRoom(roomId: string): string | null {
  for (const [code, id] of lobbyByCode.entries()) {
    if (id === roomId) return code;
  }
  return null;
}

export { findLobbyRoomId, lobbyByCode };
