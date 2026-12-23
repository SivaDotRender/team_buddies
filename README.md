# Team Buddies Multiplayer Web Remake

An enhanced, session-based multiplayer browser remake inspired by the original PlayStation game Team Buddies.

## Product loop

**Create/join a session → configure world, crates, and teams → ready up → play against other players → view results → rematch or return to lobby.**

This is a multiplayer game, not a single-player remake with online play added later. The session, lobby, match configuration, and authoritative server are first-class parts of the product.

## Goals

- Preserve the recognizable Team Buddies gameplay loop.
- Let players create or join sessions and play configured matches against one another.
- Support host-controlled world and crate selection, team assignment, and ready-up.
- Improve rendering, controls, browser accessibility, and online reliability.
- Use documented reverse-engineering work where available.
- Keep original game data, converted assets, and newly created assets separate.

## Repository layout

```text
.
├── AGENTS.md
├── README.md
├── SETUP.md
├── MODEL-ASSIGNMENTS.md
├── .pi/settings.example.json
├── .pi/agents/
├── research/
├── reports/qa/
├── packages/
│   ├── game-core/       # simulation, worlds, crates, teams, match rules
│   ├── game-protocol/   # session, lobby, and match contracts
│   └── asset-pipeline/  # extraction, conversion, manifests
├── apps/
│   ├── client/          # menus, session browser, lobby, match, results
│   └── server/          # sessions, lobby lifecycle, authoritative matches
├── assets/
│   ├── source/          # original copyrighted assets (local only, gitignored)
│   ├── converted/       # deterministic transcodings (local only, gitignored)
│   ├── generated/       # newly authored derivative assets
│   ├── manifest.json
│   └── manifest.schema.json
└── tests/
    ├── simulation/
    ├── networking/
    ├── sessions/
    ├── gameplay/
    └── e2e/             # Playwright multi-client acceptance tests
```

## Development

This repository uses [pnpm](https://pnpm.io/) workspaces and requires Node.js 20+.

### Install dependencies

```bash
pnpm install
```

### Start development servers

Starts the Colyseus server (`apps/server`) and the Vite client (`apps/client`) in parallel:

```bash
pnpm dev
```

- Client: http://localhost:5173
- Server: http://localhost:2567
- Colyseus monitor (dev): http://localhost:2567/colyseus

### Build all packages and apps

```bash
pnpm build
```

### Run tests

Run unit tests in every package/app:

```bash
pnpm test
```

Run the Playwright end-to-end suite (requires Playwright browsers to be installed):

```bash
pnpm exec playwright install
pnpm test:e2e
```

### Lint and format

```bash
pnpm lint
pnpm format
```

## First milestone

Start with discovery, not broad implementation. Run the four research agents in parallel: `game-researcher`, `asset-researcher`, `gameplay-analyst`, and `ai-researcher`. Research must cover multiplayer modes, session/lobby expectations, worlds, crate selection, teams, player limits, and match lifecycle in addition to core mechanics.

Then ask `game-architect` to design the end-to-end session-to-match vertical slice. The first playable build should let at least two browser clients create/join a session, configure a match, ready up, play, and see results. Do not substitute a standalone local arena demo.

See [SETUP.md](SETUP.md) for setup instructions and [AGENTS.md](AGENTS.md) for project rules.
