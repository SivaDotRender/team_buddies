# Multiplayer Research — Team Buddies

This document covers the original game's multiplayer rules, player/team
limits, and match flow, plus the PC port's online additions. It explicitly
separates verified original behaviour from observations made on the fan PC port
and from proposed remake UX.

## Sources

- Wikipedia, *Team Buddies* — split-screen multiplayer, game-mode descriptions,
  player limits
  (`https://en.wikipedia.org/wiki/Team_Buddies`).
- `team-buddies-revival-pc/docs/PLAYING.md` — PC-port online/offline battle
  setup, player counts, team select, start flow, and rules
  (`https://github.com/mattiadelfranco/team-buddies-revival-pc/blob/main/docs/PLAYING.md`).
- `team-buddies-revival-pc/runtime/netplay.cpp` — lockstep netcode, session
  setup, matchmaking protocol
  (`https://github.com/mattiadelfranco/team-buddies-revival-pc/blob/main/runtime/netplay.cpp`).
- `team-buddies-revival-pc/docs/TBMAP_FORMAT.md` — custom-level player counts
  and battle-type support
  (`https://github.com/mattiadelfranco/team-buddies-revival-pc/blob/main/docs/TBMAP_FORMAT.md`).
- `teambuddies-level-editor/docs/FORMATS.md` — teams = pads, base ownership,
  alliances, engine limits
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/docs/FORMATS.md`).
- `teambuddies-level-editor/tools/tb_level.py` — map list, world membership
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/tools/tb_level.py`).
- `teambuddies-level-editor/web/js/statics.js` — map names
  (`https://github.com/mattiadelfranco/teambuddies-level-editor/blob/main/web/js/statics.js`).

## 1. Original PlayStation multiplayer

### Supported modes

- **Split-screen** multiplayer on a single PlayStation.
- Up to **4 players** with a multitap (`team-buddies-revival-pc/docs/PLAYING.md`
  mentions `multitap` emulation).
- The same four battle types are available: **Deathmatch**, **Domination**,
  **Capture**, **Bomb Ball**.
- Each human player controls one team (colour).

Evidence:
- Wikipedia "multi-player for up to four players."
- PC port `PLAYING.md` "Offline Battle (1-4 players on one PC)".
- Confidence: high.

### Match flow (original)

The PC port describes the original flow, which it preserves:

1. `BATTLE SELECT` — Player 1 chooses:
   - battle type
   - map
   - time/score limit
   - toy set (TOYS row)
2. `TEAM SELECT` — Every player picks a team colour and presses **READY**.
3. Player 1 presses **START** when everyone is ready.
4. The battle loads straight in.
5. After the battle, results are shown and the game returns to the menu.

Evidence:
- PC port `PLAYING.md` "Picking the battle".
- Confidence: high for the existence of these steps; medium for exact
  transition UI because no original capture was reviewed.

### Computer-controlled teams

- The original game could fill empty team slots with computer-controlled
  buddies.
- The PC port exposes a "Computer teams" option in the launcher and in
  `TEAM SELECT` (host/player 1 adds them with `□`).
- Evidence: PC port docs; confidence: high for PC port, medium for exact
  original UI.

## 2. Player counts and team sizes

### Original PlayStation

- **1–4 human players** on one console.
- The number of teams equals the number of bases/pads on the map (2 or 4 on
  shipped maps).
- Each human player controls one team.

### PC port

- **1–4 players** on one PC in offline battle.
- **2–6 players** online.
- Custom levels can support up to **6 teams/bases** (`TBMAP_FORMAT.md`
  `players: 2 to 6`).
- A room only allows a 5th/6th player when the host has a custom map with that
  many bases.

Evidence:
- `PLAYING.md` "Online play (2-6 players)", "Offline Battle (1-4 players)."
- `TBMAP_FORMAT.md` `battles[].players`.
- Confidence: high.

### Roster and squad size

- The engine reserves **6 buddy roster slots per team**.
- The buddy-class unit pool has **9 slots** (vanilla), later expanded by
  patches.
- Gameplay observations and the PC port say "every team can have up to four
  buddies."
- The relationship between the 6-slot roster and the observed 4-buddy squad
  cap is unclear; the engine limit is authoritative for simulation design,
  while the UI/player-facing cap may be lower.

Evidence:
- `FORMATS.md` unit-pool and roster discussions.
- `PLAYING.md` "every team can have up to four buddies."
- Confidence: high for engine limits; medium/low for player-facing cap
  explanation.

## 3. Teams

### Team colours

- Standard team colours are used for bases, pads, and HUD pods.
- The European version gave each multiplayer team a stereotyped nationality
  (English for blue, Japanese for purple, etc.). This is a presentation/audio
  detail, not a gameplay rule.
- Evidence: Wikipedia "Style" section; confidence: medium.

### Team assignment

- In the original local game, players pick colours in `TEAM SELECT`.
- In the PC port's online waiting room, the host assigns computer teams; human
  players pick colours after the battle is chosen.
- Team order/start base can be drawn randomly for Deathmatch/Domination, or
  fixed for story/certain custom maps (`FORMATS.md` "Who starts where").
- Evidence: PC port `PLAYING.md`; `FORMATS.md`. Confidence: high.

### Alliances

