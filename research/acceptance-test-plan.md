# Acceptance Test Plan — Team Buddies Web Remake

> Automated acceptance tests using multiple independent browser contexts via Playwright.  
> Covers the full session-to-results loop: session creation/joining, configuration, team assignment, ready-up/start, combat/crate interactions, AI teammates/opponents, server-authoritative results, disconnect/reconnect, rematch/return-to-lobby.

## 1. Test environment

### 1.1 Tools

- **Playwright Test** with at least two independent `chromium` browser contexts per multiplayer scenario.
- Optionally use `firefox` and `webkit` for cross-browser smoke tests.
- Network throttling via Playwright’s `context.setOffline(true/false)` or a local proxy for latency/packet loss.
- Screenshot, console log, and network-trace capture on failure.

### 1.2 Fixture setup

```ts
// tests/e2e/fixtures/session.ts
export async function startServer(): Promise<{ url: string; stop: () => Promise<void> }>;
export async function createBrowserClient(): Promise<{ page: Page; close: () => Promise<void> }>;
```

- Each test starts a clean server process on an ephemeral port.
- Each browser context is isolated (no shared storage).
- Tests use `data-testid` selectors; no reliance on brittle CSS classes.

### 1.3 Evidence collection

On failure, the test harness saves to `reports/qa/e2e/<test-name>/<timestamp>/`:

- Screenshots of each browser context.
- Console logs (errors and warnings).
- Network failure log.
- Server log tail.

## 2. Test scenarios

### Scenario A — Session creation, invite-code join, and invalid code

**Goal**: Verify that a host can create a session, a second client can join with the invite code, and invalid codes are rejected.

#### Steps

1. Host opens the client, clicks **Create Session**, enters name "Host", selects **Private**, and submits.
2. Host lobby appears with session code visible (e.g., `ABCDE`).
3. Second client opens the client, clicks **Join by Code**, enters an invalid code `XXXXX`, submits.
4. Assert error message "Invalid session code" is shown.
5. Second client enters the valid code `ABCDE`, submits.
6. Assert both clients see the lobby with two players: "Host" and "Guest".
7. Assert host sees a **Start Match** button (disabled initially because not ready).
8. Assert non-host does **not** see configuration controls.

#### Expected results

- Session code is 5 uppercase characters.
- Invalid code rejected immediately.
- Both clients display consistent roster.
- Host controls are exclusive.

#### Automated checks

```ts
expect(hostPage.getByTestId('session-code')).toHaveText(/^[A-Z]{5}$/);
expect(guestPage.getByTestId('error-message')).toContainText('Invalid session code');
expect(hostPage.getByTestId('player-roster')).toContainText('Guest');
expect(guestPage.getByTestId('start-match-button')).not.toExist();
```

---

### Scenario B — Configuration, team assignment, ready-up, and start

**Goal**: Verify host-only configuration, team assignment, ready-state invalidation, and match start.

#### Steps

1. Host creates a private session; guest joins.
2. Host changes **World** to "Park", **Map** to "Battle Hill", **Battle Type** to "Deathmatch", **Recipe Set** to "Park Area", **Match Limit** to "Time: 120s", and enables 1 computer team.
3. Guest requests Team Blue; host assigns guest to Team Blue.
4. Host toggles **Ready**; guest toggles **Ready**.
5. Assert lifecycle badge shows "READY" on both clients.
6. Host changes **Match Limit** to "Time: 180s".
7. Assert both clients’ ready states clear (lifecycle returns to "CONFIGURING").
8. Both players ready again; host clicks **Start Match**.
9. Assert both clients transition to a match-loading screen, then to the match HUD.

#### Expected results

- Only host can change config.
- Config changes reset readiness.
- Start is blocked until all humans ready.
- Both clients load the same map and match state.

#### Automated checks

```ts
expect(hostPage.getByTestId('lifecycle-badge')).toHaveText('READY');
expect(guestPage.getByTestId('lifecycle-badge')).toHaveText('READY');
// After config change
expect(hostPage.getByTestId('lifecycle-badge')).not.toHaveText('READY');
expect(hostPage.getByTestId('ready-checkbox')).not.toBeChecked();
// After start
expect(hostPage.getByTestId('match-hud')).toBeVisible();
expect(guestPage.getByTestId('match-hud')).toBeVisible();
```

---

### Scenario C — Combat and crate loop (two human players)

**Goal**: Verify the representative combat/crate loop is server-authoritative and visible to both clients.

#### Steps

1. Start a deathmatch on Battle Hill with two human teams and no computer teams.
2. Both players move their buddies toward a crate zone and wait for crates to fall.
3. Host player picks up a crate (`F` / interact), carries it to their pad, and stacks it.
4. Host stacks a second crate to form the "two stacked" pile and builds a new buddy.
5. Guest player picks up a crate and builds a light weapon.
6. Guest fires at host’s buddy until health reaches zero.
7. Assert host sees their buddy die; guest sees the kill.
8. Continue until one team is eliminated.
9. Assert results screen appears showing the winning team.

#### Expected results

- Crate pickup, carry, drop, stack, and build are visible on both clients.
- Weapon fire reduces health authoritatively.
- Death and elimination are consistent.
- Results match server computation.

#### Automated checks

```ts
// Health is a data attribute on the HUD element
await expect(hostPage.getByTestId('buddy-health')).toHaveAttribute('data-health', '0');
await expect(hostPage.getByTestId('results-screen')).toBeVisible();
await expect(hostPage.getByTestId('winner-team')).toHaveText('Yellow'); // or whichever
await expect(guestPage.getByTestId('winner-team')).toHaveText('Yellow');
```

---

### Scenario D — AI teammates and opponents

**Goal**: Verify computer teams fill empty slots and behave as teammates/opponents.

