# Team Buddies Multiplayer Web Remake

## Product objective

Build an enhanced browser-based multiplayer remake inspired by the original PlayStation game Team Buddies. This is a **session-based multiplayer game first**. Players create or join a session, configure a match (world, crate set, teams, and supported rules), ready up, and play against one another. Do not design the product as a single-player game with multiplayer bolted on later.

Preserve the original gameplay identity while improving presentation, controls, online play, accessibility, and reliability. Research undocumented mechanics and clearly distinguish verified original behaviour from new product decisions.

## Core player flow

1. **Create or join a session:** a host creates a private/invite-code or public session; other players join.
2. **Configure the match:** the host selects an available world, crate/loadout rules, team setup, and supported match options.
3. **Lobby:** show connected players, team assignments, configuration, and ready state. Players may choose teams when permitted; the host can manage settings and start the match.
4. **Play:** the server loads the selected world and starts the authoritative match using the locked configuration.
5. **Results:** show winner and match results, then allow rematch with the same settings or return to lobby.

The exact options, player limits, team rules, and original modes must be researched. Do not invent them. Where the remake introduces new lobby or match options, label them as new decisions.

## Project principles

- Research before implementing.
- Prioritize session lifecycle and the multiplayer match loop over standalone single-player features.
- Prefer existing, documented reverse-engineering work over rediscovery.
- Keep original game assets separate from converted and newly authored assets.
- Do not commit or redistribute copyrighted game assets unless their use and distribution are authorized.
- Properly credit external work or research.
- Treat observations, hypotheses, and implementation decisions as different things.
- Keep the simulation independent from rendering and transport.
- Make the server authoritative for session configuration and gameplay outcomes.
- Keep changes small, testable, and reviewable.

## Delegation

- Delegate broad, independent research tasks to the specialist agents in `.pi/agents/`.
- Start with no more than four concurrent research agents.
- Use inexpensive models for inventory, documentation, classification, and routine QA.
- Reserve stronger models for architecture, difficult reverse engineering, netcode, and complex debugging.
- Do not let research agents modify application code.
- Do not allow nested delegation unless explicitly approved.
- Give each implementation task clear file ownership and acceptance criteria.
- Use separate branches or worktrees for concurrent implementation that could touch overlapping files.
- The orchestrator owns prioritization, architectural decisions, integration, and final reporting.

## Implementation ownership

- gameplay-engineer owns game simulation, physics, movement, combat, crates, weapons, and AI integration.
- netcode-engineer owns sessions, lobby lifecycle, networking,authoritative simulation, and synchronization.
- client-engineer owns rendering, input, lobby UI, HUD,results, and client-side presentation.
- qa-engineer owns automated tests, multi-client browser testing, regression testing, and QA reports.
- game-architect owns architecture, contracts, integration decisions, and technical trade-offs.

Agents must follow agreed package boundaries and avoid modifying files owned by other agents without coordination.

## Research standards

Every research finding must include what was observed, evidence (source file, URL, screenshot, recording, test, or measurement), confidence (high/medium/low), and remaining uncertainty. Never present an inference as verified fact. Record unresolved questions in `research/open-questions.md`.

## Architecture

Target stack (validate before committing): TypeScript, Vite, Three.js, Rapier where useful, Colyseus, Node.js authoritative server, Vitest, and Playwright.

### Boundaries

- `packages/game-core`: deterministic, transport-independent gameplay rules, simulation, world definitions, crate definitions/recipes, teams, and match rules.
- `packages/game-protocol`: shared session/lobby/match messages, commands, events, state schemas, and validation contracts.
- `packages/asset-pipeline`: extraction, conversion, validation, and manifests.
- `apps/client`: menus, session browser/join flow, lobby UI, rendering, input, camera, audio, match HUD, and results.
- `apps/server`: session discovery/creation, lobby lifecycle, configuration validation, matchmaking/rooms, authoritative simulation, reconnect handling, and persistence only if justified.

Keep the **session/lobby lifecycle separate from the in-match simulation**. A session owns its player roster, host, visibility/join policy, selected world, crate configuration, team assignments, match settings, ready states, and lifecycle. A match is created from a validated, locked session configuration.

