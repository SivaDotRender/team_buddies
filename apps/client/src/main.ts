import './styles.css';
import { GameClient } from './network/GameClient.js';
import { MenuScreen } from './ui/MenuScreen.js';
import { LobbyScreen } from './ui/LobbyScreen.js';
import { LoadingScreen } from './ui/LoadingScreen.js';
import { MatchScreen } from './match/MatchScreen.js';
import type { MatchConfig } from '@team-buddies/game-protocol';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) {
  throw new Error('Missing #app mount point');
}

/**
 * Allow automated tests to point the client at an ephemeral server by
 * setting either a global variable before the app loads or a `?server=...`
 * query parameter. This is only used by the QA harness and falls back to the
 * default endpoint when absent.
 */
function resolveServerUrl(): string | undefined {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const globalUrl = (window as any).__TB_SERVER_URL__ as string | undefined;
  if (globalUrl) return globalUrl;

  const params = new URLSearchParams(window.location.search);
  const paramUrl = params.get('server');
  if (paramUrl) return paramUrl;

  return undefined;
}

const client = new GameClient(resolveServerUrl());
const appEl = app;

let currentMatch: MatchScreen | null = null;
let pendingMatch: { matchId: string; lockedConfig: MatchConfig } | null = null;
let currentMenu: MenuScreen | null = null;

function clearScreen(): void {
  if (currentMatch) {
    currentMatch.destroy();
    currentMatch = null;
  }
  appEl.innerHTML = '';
}

function showError(message: string): void {
  if (currentMenu) {
    currentMenu.showError(message);
  }
}

function mountMenu(): void {
  clearScreen();
  currentMenu = new MenuScreen(appEl, {
    onCreateSession: (playerName, visibility) => {
      void client.createSession(playerName, visibility).catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        showError(message);
      });
    },
    onJoinSession: (code, playerName) => {
      if (code.length !== 5) {
        showError('Please enter a 5-character invite code.');
        return;
      }
      void client.joinSession(code, playerName).catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        showError(message);
      });
    },
    onListPublicSessions: () => client.listPublicSessions(),
  });
}

function mountLobby(session = client.session): void {
  if (!session) return;
  clearScreen();
  currentMenu = null;
  new LobbyScreen(appEl, client, session);
}

function mountLoading(session = client.session): void {
  if (!session) return;
  clearScreen();
  currentMenu = null;
  new LoadingScreen(appEl, client, session);
}

function mountMatch(matchId: string, lockedConfig: MatchConfig): void {
  if (!client.session) return;
  clearScreen();
  currentMenu = null;
  currentMatch = new MatchScreen(appEl, client, {
    matchId,
    lockedConfig,
    session: client.session,
  });
}

client.addEventListener('session', () => {
  const session = client.session;
  if (!session) return;

  if (session.lifecycle === 'IN_PROGRESS') {
    // We are either loading or already in the match.  If a match has just
    // been signalled by `matchStarted`, `MatchScreen` is mounted there.
    if (!currentMatch && !pendingMatch) {
      // Reconnect path: the lobby reconnected during a match.  We know the
      // match id from the session snapshot and can rejoin the MatchRoom.
      if (session.match) {
        pendingMatch = {
          matchId: session.match.matchId,
          lockedConfig: session.config,
        };
        mountLoading(session);
        void client.joinMatchRoom(
          session.match.matchId,
          client.reconnectToken ?? undefined
        );
      } else {
        mountLoading(session);
      }
    }
  } else if (session.lifecycle === 'FINISHED') {
    // MatchScreen owns the results overlay until the host chooses rematch or
    // return to lobby.
    if (!currentMatch) {
      mountLobby(session);
    }
  } else {
    mountLobby(session);
  }
});

client.addEventListener('matchStarting', (e) => {
  const detail = (e as CustomEvent<{ matchId: string; lockedConfig: MatchConfig }>).detail;
  pendingMatch = detail;
  mountLoading();
  void client.joinMatchRoom(detail.matchId);
});

client.addEventListener('matchStarted', () => {
  const session = client.session;
  if (!session || !pendingMatch) return;
  mountMatch(pendingMatch.matchId, pendingMatch.lockedConfig);
  pendingMatch = null;
});

// When reconnecting to a match already in progress there is no `matchStarted`
// broadcast.  The first snapshot tells us we are in the match, so mount the
// match screen from the pending reconnect state.
client.addEventListener('matchSnapshot', () => {
  if (pendingMatch && !currentMatch) {
    mountMatch(pendingMatch.matchId, pendingMatch.lockedConfig);
    pendingMatch = null;
  }
});

client.addEventListener('error', (e) => {
  const detail = (e as CustomEvent).detail as { code?: string; message?: string } | undefined;
  console.error('GameClient error:', detail);
  showError(detail?.message ?? 'An error occurred');
});

client.addEventListener('disconnected', () => {
  clearScreen();
  mountMenu();
});

mountMenu();
