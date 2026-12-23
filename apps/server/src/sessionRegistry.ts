/**
 * In-process index of active lobby sessions by invite code.
 *
 * This is intentionally simple for the Milestone 3 skeleton. A production
 * deployment would replace it with a shared store (Redis/etc.) so sessions
 * can be discovered across multiple server processes.
 */
export const lobbyByCode = new Map<string, string>();

export function registerLobby(code: string, roomId: string) {
  lobbyByCode.set(code, roomId);
}

export function unregisterLobby(code: string) {
  lobbyByCode.delete(code);
}

export function findLobbyRoomId(code: string): string | undefined {
  return lobbyByCode.get(code);
}