Suggested lifecycle to evaluate: `OPEN → CONFIGURING → READY → IN_PROGRESS → FINISHED`, with explicit handling for host departure, empty sessions, cancellation, and return-to-lobby. Do not treat this suggestion as an established original-game rule.

The server owns authoritative session state and outcomes: who is in the session, host permissions, selected configuration, team assignment, match start/end, damage, hits, pickups, recipe resolution, inventory, score, objectives, and victory. Clients send intent and render predicted presentation but cannot self-assign trusted state.

## Multiplayer and lobby requirements

- Support create, join, leave, list/discover where enabled, invite/code access, and host migration or explicit host-departure policy.
- Validate permissions for host-only configuration and start actions.
- Validate world and crate selections against server-known registries; never accept arbitrary client asset paths or rule definitions.
- Define team capacity/balance rules and whether players can switch teams; derive these from research or record them as remake decisions.
- Track ready state and define what invalidates readiness (configuration change, team change, player join/leave).
- Lock match configuration at start and prevent lobby mutations during an active match unless explicitly supported.
- Handle disconnects, reconnects, duplicate commands, stale inputs, malformed inputs, and session cleanup.
- Define simulation tick rate and state update rate; test latency and packet loss.
- Make game rules deterministic where practical, especially crate recipes and match outcomes.

## Game fidelity

Preserve the recognizable core loop: buddies, squads, crates, construction/weapon recipes, combat, bases, and match objectives. Treat enhanced graphics and controls as presentation improvements, not permission to silently change game rules. Document intentional departures in `research/decisions.md`. Use reference gameplay and extracted data only where lawful and available.

## Git and PR workflow

Work on feature branches. Every substantial implementation task needs acceptance criteria and tests. Open a PR when a remote repository is configured; do not claim one was opened unless confirmed. Do not merge without passing tests and independent review. Never commit secrets, original disc images, or unlicensed source assets.

## Mandatory QA workflow

For each significant implementation PR:
1. Run relevant unit and integration tests.
2. Launch the application and test the actual browser experience.
3. Use at least two independent browser contexts for session/lobby and gameplay multiplayer scenarios; use more when testing team configurations.
4. Capture screenshots, traces, console errors, and failed network requests where useful.
5. Save a report under `reports/qa/` and mark every check PASS, FAIL, or BLOCKED.
6. Fix confirmed failures and rerun failed tests.

Test session creation/joining, invalid join codes, host permissions, player leave/disconnect/reconnect, world/crate configuration validation, team assignment, ready-state invalidation, start/finish transitions, and match gameplay. Never report a test as passed unless it was actually executed.

## Milestones

# Development Roadmap

1. **Discovery:** Define the original gameplay, worlds, crate recipes, multiplayer modes, team rules, player limits, and required assets.
2. **Product & Architecture Design:** Design the session lifecycle, lobby UX, configuration model, multiplayer protocol, server-authoritative architecture, and scope of the first playable match.
3. **MVP Implementation 1 – Core Gameplay:** Build a local, playable implementation of the core game mechanics and physics.
4. **MVP Implementation 2 – AI Teammates:** Introduce functional computer-controlled teammates with working team behaviours.
5. **MVP Implementation 3 – AI Opponents:** Introduce functional computer-controlled opponents, enabling complete end-to-end local gameplay testing.
6. **Session-to-Match Vertical Slice:** Implement the complete gameplay flow:
   - Create or join a session.
   - Select a world and crate set.
   - Assign players to teams.
   - Ready up and start a match.
   - Play a representative combat and crate-collection loop.
   - Display match results.
   - Rematch or return to the lobby.
7. **Broaden Gameplay Fidelity:** Expand the gameplay experience with additional crates, weapons, Buddy behaviours, bases, vehicles, and game modes.
8. **Polish & Release:** Add more worlds, improve presentation and audio, implement accessibility features, optimize performance, conduct load testing, and prepare deployment and release.

Do not begin broad feature implementation until discovery and architecture define the session lifecycle and the first end-to-end multiplayer match.
