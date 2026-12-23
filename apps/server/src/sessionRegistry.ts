import type { LobbyRoom } from './rooms/LobbyRoom.js';

/**
 * In-process index of active lobby sessions by invite code and by room id.
 *
 * This is intentionally simple for the Milestone 3 skeleton. A production
 * deployment would replace it with a shared store (Redis/etc.) so sessions
 * can be discovered across multiple server processes.
 */
export const lobbyByCode = new Map<string, string>();
export const lobbyById = new Map<string, LobbyRoom>();

export function registerLobby(code: string, roomId: string, room: LobbyRoom) {
  lobbyByCode.set(code, roomId);
  lobbyById.set(roomId, room);
}

export function unregisterLobby(code: string, roomId: string) {
  lobbyByCode.delete(code);
  lobbyById.delete(roomId);
}

export function findLobbyRoomId(code: string): string | undefined {
  return lobbyByCode.get(code);
}

export function findLobbyRoom(roomId: string): LobbyRoom | undefined {
  return lobbyById.get(roomId);
}