#### Steps

1. Host creates a deathmatch with 1 human + 1 computer team vs. 2 computer teams (total 4 teams).
2. Host starts match.
3. Host observes the AI teammate:
   - It leaves the base area.
   - It picks up a crate within 30 seconds.
   - It returns to the team pad.
4. Host stays near an enemy AI; assert enemy AI eventually targets/shoots the host or a teammate.
5. Allow match to run to time limit or elimination.
6. Assert results screen appears.

#### Expected results

- Computer teams are present in the roster and on the map.
- AI teammate performs at least one crate-pickup-and-return cycle.
- AI opponent engages in combat.
- Match completes without crash.

#### Automated checks

```ts
expect(hostPage.getByTestId('team-roster')).toContainText('Computer');
// Wait up to 30 s for AI teammate to carry a crate
await expect(hostPage.locator('[data-testid="ai-carrying-crate"]')).toBeVisible({ timeout: 30000 });
await expect(hostPage.getByTestId('results-screen')).toBeVisible({ timeout: 120000 });
```

---

### Scenario E — Server-authoritative results and rematch

**Goal**: Verify results are computed by the server and rematch returns to lobby with the same config.

#### Steps

1. Run Scenario C or D to completion.
2. On the results screen, assert both clients show the same winner, scores, and duration.
3. Host clicks **Rematch**.
4. Assert both clients return to the lobby.
5. Assert configuration fields are pre-filled with the previous match settings.
6. Assert ready states are cleared.
7. Both players ready; host starts.
8. Assert a new match loads.

#### Expected results

- Results are identical on all clients.
- Rematch preserves configuration.
- New match is distinct (new match ID, reset scores/entities).

#### Automated checks

```ts
expect(hostPage.getByTestId('results-winner')).toHaveText(await guestPage.getByTestId('results-winner').innerText());
expect(hostPage.getByTestId('match-config-world')).toHaveValue('park');
expect(hostPage.getByTestId('lifecycle-badge')).not.toHaveText('READY');
expect(hostPage.getByTestId('match-hud')).toBeVisible();
```

---

### Scenario F — Return to lobby after match

**Goal**: Verify the return-to-lobby flow clears ready but keeps config editable.

#### Steps

1. Complete a match.
2. Host clicks **Return to Lobby**.
3. Assert both clients are back in lobby.
4. Host changes recipe set.
5. Assert ready states clear.

#### Expected results

- Same as rematch but host can edit settings.

---

### Scenario G — Mid-match player disconnect and reconnect

**Goal**: Verify a disconnecting player’s team becomes AI-controlled and reconnect restores control.

#### Steps

1. Start a deathmatch with two human players.
2. Guest closes their browser context (or goes offline).
3. Host observes guest’s buddy is still present and AI-controlled.
4. Guest reopens client and reconnects using the same session code / reconnect token.
5. Assert guest regains control of their team.
6. Host and guest continue playing until match ends.

#### Expected results

- No crash on disconnect.
- AI takes over within one second.
- Reconnect rehydrates state and restores input authority.
- Match completes normally.

#### Automated checks

```ts
await guestContext.setOffline(true);
await hostPage.waitForTimeout(2000);
await expect(hostPage.getByTestId('player-status-guest')).toHaveText('disconnected');
await guestContext.setOffline(false);
await guestPage.goto(sessionUrl);
await expect(guestPage.getByTestId('match-hud')).toBeVisible();
```

---

### Scenario H — Host disconnect mid-match

**Goal**: Verify host migration and session continuity.

#### Steps

1. Start a match with two human players (host + guest).
2. Host disconnects.
3. Guest observes a host-migrated notification and remains in the match.
4. Guest continues playing; AI controls host’s team.
5. Match ends.
6. Guest is now the host in the lobby and can start a rematch.

#### Expected results

- Match does not end when host disconnects.
- Guest becomes host after match completion.
- Session remains usable.

#### Automated checks

```ts
await hostContext.close();
await expect(guestPage.getByTestId('host-migrated-banner')).toBeVisible();
await expect(guestPage.getByTestId('results-screen')).toBeVisible({ timeout: 120000 });
await expect(guestPage.getByTestId('start-match-button')).toBeVisible(); // now host
```

---

## 3. Network stress tests

### Test N1 — Latency

- Inject 100 ms artificial latency between client and server.
- Run Scenario C.
- Assert match completes and results are consistent.

### Test N2 — Packet loss

- Drop 1% of packets.
- Run Scenario C.
- Assert no crash and no permanent desync (clients converge on server state).

## 4. Non-functional checks

| Check | Method | Threshold |
|-------|--------|-----------|
| Client frame rate | Chrome DevTools Performance | ≥ 55 FPS average during match |
| Snapshot rate | Server metric | 20 Hz ± 1 Hz |
| Memory growth | Heap snapshot diff | < 20 MB over 2-minute match |
| Console errors | Playwright page.on('console') | 0 error-level messages |
| Failed network requests | Playwright page.on('requestfailed') | 0 non-expected failures |

## 5. QA report template

Each test run produces a report in `reports/qa/e2e-<date>.md`:

```markdown
# E2E QA Report — YYYY-MM-DD

## Environment
- Client: Chromium 128
- Server: Node 20
- Commit: <sha>

## Results
| Scenario | Result | Notes |
|----------|--------|-------|
| A        | PASS   |       |
| B        | PASS   |       |
| ...      | ...    |       |

## Issues
- <none>

## Screenshots
- <paths>
```

## 6. Definition of done for acceptance testing

- All scenarios A–H have passing automated Playwright tests.
- Network stress tests N1–N2 pass.
- Non-functional thresholds are met.
- QA report is saved under `reports/qa/`.
- No test is marked PASS unless it was actually executed.
