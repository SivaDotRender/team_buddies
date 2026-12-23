---
name: multiplayer-testing
description: Test the game as a real multiplayer session using multiple independent browser clients. Use when validating lobby flows, ready checks, match start, synchronization, disconnects, reconnects, rematches, or multiplayer regressions.
---

# Multiplayer Testing

## Goal

Validate the complete player experience across independent clients. A single browser tab or a mocked local state is not sufficient evidence for multiplayer correctness.

## Before testing

1. Read `AGENTS.md`, the relevant agent instructions, and the current acceptance-test plan.
2. Inspect the existing test scripts and use the project's established package manager and commands.
3. Start the real server and client using documented project commands. Do not invent commands; inspect `package.json`, scripts, and setup docs first.
4. Use Playwright if it is installed. Prefer separate browser contexts or pages with isolated storage for each player.
5. Record the commit, test environment, server/client URLs, and any required environment variables. Never expose secrets in logs or reports.

## Minimum multiplayer scenarios

Test at least two independent clients:

- Create a session on client A and join it from client B.
- Confirm both clients see the same lobby membership and session configuration.
- Change world, crate selection, or teams as permitted; verify updates appear consistently.
- Verify host-only actions are rejected for non-hosts, including attempts made through direct UI/API interaction.
- Ready and unready players; verify readiness is consistent.
- Attempt to start with missing players or invalid configuration; verify the server rejects it.
- Start a match and verify both clients enter the same match with the same authoritative state.
- Perform representative gameplay actions and verify the resulting state is consistent.
- Disconnect one client, continue or pause according to the designed rules, then reconnect and verify recovery.
- Complete or end a match; verify results, rematch, and return-to-lobby behavior.

## Test quality rules

- Prefer observable user outcomes over implementation-specific assertions.
- Do not use one shared page or shared browser storage to represent multiple players.
- Do not stub the networking layer for end-to-end acceptance tests.
- Use deterministic fixtures or seeded randomness where possible.
- Avoid timing-only sleeps. Wait for explicit UI state, network events, or server-side conditions.
- Test invalid and adversarial requests, not only happy paths.
- Keep tests independent and clean up sessions after each test.
- Capture screenshots, console errors, failed requests, and relevant server logs on failure.

## Reporting

For each test, report:
- Scenario and acceptance criterion.
- Clients involved.
- Steps and expected result.
- Actual result: pass, fail, blocked, or not run.
- Evidence: test name, screenshot/log location, and relevant error.
- Whether the failure is a product defect, test defect, environment issue, or unresolved.

Never report a test as passing if it was skipped, mocked in a way that bypasses the behavior under test, or not actually executed.