- Mission-script type 8 records define alliances and enemy lists.
- Allied teams cannot damage each other.
- In Deathmatch, an alliance of two teams shares an ending condition.
- Evidence: `FORMATS.md` mission-script section. Confidence: high.

## 4. Match start flow

### Original (inferred from PC-port docs)

1. All players must be in `TEAM SELECT`.
2. Each player picks a colour and presses READY.
3. Player 1 presses START.
4. The battle begins.

### PC-port waiting room (online)

1. Host creates a public/private room or Quick Match.
2. Players join by room code or list.
3. The waiting room shows players, ping, ready state, and chat.
4. **Host** picks battle type, map, limit, and toys.
5. Players ready up.
6. Host presses **Start match**.
7. Every game goes through `BATTLE SELECT` and `TEAM SELECT` automatically and
   loads the battle.

Evidence:
- `PLAYING.md` "Getting into a game", "Waiting room", "Picking the battle".
- Confidence: high for PC port; medium for original.

### Quick chat

- Quick-chat emotes (`GG`, `WAIT`, `GO`, `THANKS`) exist in the PC port during
  waiting room, `BATTLE SELECT`, and `TEAM SELECT`.
- No original evidence was reviewed.

## 5. Map/world selection

### Map availability

- Maps are filtered by the chosen battle type and by the number of players +
  computer teams (the map must have enough bases).
- In the PC port, the host sees only maps that fit the room size; custom maps
  can add 5th/6th bases.
- Each map belongs to one of eight **worlds** (see `worlds.md`).

Evidence:
- `PLAYING.md`: "the maps that fit the room's players."
- `TBMAP_FORMAT.md`: `battles[].players` and base/pad rules.
- Confidence: high.

### World/theme selection

- The original `BATTLE SELECT` map list is world-ordered after the story-mode
  progression.
- A lobby remake should let the host pick a world and then a map, or pick a
  map directly; the original evidence points to a flat map list.
- Confidence: high for flat list; world-first picker is a UX proposal.

## 6. Crate availability during a match

- Crate zones on the map spawn red and blue crates on a timer.
- The **toy set** chosen before the match determines what those crates build.
- Timed power-ups also spawn according to map data.
- No mid-match change to the recipe set is supported in the original or the PC
  port.
- Evidence: `FORMATS.md`, `TBMAP_FORMAT.md`. Confidence: high.

## 7. Match duration and scoring

### Time/score limit

- `BATTLE SELECT`/`TEAM SELECT` allows a match limit to be set.
- Domination ends when a team reaches the required points or when time runs
  out; highest score wins.
- Bomb Ball has no traditional time limit described; it ends based on score
  or a configured limit.
- Exact default durations are not documented in the sources.

### Per-mode scoring

| Mode | Scoring |
|---|---|
| Deathmatch | Survival; no score count between matches except PC port keeps a "wins so far" tally after each Deathmatch. |
| Domination | 1 point per captured zone every 5 seconds holding it; multiple zones stack. |
| Capture | 10 points per enemy animal captured; +5 bonus if your own animal is still in your pen. |
| Bomb Ball | 1 point for throwing the ball through goalposts; +6 bonus if it explodes in the goal area. |

Evidence:
- Wikipedia multiplayer section.
- PC port `PLAYING.md`: "After each Death Match the top of the screen says who
  won ... and every player's wins so far."
- Confidence: high for Domination/Capture/Bomb Ball scoring; medium for
  Deathmatch win tracking.

## 8. End-of-match flow

### Original / offline

- Winner/result screen is displayed.
- Players return to the menu and can set up another battle.
- Exact "rematch" button is not documented.

### PC port online

- After the battle, the game window closes and the launcher waiting room
  returns.
- Host can pick the next battle and press **Next battle**.
- Players can leave; a player who left turns into a computer team in the next
  battle.
- If the **host leaves** during a battle, the others play to the end of that
  battle, then the session ends.

Evidence:
- `PLAYING.md` "After the battle (and its results) the game window goes away
  and the launcher shows the room again."
- Confidence: high.

## 9. Netcode (PC port, not original)

- The PC port uses deterministic lockstep: every machine runs the whole game
  and exchanges only controller inputs.
- A matchmaking server can act as referee and relay.
- Desync detection: every 120 frames each machine adds a RAM fingerprint.
- This is **not** original PSX behaviour; it informs the remake's netcode
  design but should not be described as a verified original rule.

Evidence:
- `runtime/netplay.cpp` comment header.
- Confidence: high for PC port; not applicable as original evidence.

## 10. Verified vs. remake proposals

### Verified from original
- Split-screen, up to 4 players.
- Four battle types with known victory conditions.
- `BATTLE SELECT` → `TEAM SELECT` → battle flow.
- Number of teams limited by map bases.
- Computer teams can fill empty slots.
- Team colours fixed per team slot.

### From PC port (enhancement, not original)
- Online 2–6 players.
- Waiting room with room code, chat, ready state.
- Host rules (radar, stats visibility).
- Deterministic lockstep netcode.
- Custom levels as map choices.

### Proposed remake UX
- Persistent session with `OPEN → CONFIGURING → READY → IN_PROGRESS →
  FINISHED` lifecycle.
- Host migration on disconnect.
- Invite-code/private/public rooms.
- Pre-match lock of world, crate set, and teams before load.
- Post-match return to lobby with rematch button.

These proposals belong in `session-lobby.md`.
