# Session and Lobby Research — Team Buddies

This document reconstructs what is known about session creation, lobby flow,
host permissions, ready states, match start/end, and rematch behaviour. It
carefully separates verified original-game evidence from the PC-port
enhancements and from proposed remake UX.

## Sources

- `team-buddies-revival-pc/docs/PLAYING.md` — PC-port waiting room, menu flow,
  player limits, rules, host behaviour, rematch
  (`https://github.com/mattiadelfranco/team-buddies-revival-pc/blob/main/docs/PLAYING.md`).
- `team-buddies-revival-pc/docs/TBMAP_FORMAT.md` — custom-level support for
  5–6 players, `battles` configuration
  (`https://github.com/mattiadelfranco/team-buddies-revival-pc/blob/main/docs/TBMAP_FORMAT.md`).
- `team-buddies-revival-pc/runtime/netplay.cpp` — lockstep session setup,
  matchmaking protocol, host/client roles
  (`https://github.com/mattiadelfranco/team-buddies-revival-pc/blob/main/runtime/netplay.cpp`).
- `teambuddies-level-editor/docs/FORMATS.md` — base ownership, team/pad
  relationships, mission scripts, alliances
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/docs/FORMATS.md`).
- Wikipedia, *Team Buddies* — split-screen multiplayer, menu flow hints
  (`https://en.wikipedia.org/wiki/Team_Buddies`).
- `AGENTS.md` and `research/README.md` in the current project — remake
  requirements and research-standards expectations.

## 1. Original PlayStation session model

### Local split-screen only

- The original PlayStation game supported **local split-screen** multiplayer
  for up to 4 players.
- Each player used a controller (or shared controllers with a multitap).
- There was no online lobby; the entire session was local to one console.

### Original menu / pre-match flow

Based on the PC-port documentation and general sources:

1. From the main menu, choose multiplayer / battle mode.
2. `BATTLE SELECT` appears.
3. **Player 1** (the leftmost controller / host by convention) chooses:
   - battle type (Deathmatch / Domination / Capture / Bomb Ball)
   - map
   - time / score limit (exact options not documented)
   - TOYS row (crate recipe set)
4. `TEAM SELECT` appears. Each player picks a team colour and presses
   **READY**.
5. Player 1 presses **START** to begin the battle.
6. Results are shown; players return to the menu.

Evidence:
- PC port `PLAYING.md` "Picking the battle" preserved this flow.
- Wikipedia mentions split-screen 4-player multiplayer.
- Confidence: high for the steps that exist; medium for exact UI text and
  transition order because no original capture was reviewed.

### Host / permissions

- Player 1 was the de-facto host: only Player 1 picked the battle in
  `BATTLE SELECT` and pressed START in `TEAM SELECT`.
- Other players could not change the battle settings.
- Confidence: high.

### Ready state

- `TEAM SELECT` required every human player to be READY before the START
  button worked.
- Computer teams, when present, were automatically ready.
- Confidence: high.

### Rematch / return

- The original game returned to the menu after a battle.
- Whether an in-menu "rematch with same settings" option existed is not
  documented.
- Confidence: medium.

## 2. PC-port session model (enhancement, not original)

### Session creation

The PC-port launcher supports:

- **Quick Match** — join any public/searching room.
- **New public room** — anyone can join.
- **New private room** — join by 5-letter room code.
- **Join by room code** — type a friend's code.
- **Open rooms list** — browse public rooms.

Evidence:
- `PLAYING.md` "Online play".
- Confidence: high.

### Waiting room

- Displays room code, player list, ping, ready state, and chat.
- The **host** chooses the battle type, map, limit, and toys.
- The host also chooses **rules**: radar visibility and whether players see
  each other's health/buddy counts.
- Players ready up; host presses **Start match**.

Evidence:
- `PLAYING.md` "Waiting room" and "Picking the battle".
- Confidence: high.

### In-battle session continuity

- Each player sees only their own full-screen view.
- Pause menu does not pause other players (only the local machine).
- If a player leaves, their buddies stand still; the others continue.
- If the **host leaves** during a battle, the battle finishes, then the
  session ends.

Evidence:
- `PLAYING.md` "What's different online".
- Confidence: high.

### Rematch

- After the battle, the launcher returns to the waiting room.
- The host picks the next battle and clicks **Next battle**.
- Players can leave at any time.
- Evidence: `PLAYING.md`; confidence: high.

## 3. What the remake needs to configure in the lobby

Based on the research above, the browser remake's lobby must configure the
**pre-match** layer. Original evidence supports the following lobby settings;
new ones are marked as **remake UX proposals**.

### Required lobby settings (verified or strongly supported)

