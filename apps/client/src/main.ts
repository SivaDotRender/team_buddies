import './styles.css';
import { GameClient } from './network/GameClient.js';
import { MenuScreen } from './ui/MenuScreen.js';
import { LobbyScreen } from './ui/LobbyScreen.js';
import { LoadingScreen } from './ui/LoadingScreen.js';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) {
  throw new Error('Missing #app mount point');
}

const client = new GameClient();
const appEl = app;

function mountMenu(): void {
  appEl.innerHTML = '';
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
  appEl.innerHTML = '';
  new LobbyScreen(appEl, client, session);
}

function mountLoading(session = client.session): void {
  if (!session) return;
  appEl.innerHTML = '';
  new LoadingScreen(appEl, client, session);
}

client.addEventListener('session', () => {
  const session = client.session;
  if (!session) return;
  if (session.lifecycle === 'IN_PROGRESS') {
    mountLoading(session);
  } else {
    mountLobby(session);
  }
});

client.addEventListener('matchStarting', () => {
  mountLoading();
});

client.addEventListener('error', (e) => {
  console.error('GameClient error:', (e as CustomEvent).detail);
});

client.addEventListener('disconnected', () => {
  mountMenu();
});

mountMenu();
