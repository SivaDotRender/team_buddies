# First Research Pass Prompt for Pi

Paste this into Pi after installing and verifying all nine subagents.

```text
Read AGENTS.md, README.md, SETUP.md, MODEL-ASSIGNMENTS.md, and
research/README.md before starting.

Launch the following research agents in parallel:

- game-researcher
- asset-researcher
- gameplay-analyst
- ai-researcher

Use their configured inexpensive models. Keep all research agents
read-only with respect to application code.

## Phase 1: Discovery and Research

Ask the agents to produce evidence-backed reports under research/.

Cover:

1. Original gameplay mechanics and game rules.
2. Worlds, maps, environments, and available assets.
3. Multiplayer modes, player limits, and team rules.
4. Crate types, contents, recipes, and interactions.
5. Whether crate selection happens before a match or only in-world.
6. Weapons, bases, vehicles, and other gameplay systems.
7. Buddy behaviours and computer-controlled characters.
8. Known session/lobby, ready-up, match-start, results, and
   rematch flows.
9. Available assets, formats, extraction requirements, and
   technical limitations.

Distinguish verified original behaviour from proposed remake UX.
Do not invent missing facts. Record uncertainties and conflicting
evidence explicitly.

Wait for all research agents to finish. Reconcile conflicting
findings and update research/open-questions.md.

Do not implement application code during this phase.

## Phase 2: Product and Architecture Design

Once research is complete, launch game-architect.

Ask it to read all research reports, AGENTS.md, and the existing
project structure.

The game must be designed as a multiplayer game from the outset.

Players should be able to:
- Create or join a multiplayer session.
- Select a world and crate set.
- Assign players to teams.
- Ready up and start a match.
- Play against other human players.
- Play alongside computer-controlled teammates.
- Play against computer-controlled opponents.
- View match results.
- Rematch or return to the lobby.

AI teammates and opponents should complement multiplayer
gameplay, not replace the multiplayer experience.

Do not build a standalone single-player prototype.

The architecture proposal must cover:

### Session and Match Lifecycle
- Session creation, joining, leaving, and expiration.
- Lobby states and transitions.
- Host permissions and ownership.
- World, crate-set, and team configuration.
- Player readiness and match-start conditions.
- Match completion, results, and rematches.
- Player disconnects, reconnects, and session failures.

### Multiplayer Architecture
- Authoritative server simulation.
- Client/server responsibilities.
- Multiplayer protocol and message contracts.
- State synchronization and replication.
- Player input handling.
- Match state management.
- Handling latency, disconnections, and reconnects.
- Security and validation of client requests.

### Gameplay Architecture
- Core simulation and physics.
- Character movement and collision.
- Combat, weapons, and projectiles.
- Crate spawning, collection, and recipes.
- Bases, vehicles, and world interactions.
- Human and AI player abstractions.
- AI teammate and opponent integration.

The same core gameplay systems must support human and AI-controlled
players. Local development and AI testing should exercise the same
simulation architecture intended for multiplayer.

### Client Architecture
- Rendering and scene management.
- Input handling.
- Lobby and session UX.
- World and crate selection.
- Team assignment and ready-up.
- HUD and match presentation.
- Results and rematch flows.

### Package Boundaries and Ownership

Define responsibilities and interfaces for:

- packages/game-core/
- packages/game-protocol/
- packages/asset-pipeline/
- apps/client/
- apps/server/

Define explicit file and package ownership for:

- gameplay-engineer
- client-engineer
- netcode-engineer
- qa-engineer

Ensure agents can work in parallel without conflicting
implementations or duplicated responsibilities.

### Testing Strategy

Define automated acceptance tests using multiple browser clients
with Playwright.

Tests must cover:

- Creating a session.
- Joining an existing session.
- Configuring a world and crate set.
- Assigning teams.
- Ready-up and match-start conditions.
- Multiple human players participating in the same match.
- Human players interacting with AI teammates and opponents.
- Representative combat and crate interactions.
- Server-authoritative match results.
- Player disconnection and reconnection.
- Rematch and return-to-lobby flows.

## Phase 3: Prioritized Implementation Roadmap

Produce a dependency-aware implementation plan with the following
milestones:

### Milestone 1: Core Gameplay
Build a locally playable implementation of core game mechanics,
character movement, physics, collision, combat, and crate
interactions.

### Milestone 2: AI Teammates
Introduce functional computer-controlled teammates with working
team behaviours.

### Milestone 3: AI Opponents
Introduce functional computer-controlled opponents, enabling
complete end-to-end local gameplay testing.

### Milestone 4: Session-to-Match Vertical Slice
Implement the complete multiplayer flow:

create/join session → configure world/crates/teams → ready up →
start match → play representative combat/crate loop against
other players → results → rematch/return to lobby.

This milestone must be testable using multiple browser clients.

### Milestone 5: Broaden Gameplay Fidelity
Expand gameplay with additional crates, weapons, Buddy behaviours,
bases, vehicles, and game modes.

### Milestone 6: Polish and Release
Add more worlds, presentation, audio, accessibility, performance
optimization, load testing, deployment, and release preparation.

For every milestone, specify:

- Scope and deliverables.
- Dependencies and prerequisites.
- Agent ownership.
- Acceptance criteria.
- Automated tests.
- Explicitly out-of-scope work.
- Definition of done.

## Phase 4: Deliverables

Produce the following documents under research/:

1. original-game-research.md
2. asset-inventory.md
3. gameplay-mechanics.md
4. ai-behaviour-research.md
5. open-questions.md
6. product-architecture.md
7. multiplayer-protocol.md
8. implementation-roadmap.md
9. acceptance-test-plan.md

Architecture decisions should be evidence-based where possible.
Clearly label assumptions and proposed design decisions.

Do not implement application code yet.

Once all documents are complete, provide a concise summary of:
- What is verified about the original game.
- What remains unknown.
- The proposed multiplayer architecture.
- The first playable milestone.
- Agent ownership and implementation dependencies.
- The recommended next implementation tasks.

Wait for approval before beginning implementation.
```