1. **World / map** — the selected level.
2. **Battle type** — Deathmatch, Domination, Capture, Bomb Ball.
3. **Crate recipe set (toys)** — which recipe set all teams use.
4. **Player team assignments** — which human player/playe r colour controls
   which team.
5. **Computer teams** — fill empty bases.
6. **Match limit** — time or score limit, depending on battle type.
7. **Ready state** — all human players must ready before the host can start.
8. **Host start permission** — only the session host can change settings and
   start the match.

### Optional / remake-proposal settings

9. **Pad size** — 2×2 (original) or 3×3 (PC-port feature). Default 2×2.
10. **Radar visibility** — PC-port rule option.
11. **Enemy stats visibility** — PC-port rule option.
12. **Public / private / invite-code room visibility** — online UX proposal.
13. **Spectator slots** — no original evidence; proposal.
14. **Host migration** — no original evidence; proposal.
15. **Rematch / return-to-lobby choice** after results — PC port returns to
    waiting room; an explicit "Rematch with same settings" button is a
    convenience proposal.

## 4. Proposed session lifecycle (remake UX)

Because the original had no persistent online session, the remake must define
its own lifecycle. The following state machine is a **proposed remake UX**,
labelled as such:

| State | Meaning | Transitions |
|---|---|---|
| `OPEN` | Session created; players can join | → `CONFIGURING` |
| `CONFIGURING` | Host selects world, battle type, toys, teams | Players can ready/unready. Changes reset readiness. → `READY` when all ready |
| `READY` | All players ready; host can start | → `IN_PROGRESS` on host start |
| `IN_PROGRESS` | Match is running | → `FINISHED` on win/timeout |
| `FINISHED` | Results displayed | → `CONFIGURING` (rematch / keep settings) or `CLOSED` (all leave) |

Rationale:
- Matches original ready/start gating.
- Matches the PC-port waiting-room flow.
- Keeps configuration separate from live gameplay, as required by the project
  architecture.

## 5. Host permissions and ready-state invalidation

### Host-only actions

The following should be host-only in the remake:

- Change world / map.
- Change battle type.
- Change crate recipe set/toys.
- Change match limit.
- Change computer-team count.
- Start the match.

### What invalidates readiness

To avoid starting with stale configuration, readiness should be cleared when:

- The host changes any match-setting field.
- A player joins or leaves.
- A player changes team assignment (if team changes are allowed while ready).
- The host changes computer-team count.

This is a **remake UX proposal** derived from common multiplayer patterns and
from the need to keep all players on the same configuration.

## 6. Team capacity and balance rules

### Verified constraints

- The number of teams cannot exceed the number of bases/pads on the map.
- Vanilla maps support 2 or 4 teams; PC-port custom maps support 2–6 teams.
- Each human player controls one team.
- Computer teams can fill remaining slots.

### Proposed constraints

- The lobby should enforce `teams = min(available_bases, players +
  computer_teams)`.
- Team switching before the match starts should be allowed if it does not
  produce an unbalanced match (remake UX proposal).
- Co-op / shared teams are not an original feature and should be treated as a
  future proposal.

## 7. Disconnects and reconnects

### Original/PC-port behaviour

- Original: local players cannot disconnect mid-match; leaving meant putting
  the controller down.
- PC port: if a player leaves, their buddies remain as idle units; if the host
  leaves, the current battle finishes, then the session ends.

### Proposed remake behaviour (UX proposal)

- Player disconnect: keep their controlled buddy/team AI-idle; allow a
  reconnect window.
- Host disconnect: migrate host to another player, or end the session and
  return to lobby.
- Simultaneous disconnect: pause or end the match with a clear message.

## 8. Results and rematch

### Results screen

- The original showed the winning team and player/colour wins.
- The PC port shows results in-game, then returns to the launcher waiting room.

### Rematch flow

- Pressing a **Rematch** button should keep the same locked configuration and
  put the session back into `CONFIGURING` or `READY`.
- Returning to the lobby should allow the host to change settings.
- This is a **remake UX proposal** consistent with the PC port's
  "Next battle" loop.

## 9. Verified vs. assumed / remake proposals

### Verified
- Original `BATTLE SELECT` → `TEAM SELECT` → battle flow.
- Player 1/host picks battle settings and presses START.
- Ready state required before start.
- PC port waiting room with room code, host settings, rules, and "Next battle".
- Host leaving ends the session after the current battle (PC port).

### PC-port enhancements (not original)
- Room codes, public/private rooms, matchmaking server.
- Radar/stats visibility options.
- 5–6 player rooms on custom maps.
- Typed chat and quick-chat emotes.

### Remake UX proposals
- `OPEN → CONFIGURING → READY → IN_PROGRESS → FINISHED` lifecycle.
- Ready-state invalidation on config/player changes.
- Host migration vs. session-end policy.
- Explicit rematch button.
- Spectator slots and team-switching rules.
