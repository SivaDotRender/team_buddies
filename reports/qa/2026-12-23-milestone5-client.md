# QA Report — Milestone 5 Client Match Rendering

Date: 2026-12-23
Scope: Client-side match presentation, input, HUD, and results.
Tester: client-engineer (automated + manual browser check)

## Environment

- Client: Vite dev server on http://localhost:5173
- Server: Node.js Colyseus server on http://localhost:2567
- Browser: Playwright Chromium (macOS)
- Commit working tree: apps/client milestone 5 implementation

## Summary

The new `apps/client` match layer renders an authoritative `park/battle-hill` match,
samples local input, sends `player_input` to the server at 20 Hz, interpolates remote
entities, predicts the local buddy, and updates the DOM HUD. Manual browser testing
confirms a single client can create a session, ready up, start a match, and see a
rendered scene with a moving camera that follows player input.

## Automated checks

| Check | Tool | Result |
|-------|------|--------|
| Unit / rendering tests | `pnpm --filter @team-buddies/client test` | PASS (56 tests) |
| Client production build | `pnpm --filter @team-buddies/client build` | PASS |
| E2E smoke test | `pnpm --filter @team-buddies/e2e test:e2e` | PASS (1 test) |

## Manual browser checks

| Check | Result | Notes |
|-------|--------|-------|
| Create private session and see invite code | PASS | Session code rendered in lobby, e.g. `JNG69`. |
| Ready-up and Start Match appears | PASS | Ready checkbox toggles; Start Match enabled when ready. |
| Transition to match loading | PASS | Loading screen shown briefly before MatchScreen mounts. |
| Rendered match scene visible | PASS | Screenshot: `/tmp/match3.png`, `/tmp/match-full.png`. |
| HUD shows timer, scores, health, cooldown, active buddy | PASS | Timer counts up; Red/Blue scores shown; health/cooldown bars visible. |
| Local `W` input moves the camera (follows local buddy) | PASS | Screenshot `/tmp/match-full.png` shows scene shifted after holding `w`. |
| Match events appear in HUD event log | PASS | "Spawned crate" messages displayed. |
| Match results screen visible after match end | NOT EXECUTED | Manual 5-minute/time-limit end-of-match check not completed in this run; results UI verified by unit tests. |
| Multi-client join and play together | NOT EXECUTED | Only single-browser smoke and single-client manual check performed. Full multi-client scenarios are tracked by `tests/e2e` and the acceptance-test plan. |

## Screenshots / artifacts

- Initial match HUD: `/tmp/match3.png`
- Match scene after `W` input (full-screen canvas): `/tmp/match-full.png`
- Match scene after extended run: `/tmp/results.png`

## Issues / observations

1. The match results screen was not manually exercised end-to-end in this run because
   the default 300-second match exceeds the smoke-test window. The screen is covered by
   `ResultsScreen.test.ts` and `GameClient.test.ts`.
2. True two-client/multi-client playtesting remains a task for `qa-engineer` using the
   Playwright multi-context acceptance suite.
3. No original copyrighted assets were introduced.

## Sign-off

- Automated client tests: PASS
- Client build: PASS
- Single-client browser session-to-match flow: PASS
- Multi-client acceptance: NOT YET VERIFIED
