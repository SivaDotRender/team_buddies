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

const client = new GameClient();
const appEl = app;

let currentMatch: MatchScreen | null = null;
let pendingMatch: { matchId: string; lockedConfig: MatchConfig } | null = null;

function clearScreen(): void {
  if (currentMatch) {
    currentMatch.destroy();
    currentMatch = null;
  }
  appEl.innerHTML = '';
}

function mountMenu(): void {
  clearScreen();
  new MenuScreen(appEl, {
    onCreateSession: (playerName, visibility) => {
      void client.createSession(playerName, visibility);
    },
    onJoinSession: (code, playerName) => {
      if (code.length !== 5) {
        window.alert('Please enter a 5-character invite code.');
        return;
      }
      void client.joinSession(code, playerName);
    },
  });
}

function mountLobby(session = client.session): void {
  if (!session) return;
  clearScreen();
  new LobbyScreen(appEl, client, session);
}

function mountLoading(session = client.session): void {
  if (!session) return;
  clearScreen();
  new LoadingScreen(appEl, client, session);
}

function mountMatch(matchId: string, lockedConfig: MatchConfig): void {
  if (!client.session) return;
  clearScreen();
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
      mountLoading(session);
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

client.addEventListener('error', (e) => {
  console.error('GameClient error:', (e as CustomEvent).detail);
});

client.addEventListener('disconnected', () => {
  clearScreen();
  mountMenu();
});

mountMenu();
